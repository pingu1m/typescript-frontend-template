import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { appendOnlyProblems, growingFileProblems } from "./append-only.ts";

/** The corpus folder inside each scratch repository. */
const CORPUS = "contracts/events/ledger/v1";
/** The spec of the domain the corpus belongs to. */
const SPEC = "specs/ledger.md";

const scratch: string[] = [];

afterEach(() => {
  scratch.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

function git(root: string, ...args: string[]): void {
  const outcome = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (outcome.status !== 0) throw new Error(`git ${args.join(" ")}: ${outcome.stderr}`);
}

/** A repository whose `origin/main` holds one corpus file and its expected state. */
function repository(): string {
  const root = mkdtempSync(join(tmpdir(), "append-only-"));
  scratch.push(root);
  mkdirSync(join(root, CORPUS), { recursive: true });
  writeFileSync(join(root, CORPUS, "0001.json"), '{"version":1,"events":[]}');
  writeFileSync(join(root, CORPUS, "expected-state.json"), '{"0001.json":{"balance":"0"}}');
  writeFileSync(join(root, "contracts/events/README.md"), "# corpus\n");
  mkdirSync(join(root, "specs"));
  writeFileSync(join(root, SPEC), "# Spec package: ledger\n");
  git(root, "init", "--quiet");
  git(root, "add", ".");
  git(
    root,
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@t",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--quiet",
    "-m",
    "corpus",
  );
  git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
  return root;
}

test("adding a corpus file and a new expected key passes", () => {
  const root = repository();
  writeFileSync(join(root, CORPUS, "0002.json"), '{"version":1,"events":[]}');
  writeFileSync(
    join(root, CORPUS, "expected-state.json"),
    '{"0001.json":{"balance":"0"},"0002.json":{"balance":"0"}}',
  );
  expect(appendOnlyProblems(root)).toEqual([]);
});

test("changing or deleting a corpus file fails", () => {
  const changed = repository();
  writeFileSync(join(changed, CORPUS, "0001.json"), '{"version":1,"events":[{}]}');
  expect(appendOnlyProblems(changed)).toEqual([
    `${CORPUS}/0001.json: append-only; add a new file instead of changing this one`,
  ]);
  const deleted = repository();
  rmSync(join(deleted, CORPUS, "0001.json"));
  expect(appendOnlyProblems(deleted)).toHaveLength(1);
});

test("changing a recorded expected state fails", () => {
  const root = repository();
  writeFileSync(join(root, CORPUS, "expected-state.json"), '{"0001.json":{"balance":"1"}}');
  expect(appendOnlyProblems(root)).toEqual([
    `${CORPUS}/expected-state.json: \`0001.json\` changed or was removed; this file only gains keys`,
  ]);
});

test("deleting the expected state fails", () => {
  const root = repository();
  rmSync(join(root, CORPUS, "expected-state.json"));
  expect(appendOnlyProblems(root)).toHaveLength(1);
});

test("a missing base fails in CI only, and a folder without git passes", () => {
  const root = repository();
  const noBase = (): undefined => undefined;
  expect(appendOnlyProblems(root, noBase, true)).toEqual([
    "append-only: no merge base with `origin/main`",
  ]);
  expect(appendOnlyProblems(root, noBase, false)).toEqual([]);
  const plain = mkdtempSync(join(tmpdir(), "no-git-"));
  scratch.push(plain);
  expect(appendOnlyProblems(plain)).toEqual([]);
});

test("an expected-state file may gain keys but not lose or change one", () => {
  expect(growingFileProblems("e.json", '{"a":1}', '{"a":1,"b":2}')).toEqual([]);
  expect(growingFileProblems("e.json", '{"a":1,"b":2}', '{"b":3}')).toEqual([
    "e.json: `a` changed or was removed; this file only gains keys",
    "e.json: `b` changed or was removed; this file only gains keys",
  ]);
  expect(growingFileProblems("e.json", '{"a":1}', "not json")).toHaveLength(1);
});

test("the corpus README is documentation and may change", () => {
  const root = repository();
  writeFileSync(join(root, "contracts/events/README.md"), "# corpus, described anew\n");
  expect(appendOnlyProblems(root)).toEqual([]);
});

test("a domain's whole corpus may go together with its spec", () => {
  const root = repository();
  rmSync(join(root, "contracts/events/ledger"), { recursive: true });
  rmSync(join(root, SPEC));
  expect(appendOnlyProblems(root)).toEqual([]);
});

test("a corpus stays while its spec stays, and goes only as a whole", () => {
  const specKept = repository();
  rmSync(join(specKept, "contracts/events/ledger"), { recursive: true });
  expect(appendOnlyProblems(specKept)).toHaveLength(2);
  const partial = repository();
  rmSync(join(partial, CORPUS, "0001.json"));
  rmSync(join(partial, SPEC));
  expect(appendOnlyProblems(partial)).toEqual([
    `${CORPUS}/0001.json: append-only; add a new file instead of changing this one`,
  ]);
});
