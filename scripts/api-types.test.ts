import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { CONTRACT, LOCK, TYPES, generateTypes, lockProblems, sha256 } from "./api-types.ts";
import { ROOT } from "./gate.ts";

/** A copy of the contract and a lock that matches it. */
const COPY = '{"openapi":"3.1.0"}\n';
/** See {@link COPY}. */
const LOCKED = {
  source: "pingu1m/python-template",
  commit: "8cb54e6961f7633bed47f2049997d634eb69fe7d",
  path: "contracts/api/ledger.openapi.json",
  sha256: sha256(COPY),
};

test("a copy that hashes to its lock passes", () => {
  expect(lockProblems(JSON.stringify(LOCKED), COPY)).toEqual([]);
});

test("an edited copy fails and names the upstream commit", () => {
  const [problem] = lockProblems(JSON.stringify(LOCKED), `${COPY} `);
  expect(problem).toContain(CONTRACT);
  expect(problem).toContain(`${LOCKED.source}@${LOCKED.commit}`);
});

test.each([
  ["not JSON", "{"],
  ["missing a field", JSON.stringify({ ...LOCKED, sha256: undefined })],
  ["a short commit", JSON.stringify({ ...LOCKED, commit: "8cb54e6" })],
])("a lock that is %s fails", (_why, text) => {
  expect(lockProblems(text, COPY)).toHaveLength(1);
});

test("the repository's copy matches its lock", () => {
  const read = (path: string): string => readFileSync(join(ROOT, path), "utf8");
  expect(lockProblems(read(LOCK), read(CONTRACT))).toEqual([]);
});

test("the generated types read 64-bit integers as bigint and stay current", async () => {
  const generated = await generateTypes(ROOT, readFileSync(join(ROOT, CONTRACT), "utf8"));
  expect(generated).toContain("readonly Unsigned64: bigint;");
  expect(generated).toBe(readFileSync(join(ROOT, TYPES), "utf8"));
});
