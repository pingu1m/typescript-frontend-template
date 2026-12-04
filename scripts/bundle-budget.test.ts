import { expect, test } from "vitest";
import { budgetProblems } from "./bundle-budget.ts";

test("assets within the budget pass", () => {
  expect(
    budgetProblems(
      new Map([
        ["a.js", 60],
        ["b.css", 40],
      ]),
      100,
    ),
  ).toEqual([]);
});

test("assets over the budget fail and name the sizes", () => {
  const [problem] = budgetProblems(new Map([["a.js", 101]]), 100);
  expect(problem).toContain("101");
  expect(problem).toContain("100");
});

test("an empty asset folder fails instead of passing vacuously", () => {
  expect(budgetProblems(new Map(), 100)).toHaveLength(1);
});
