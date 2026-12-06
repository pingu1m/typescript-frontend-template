import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { ROOT } from "./gate.ts";
import { requirementProblems, requirementRows, specEars } from "./spec-ears.ts";

const scratch: string[] = [];

afterEach(() => {
  scratch.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

/** A scratch repository whose `specs/` folder holds `files` (name to text). */
function repository(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), "spec-ears-"));
  scratch.push(root);
  mkdirSync(join(root, "specs"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, "specs", name), text);
  return root;
}

/** A spec package with one status, the given requirement rows and any extra lines. */
function spec(status: string, rows: readonly string[], extra: readonly string[] = []): string {
  return [
    "# Spec package: x",
    "",
    `- **Status:** ${status}`,
    "",
    "| Id | Requirement (EARS) | Evidence |",
    "|---|---|---|",
    ...rows,
    "",
    ...extra,
  ].join("\n");
}

test("only rows whose first cell is R<n> are requirement rows, backticks or not", () => {
  const markdown = [
    "| Id | Requirement (EARS) | Evidence |",
    "|---|---|---|",
    "| `R1` | THE SYSTEM SHALL keep a log | `t` |",
    "| R12 | WHEN asked THE SYSTEM SHALL answer | `t` |",
    "| `replay-matches` | replay reproduces state | `t` |",
    "| Rx | not an id | `t` |",
  ].join("\n");
  expect(requirementRows(markdown)).toEqual([
    ["R1", "THE SYSTEM SHALL keep a log"],
    ["R12", "WHEN asked THE SYSTEM SHALL answer"],
  ]);
});

test.each([
  ["ubiquitous", "THE SYSTEM SHALL store every accepted event"],
  ["event", "WHEN a deposit is accepted THE SYSTEM SHALL raise the balance by N"],
  ["event, with a comma", "WHEN a deposit is accepted, THE SYSTEM SHALL raise the balance by N"],
  ["state", "WHILE the account is closed THE SYSTEM SHALL reject every command"],
  ["unwanted", "IF N is 0 THEN THE SYSTEM SHALL reject the deposit with `zero-amount`"],
  ["optional", "WHERE a backend is configured THE SYSTEM SHALL send commands to it"],
  ["state and event", "WHILE the account is open, WHEN close arrives THE SYSTEM SHALL ask first"],
  ["named system", "WHEN a command arrives THE LEDGER SHALL NOT record a rejected command"],
])("a valid %s row passes", (_form, text) => {
  expect(requirementProblems(text)).toEqual([]);
});

test("a row that is not an EARS sentence fails with the forms to use", () => {
  expect(requirementProblems("Deposits raise the balance")).toEqual([
    "is not one EARS sentence; write it as `WHEN <trigger> THE SYSTEM SHALL <response>` (or the ubiquitous, WHILE, IF … THEN or WHERE form)",
  ]);
});

test("a trigger that lists things with commas fails and says the comma is the problem", () => {
  expect(
    requirementProblems(
      "IF a door number, booking id or length is invalid THEN THE SYSTEM SHALL reject it",
    ),
  ).toEqual([
    "is not one EARS sentence; a comma ends the WHEN, IF, WHILE or WHERE clause, so join a list inside one with `or` or `and`",
  ]);
});

test("a comma inside a backticked code span is not a list comma", () => {
  expect(
    requirementProblems(
      "IF the door id does not match `^[A-Za-z0-9_-]{1,64}$` THEN THE SYSTEM SHALL reject it with `invalid-door`",
    ),
  ).toEqual([]);
});

test("a row with two SHALL clauses fails and asks for a split", () => {
  expect(
    requirementProblems("WHEN close arrives THE SYSTEM SHALL ask and THE SYSTEM SHALL wait"),
  ).toEqual(["has 2 SHALL clauses; split it into one row per SHALL"]);
});

test.each([
  ["fast", "WHEN asked THE SYSTEM SHALL answer fast"],
  ["should", "WHEN asked THE SYSTEM SHALL answer as it should"],
  ["etc", "WHEN asked THE SYSTEM SHALL log the time, user etc. for audit"],
  ["and/or", "WHEN asked THE SYSTEM SHALL log and/or print it"],
  ["User-Friendly", "THE SYSTEM SHALL show a User-Friendly message"],
])("a row with the weak word %s fails", (word, text) => {
  expect(requirementProblems(text)).toEqual([
    `uses the weak word "${word}"; give a number or a checkable rule, or drop it`,
  ]);
});

test("a weak word must be a whole word", () => {
  expect(requirementProblems("THE SYSTEM SHALL keep breakfast orders supported")).toEqual([]);
});

test("problems name the file and the row id", () => {
  const root = repository({ "x.md": spec("draft", ["| `R3` | Deposits are fast | `t` |"]) });
  expect(specEars(root)).toEqual([
    "/specs/x.md: row `R3` is not one EARS sentence; write it as `WHEN <trigger> THE SYSTEM SHALL <response>` (or the ubiquitous, WHILE, IF … THEN or WHERE form)",
    '/specs/x.md: row `R3` uses the weak word "fast"; give a number or a checkable rule, or drop it',
  ]);
});

test("an approved spec with an open question fails; a draft with three passes", () => {
  const marker = "[NEEDS CLARIFICATION: which currency?]";
  const root = repository({
    "approved.md": spec("approved", [], [marker]),
    "draft.md": spec("draft", [], [marker, marker, marker]),
  });
  expect(specEars(root)).toEqual([
    "/specs/approved.md: `Status: approved` with 1 `[NEEDS CLARIFICATION` marker; resolve each into a requirement, a non-goal or an assumption, or set `Status: draft`",
  ]);
});

test("any spec with more than three open questions fails", () => {
  const marker = "[NEEDS CLARIFICATION: which currency?]";
  const root = repository({ "x.md": spec("draft", [], [marker, marker, marker, marker]) });
  expect(specEars(root)).toEqual([
    "/specs/x.md: 4 `[NEEDS CLARIFICATION` markers (at most 3); resolve the rest into requirements, non-goals or assumptions",
  ]);
});

test("a marker inside an HTML comment, like the template's instructions, does not count", () => {
  const comment = "<!-- At most three, each written as [NEEDS CLARIFICATION: <question>]. -->";
  expect(specEars(repository({ "x.md": spec("approved", [], [comment]) }))).toEqual([]);
});

test("the README and files starting with _ are not checked", () => {
  const bad = spec("approved", ["| `R1` | vague | `t` |"]);
  expect(specEars(repository({ "README.md": bad, "_template.md": bad }))).toEqual([]);
});

test("a pending requirement row of an approved spec is checked like any other", () => {
  const root = repository({
    "x.md": spec("approved", ["| `R5` | Deposits are fast | pending: test `x is fast` |"]),
  });
  expect(specEars(root)).toEqual([
    "/specs/x.md: row `R5` is not one EARS sentence; write it as `WHEN <trigger> THE SYSTEM SHALL <response>` (or the ubiquitous, WHILE, IF … THEN or WHERE form)",
    '/specs/x.md: row `R5` uses the weak word "fast"; give a number or a checkable rule, or drop it',
  ]);
});

test("every requirement row in this repository is EARS", () => {
  expect(specEars(ROOT)).toEqual([]);
});
