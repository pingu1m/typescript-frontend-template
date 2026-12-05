import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { ROOT } from "./gate.ts";
import {
  evidenceRows,
  implementedBy,
  isSpecPackage,
  specEvidence,
  specStatus,
} from "./spec-evidence.ts";

const scratch: string[] = [];

afterEach(() => {
  scratch.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

/** A scratch repository holding `files` (path to text), with `src/` always present. */
function repository(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), "spec-evidence-"));
  scratch.push(root);
  mkdirSync(join(root, "src"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

/** A spec package with one status, one `Implemented by` path and the given evidence rows. */
function spec(status: string, implemented: string, rows: readonly string[]): string {
  return [
    "# Spec package: x",
    "",
    `- **Status:** ${status}`,
    `- **Implemented by:** \`${implemented}\``,
    "",
    "| Id | Invariant | Evidence |",
    "|---|---|---|",
    ...rows,
  ].join("\n");
}

/** The replay row every package needs, citing `title`. */
function replayRow(title: string): string {
  return `| \`replay-matches\` | replay reproduces state | property \`${title}\` |`;
}

test("only tables with an Evidence column yield invariants", () => {
  const markdown = [
    "| Command | Effect |",
    "|---|---|",
    "| `open` | opens |",
    "",
    "| Id | Invariant | Evidence |",
    "|---|---|---|",
    "| `replay-matches` | replay reproduces state | property `replaying the log reproduces the state` |",
  ].join("\n");
  expect(evidenceRows(markdown)).toEqual([
    ["replay-matches", "property `replaying the log reproduces the state`"],
  ]);
});

test.each([
  ["ledger.md", true],
  ["README.md", false],
  ["_template.md", false],
  ["notes.txt", false],
])("%s is a spec package: %s", (name, isPackage) => {
  expect(isSpecPackage(name)).toBe(isPackage);
});

test("the status line is read, and anything but draft or approved is unknown", () => {
  expect(specStatus("- **Status:** draft\n")).toBe("draft");
  expect(specStatus("- **Status:** approved\n")).toBe("approved");
  expect(specStatus("- **Status:** draft | approved\n")).toBeUndefined();
  expect(specStatus("no status here\n")).toBeUndefined();
});

test("Implemented by keeps backticked repository paths, across wrapped lines", () => {
  const root = repository({ "contracts/x/a.scenario": "" });
  const markdown = [
    "- **Implemented by:** `src/domain` (rules), `pingu1m/rust-template` and",
    "  `contracts/x/a.scenario`.",
    "- **Version:** 1",
    "`src/elsewhere` is not part of it.",
  ].join("\n");
  expect(implementedBy(root, markdown)).toEqual(["src/domain", "contracts/x/a.scenario"]);
});

test("an approved spec fails on evidence that does not exist", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [replayRow("x replays"), "| `a` | a | `x is a` |"]),
    "src/x.test.ts": 'test("x replays", () => {});',
  });
  expect(specEvidence(root)).toEqual({
    problems: ["/specs/x.md: invariant `a` cites `x is a`, which does not exist"],
    pending: [],
  });
});

test("a draft spec reports evidence that does not exist yet as pending, not as a failure", () => {
  const root = repository({
    "specs/x.md": spec("draft", "src/x", [replayRow("x replays"), "| `a` | a | `src/x/a.ts` |"]),
  });
  expect(specEvidence(root)).toEqual({
    problems: [],
    pending: [
      "/specs/x.md: `Implemented by` names `src/x`, which does not exist yet",
      "/specs/x.md: invariant `replay-matches` cites `x replays`, which does not exist yet",
      "/specs/x.md: invariant `a` cites `src/x/a.ts`, which does not exist yet",
    ],
  });
});

test("a draft spec whose evidence all exists is reported as ready to approve", () => {
  const root = repository({
    "specs/x.md": spec("draft", "src", [replayRow("x replays")]),
    "src/x.test.ts": 'test("x replays", () => {});',
  });
  expect(specEvidence(root)).toEqual({
    problems: [],
    pending: ["/specs/x.md: every piece of evidence exists; set `Status: approved`"],
  });
});

test("a draft spec still needs a status, a replay invariant and evidence in every row", () => {
  const root = repository({
    "specs/x.md": spec("drafty", "src", ["| `a` | a | none yet |"]),
  });
  expect(specEvidence(root).problems).toEqual([
    "/specs/x.md: `Status:` must be `draft` or `approved`",
    "/specs/x.md: missing the `replay-matches` invariant (every domain is event-sourced)",
    "/specs/x.md: invariant `a` names no evidence",
  ]);
});

test("an approved spec fails when an Implemented by path is missing", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src/gone", [replayRow("x replays")]),
    "src/x.test.ts": 'test("x replays", () => {});',
  });
  expect(specEvidence(root).problems).toEqual([
    "/specs/x.md: `Implemented by` names `src/gone`, which does not exist",
  ]);
});

test("a title cited by two specs fails in both, even while one is a draft", () => {
  const root = repository({
    "specs/a.md": spec("approved", "src", [replayRow("the shared replay test")]),
    "specs/b.md": spec("draft", "src", [replayRow("the shared replay test")]),
    "src/a.test.ts": 'test("the shared replay test", () => {});',
  });
  expect(specEvidence(root).problems.sort()).toEqual([
    "/specs/a.md: invariant `replay-matches` cites `the shared replay test`, which /specs/b.md also cites; give each domain's test its own title",
    "/specs/b.md: invariant `replay-matches` cites `the shared replay test`, which /specs/a.md also cites; give each domain's test its own title",
  ]);
});

test("a cited title shared by two tests is ambiguous and fails", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [replayRow("x replays")]),
    "src/a.test.ts": 'test("x replays", () => {});',
    "src/b.test.ts": 'it("x replays", () => {});',
  });
  expect(specEvidence(root).problems).toEqual([
    "/specs/x.md: invariant `replay-matches` cites `x replays`, which is the title of 2 tests; give the evidence a unique title",
  ]);
});

test("every spec in this repository resolves", () => {
  expect(specEvidence(ROOT).problems).toEqual([]);
});
