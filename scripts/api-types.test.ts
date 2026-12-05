import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import {
  API_DIR,
  TYPES,
  contractPath,
  contractProblems,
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
  for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text);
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
