import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { ROOT } from "./gate.ts";
import {
  REQUIRED,
  checkFile,
  isCommentedOutCode,
  isHistoryComment,
  missingGuards,
  suppressionProblem,
} from "./tidy.ts";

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

/** Test-double calls, assembled at run time so this file doesn't trip the check it tests. */
const DOUBLES = ["mock", "fn", "spyOn", "stubGlobal"].map((name) => ["vi", name].join("."));

test.each(DOUBLES)("%s in a core test is refused", (double) => {
  const problems = checkFile("src/domain/account.test.ts", `const send = ${double}();`);
  expect(problems.join()).toMatch(/mock in a core test/);
});

test("a test double outside the core's tests is allowed", () => {
  const line = `const onConfirm = ${DOUBLES[1] ?? ""}();`;
  expect(checkFile("src/ui/CloseAccount.test.tsx", line)).toEqual([]);
  expect(checkFile("src/domain/account.ts", line)).toEqual([]);
});

test.each([
  ["expect", "(balance).toBe(balance);"],
  ["expect", "(account.balance).toEqual(account.balance);"],
  ["expect", "(true).toBe(true);"],
  ["expect", "(1).toBeTruthy();"],
  ["expect", '("open").toBeDefined();'],
])("the assertion %s%s cannot fail", (call, rest) => {
  expect(checkFile("src/domain/money.test.ts", call + rest).join()).toMatch(/cannot fail/);
});

test.each([
  ["expect", "(balance).toBe(100n);"],
  ["expect", "(account.balance).toEqual(other.balance);"],
  ["expect", "(store.load()).toBe(store.load());"],
  ["expect", "(isOpen).toBe(true);"],
])("the assertion %s%s can fail", (call, rest) => {
  expect(checkFile("src/domain/money.test.ts", call + rest)).toEqual([]);
});

test("a file-wide or same-line lint suppression is refused", () => {
  const fileWide = ["eslint", "disable"].join("-");
  const sameLine = ["eslint", "disable-line"].join("-");
  const reason = "no-console -- the CLI prints its report";
  expect(suppressionProblem(`/* ${fileWide} ${reason} */`)).toMatch(/next-line/);
  expect(suppressionProblem(`// ${sameLine} ${reason}`)).toMatch(/next-line/);
});

test.each(REQUIRED)("removing $text from $file fails tidy", ({ file, text }) => {
  const read = (path: string): string => {
    const content = readFileSync(join(ROOT, path), "utf8");
    return path === file ? content.replaceAll(text, "") : content;
  };
  expect(missingGuards(read)).toEqual([expect.stringContaining(file)]);
});
