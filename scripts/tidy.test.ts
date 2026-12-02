import { expect, test } from "vitest";
import { checkFile, isCommentedOutCode, isHistoryComment, suppressionProblem } from "./tidy.ts";

/** Markers assembled at run time, so this file doesn't trip the check it tests. */
const DISABLE = ["eslint", "disable-next-line"].join("-");
/** See {@link DISABLE}. */
const TASK = ["TO", "DO"].join("");

test.each([
  "// const total = a + b;",
  "// return result;",
  "// if (isOpen) {",
  "//   }",
  "// <Dialog open />",
])("the comment %j is commented-out code", (line) => {
  expect(isCommentedOutCode(line)).toBe(true);
});

test.each([
  "// The one Effect in the app: it keeps a subscription to the actor.",
  '/// <reference types="vite/client" />',
  `// ${DISABLE} no-console -- the CLI prints its report`,
  "const total = a + b; // the sum, in minor units",
])("the line %j is not commented-out code", (line) => {
  expect(isCommentedOutCode(line)).toBe(false);
});

test("comments that narrate history are flagged", () => {
  expect(isHistoryComment("// Previously this used a number")).toBe(true);
  expect(isHistoryComment("// Added retry logic")).toBe(true);
  expect(isHistoryComment("// Retries keep the command id, so they are safe")).toBe(false);
});

test("a lint suppression needs rules and a reason", () => {
  expect(suppressionProblem(`// ${DISABLE} no-console`)).toMatch(/reason/);
  expect(suppressionProblem(`// ${DISABLE}`)).toMatch(/name the rules/);
  expect(
    suppressionProblem(`// ${DISABLE} no-console -- the CLI prints its report`),
  ).toBeUndefined();
});

test("only an explained expect-error suppression is accepted", () => {
  const expectError = ["@ts", "expect-error"].join("-");
  expect(suppressionProblem(`// ${["@ts", "ignore"].join("-")}`)).toBeDefined();
  expect(suppressionProblem(`// ${expectError}`)).toBeDefined();
  expect(
    suppressionProblem(`// ${expectError} the library's types miss the second overload`),
  ).toBeUndefined();
});

test("a to-do marker needs an issue and a constant needs a doc", () => {
  const problems = checkFile(
    "x.ts",
    [`// ${TASK} tidy this`, `// ${TASK}(#12) tidy this`, "const LIMIT = 3;"].join("\n"),
  );
  expect(problems).toEqual([
    "x.ts:1: a to-do marker needs an issue number, like (#123)",
    "x.ts:3: constant without a /** doc */ saying what it is and why it has this value",
  ]);
});

test("a file over the size limit must be split", () => {
  expect(checkFile("big.ts", "\n".repeat(400)).join()).toMatch(/split it/);
});
