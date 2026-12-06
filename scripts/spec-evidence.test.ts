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

test("an edge case's Pinned by cell and a non-functional row's Check cell are evidence too", () => {
  const markdown = [
    "| Case | Expected | Pinned by |",
    "|---|---|---|",
    "| zero minutes | rejected | test `a zero-length slot is rejected` |",
    "",
    "| Target | Number | Check |",
    "|---|---|---|",
    "| bundle | 200 kB | `scripts/bundle-budget.ts` |",
  ].join("\n");
  expect(evidenceRows(markdown)).toEqual([
    ["zero minutes", "test `a zero-length slot is rejected`"],
    ["bundle", "`scripts/bundle-budget.ts`"],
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
    problems: ["/specs/x.md: row `a` cites `x is a`, which does not exist"],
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
      "/specs/x.md: row `replay-matches` cites `x replays`, which does not exist yet",
      "/specs/x.md: row `a` cites `src/x/a.ts`, which does not exist yet",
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
    "/specs/x.md: row `a` names no evidence",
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
    "/specs/a.md: row `replay-matches` cites `the shared replay test`, which /specs/b.md also cites; give each domain's test its own title",
    "/specs/b.md: row `replay-matches` cites `the shared replay test`, which /specs/a.md also cites; give each domain's test its own title",
  ]);
});

test("a cited title shared by two tests is ambiguous and fails", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [replayRow("x replays")]),
    "src/a.test.ts": 'test("x replays", () => {});',
    "src/b.test.ts": 'it("x replays", () => {});',
  });
  expect(specEvidence(root).problems).toEqual([
    "/specs/x.md: row `replay-matches` cites `x replays`, which is the title of 2 tests; give the evidence a unique title",
  ]);
});

test("a pending row of an approved spec waits for its evidence; a cited .pending file counts as missing", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [
      replayRow("x replays"),
      "| `b` | b | pending: test `x does b`, `contracts/x/b.scenario.pending` |",
    ]),
    "src/x.test.ts": 'test("x replays", () => {});',
    "contracts/x/b.scenario.pending": "",
  });
  expect(specEvidence(root)).toEqual({
    problems: [],
    pending: [
      "/specs/x.md: row `b` cites `x does b`, which does not exist yet",
      "/specs/x.md: row `b` cites `contracts/x/b.scenario.pending`, which waits for the next version",
    ],
  });
});

test("only a pending row may cite a pending scenario", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [
      replayRow("x replays"),
      "| `b` | b | contract `contracts/x/b.scenario.pending` |",
    ]),
    "src/x.test.ts": 'test("x replays", () => {});',
    "contracts/x/b.scenario.pending": "",
  });
  expect(specEvidence(root).problems).toEqual([
    "/specs/x.md: row `b` cites `contracts/x/b.scenario.pending`, which waits for the next version",
  ]);
});

test("a pending row whose evidence all exists fails until the marker is dropped", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [
      replayRow("x replays"),
      "| `b` | b | pending: `x does b` |",
    ]),
    "src/x.test.ts": 'test("x replays", () => {}); test("x does b", () => {});',
  });
  expect(specEvidence(root).problems).toEqual([
    "/specs/x.md: row `b` is marked `pending:` but all its evidence exists; drop the marker",
  ]);
});

test("approved rows stay strict beside a pending row", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [
      replayRow("x replays"),
      "| `b` | b | pending: `x does b` |",
      "| `a` | a | `x does a` |",
    ]),
    "src/x.test.ts": 'test("x replays", () => {});',
  });
  expect(specEvidence(root)).toEqual({
    problems: ["/specs/x.md: row `a` cites `x does a`, which does not exist"],
    pending: ["/specs/x.md: row `b` cites `x does b`, which does not exist yet"],
  });
});

test("a pending row still cites unambiguous titles", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [
      replayRow("x replays"),
      "| `b` | b | pending: `x does b`, `shared title` |",
    ]),
    "src/x.test.ts": 'test("x replays", () => {}); test("shared title", () => {});',
    "src/y.test.ts": 'test("shared title", () => {});',
  });
  expect(specEvidence(root).problems).toEqual([
    "/specs/x.md: row `b` cites `shared title`, which is the title of 2 tests; give the evidence a unique title",
  ]);
});

test("a draft spec with an event corpus fails, so a released spec can't go back to draft", () => {
  const root = repository({
    "specs/x.md": spec("draft", "src", [replayRow("x replays")]),
    "src/x.test.ts": 'test("x replays", () => {});',
    "contracts/events/x/v1/0001.json": "[]",
  });
  expect(specEvidence(root).problems).toEqual([
    "/specs/x.md: a draft, but `contracts/events/x/` holds a corpus; keep a released spec approved and mark its new rows `pending:` (docs/spec-governance.md#changing-an-approved-spec)",
  ]);
});

test("a cited scenario counts only when a test globs its folder", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [
      replayRow("x replays"),
      "| `a` | a | contract `contracts/x/a.scenario` |",
      "| `b` | b | contract `contracts/y/b.scenario` |",
    ]),
    "src/x.test.ts": 'test("x replays", () => {});',
    "src/domain/contracts.test.ts": 'import.meta.glob("../../contracts/x/*.scenario");',
    "contracts/x/a.scenario": "",
    "contracts/y/b.scenario": "",
  });
  expect(specEvidence(root).problems).toEqual([
    "/specs/x.md: row `b` cites `contracts/y/b.scenario`, which no test runs; add its folder to a contract test's `import.meta.glob`",
  ]);
});

test("a test.each or it.each title can be cited", () => {
  const root = repository({
    "specs/x.md": spec("approved", "src", [
      replayRow("x replays"),
      "| `a` | a | `status %i maps to %s` |",
      "| `b` | b | `case %s holds` |",
    ]),
    "src/x.test.ts": [
      'test("x replays", () => {});',
      "test.each([",
      '  [409, "conflict"],',
      '  [422, "invalid"],',
      '])("status %i maps to %s", () => {});',
      'it.each(["a"])(`case %s holds`, () => {});',
    ].join("\n"),
  });
  expect(specEvidence(root).problems).toEqual([]);
});

test("every spec in this repository resolves", () => {
  expect(specEvidence(ROOT).problems).toEqual([]);
});
