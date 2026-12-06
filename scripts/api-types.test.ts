import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import {
  API_DIR,
  TYPES,
  contractPath,
  contractProblems,
  copyLockFiles,
  generateTypes,
  lockProblems,
  sha256,
} from "./api-types.ts";
import { ROOT } from "./gate.ts";

/** A copy of the contract and a lock that matches it. */
const COPY = '{"openapi":"3.1.0","info":{"title":"t","version":"1"},"paths":{}}\n';
/** See {@link COPY}. */
const LOCKED = {
  source: "pingu1m/ride-booking",
  commit: "8cb54e6961f7633bed47f2049997d634eb69fe7d",
  path: "contracts/api/booking.openapi.json",
  sha256: sha256(COPY),
};

const scratch: string[] = [];

afterEach(() => {
  scratch.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

/** A scratch repository with `files` (repository path to text) and an empty `src/api/`. */
function repository(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), "api-types-"));
  scratch.push(root);
  mkdirSync(join(root, API_DIR), { recursive: true });
  mkdirSync(join(root, "src", "api"), { recursive: true });
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

test("a copy that hashes to its lock passes", () => {
  expect(lockProblems("x.lock.json", JSON.stringify(LOCKED), COPY)).toEqual([]);
});

test("an edited copy fails and names the copy and the upstream commit", () => {
  const [problem] = lockProblems("x.lock.json", JSON.stringify(LOCKED), `${COPY} `);
  expect(problem).toContain("contracts/api/booking.openapi.json");
  expect(problem).toContain(`${LOCKED.source}@${LOCKED.commit}`);
});

test.each([
  ["not JSON", "{"],
  ["missing a field", JSON.stringify({ ...LOCKED, sha256: undefined })],
  ["a short commit", JSON.stringify({ ...LOCKED, commit: "8cb54e6" })],
])("a lock that is %s fails", (_why, text) => {
  expect(lockProblems("x.lock.json", text, COPY)).toHaveLength(1);
});

test("the copy keeps the upstream file name, inside contracts/api", () => {
  expect(contractPath({ ...LOCKED, path: "openapi/booking.json" })).toBe(
    "contracts/api/booking.json",
  );
});

test("another backend's contract is found through its lock and generates types", async () => {
  const root = repository({
    "contracts/api/booking.openapi.lock.json": JSON.stringify(LOCKED),
    "contracts/api/booking.openapi.json": COPY,
  });
  expect(await contractProblems(root, false)).toEqual([
    `${TYPES}: stale; run \`node scripts/api-types.ts\``,
  ]);
  expect(await contractProblems(root, true)).toEqual([]);
  expect(readFileSync(join(root, TYPES), "utf8")).toContain(
    "Generated from `contracts/api/booking.openapi.json`",
  );
  expect(await contractProblems(root, false)).toEqual([]);
});

test("no backend yet: no lock and no types pass; types without a lock fail", async () => {
  expect(await contractProblems(repository({}), false)).toEqual([]);
  expect(await contractProblems(repository({ [TYPES]: "" }), false)).toEqual([
    `${TYPES}: no \`*.openapi.lock.json\` in \`${API_DIR}\` to generate it from`,
  ]);
});

test("two locks, or a lock whose copy is missing, fail", async () => {
  const two = repository({
    "contracts/api/a.openapi.lock.json": JSON.stringify(LOCKED),
    "contracts/api/b.openapi.lock.json": JSON.stringify(LOCKED),
  });
  expect(await contractProblems(two, false)).toHaveLength(1);
  const missing = repository({ "contracts/api/booking.openapi.lock.json": JSON.stringify(LOCKED) });
  expect(await contractProblems(missing, false)).toEqual([
    "contracts/api/booking.openapi.lock.json: names `contracts/api/booking.openapi.json`, but `contracts/api/booking.openapi.json` is missing",
  ]);
});

test("the repository's contract matches its lock and its types are current", async () => {
  expect(await contractProblems(ROOT, false)).toEqual([]);
});

test("the Unsigned64 schema becomes bigint in the generated types", async () => {
  const contract = JSON.stringify({
    openapi: "3.1.0",
    info: { title: "t", version: "1" },
    paths: {},
    components: { schemas: Object.fromEntries([["Unsigned64", { type: "integer", minimum: 0 }]]) },
  });
  const generated = await generateTypes(ROOT, "contracts/api/x.json", contract);
  expect(generated).toContain("readonly Unsigned64: bigint;");
});

/** A backend scenario copied with its lock, the way `contracts/api/` copies its OpenAPI file. */
const SCENARIO = "scenario: receive\ngiven nothing\nwhen receive 5\nthen on-hand 5\n";
/** See {@link SCENARIO}. */
const SCENARIO_LOCK = JSON.stringify({
  ...LOCKED,
  path: "contracts/inventory/basic.scenario",
  sha256: sha256(SCENARIO),
});

test("a scenario copy that hashes to the lock beside it passes", async () => {
  const root = repository({
    "contracts/inventory/basic.scenario": SCENARIO,
    "contracts/inventory/basic.lock.json": SCENARIO_LOCK,
  });
  expect(await contractProblems(root, false)).toEqual([]);
});

test("an edited, missing or unlocked-format scenario copy fails", async () => {
  const edited = repository({
    "contracts/inventory/basic.scenario": `${SCENARIO}then on-hand 6\n`,
    "contracts/inventory/basic.lock.json": SCENARIO_LOCK,
  });
  const [problem = ""] = await contractProblems(edited, false);
  expect(problem).toMatch(/^contracts\/inventory\/basic\.scenario: SHA-256 [0-9a-f]{64} differs/);
  expect(problem).toContain(
    "copy the file from pingu1m/ride-booking@8cb54e6961f7633bed47f2049997d634eb69fe7d",
  );
  const missing = repository({ "contracts/inventory/basic.lock.json": SCENARIO_LOCK });
  expect(await contractProblems(missing, false)).toEqual([
    "contracts/inventory/basic.lock.json: names `contracts/inventory/basic.scenario`, but `contracts/inventory/basic.scenario` is missing",
  ]);
  const broken = repository({ "contracts/inventory/basic.lock.json": "{}" });
  expect(await contractProblems(broken, false)).toEqual([
    "contracts/inventory/basic.lock.json: needs to be JSON with string fields source, commit, path and sha256",
  ]);
});

test("a locked copy renamed to `.pending` fails with the backend-first route", async () => {
  const renamed = repository({
    "contracts/inventory/basic.scenario.pending": SCENARIO,
    "contracts/inventory/basic.lock.json": SCENARIO_LOCK,
  });
  expect(await contractProblems(renamed, false)).toEqual([
    "contracts/inventory/basic.lock.json: `contracts/inventory/basic.scenario` was renamed to `.pending`; a locked copy stays as the backend ships it, so rename it back and write the new rule as your own `.scenario.pending` file (docs/spec-governance.md, Rule changes the backend owns)",
  ]);
});

test("scenario locks are found at any depth, and the API lock is left to its own check", () => {
  const root = repository({
    "contracts/api/booking.openapi.lock.json": JSON.stringify(LOCKED),
    "contracts/b/x.lock.json": "{}",
    "contracts/a/deep/y.lock.json": "{}",
    "contracts/a/notes.json": "{}",
  });
  expect(copyLockFiles(root)).toEqual(["contracts/a/deep/y.lock.json", "contracts/b/x.lock.json"]);
  expect(copyLockFiles(join(root, "nowhere"))).toEqual([]);
});
