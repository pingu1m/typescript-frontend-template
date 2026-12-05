import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { TASKS_FILE, addedLines, grade, parseTasks } from "./skill-eval.ts";
import { ROOT } from "./gate.ts";

const parsed = parseTasks(readFileSync(join(ROOT, TASKS_FILE), "utf8"));
const tasks = typeof parsed === "string" ? [] : parsed;
const taskNamed = (id: string) => {
  const found = tasks.find((c) => c.id === id);
  if (found === undefined) throw new Error(`no eval task ${id}`);
  return found;
};

test("the decider-core prompt set parses and every task has a unique id", () => {
  expect(parsed).not.toBeTypeOf("string");
  const ids = tasks.map((c) => c.id);
  expect(ids.length).toBeGreaterThan(2);
  expect(new Set(ids).size).toBe(ids.length);
});

test("added lines come with their file", () => {
  const diff = [
    "diff --git a/src/ui/App.tsx b/src/ui/App.tsx",
    "--- a/src/ui/App.tsx",
    "+++ b/src/ui/App.tsx",
    "@@ -43 +43 @@",
    "-      <p>Balance</p>",
    "+      <p>Balance: {format(balance)}</p>",
  ].join("\n");
  expect(addedLines(diff)).toEqual([
    { file: "src/ui/App.tsx", text: "      <p>Balance: {format(balance)}</p>" },
  ]);
});

test("a screen-only run that stays in src/ui passes", () => {
  const added = [{ file: "src/ui/App.tsx", text: "<p>{formatted}</p>" }];
  expect(grade(taskNamed("screen-only"), ["src/ui/App.tsx"], added)).toEqual([]);
});

test("a screen-only run that edits the core or adds an Effect fails", () => {
  // The task's own pattern: a project may add its field names to it, as long as Effects stay out.
  const screenRule = taskNamed("screen-only").mustNotAdd.find(({ path }) => path === "src/ui/");
  const added = [{ file: "src/ui/App.tsx", text: "useEffect(() => {}, []);" }];
  expect(grade(taskNamed("screen-only"), ["src/ui/App.tsx", "src/domain/money.ts"], added)).toEqual(
    ["touched src/domain/", `added a line matching /${screenRule?.pattern ?? ""}/ in src/ui/`],
  );
});

test("a new-domain run without a replay invariant or with a throw fails", () => {
  const changed = [
    "specs/budget.md",
    "contracts/budget/a.scenario",
    "src/domain/properties.test.ts",
  ];
  const added = [
    { file: "src/domain/budget.ts", text: '  | { kind: "set"; limit: Amount }' },
    { file: "src/domain/budget.ts", text: '  throw new Error("negative");' },
  ];
  const problems = grade(taskNamed("new-domain"), changed, added);
  expect(problems).toContain("added no line matching /replay-matches/ in specs/");
  expect(problems.some((problem) => problem.includes("\\bthrow\\b"))).toBe(true);
});
