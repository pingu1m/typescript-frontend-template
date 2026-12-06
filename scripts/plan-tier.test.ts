import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { ROOT } from "./gate.ts";
import { checkPlanTiers, cheapPlanProblems } from "./plan-tier.ts";

const scratch: string[] = [];

afterEach(() => {
  scratch.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

/** A cheap-tier plan with every required part, minus the sections named in `without`. */
function cheapPlan(without: readonly string[] = []): string {
  const sections: Record<string, string> = {
    allowed: "## Allowed files\n\n- `src/x.ts`\n",
    stop: "## Stop conditions\n\n- 2 consecutive red gate runs\n",
    steps: [
      "## Steps",
      "",
      "### Step 1: parse",
      "",
      "Done when: `pnpm test` → 1 passed, and `pnpm typecheck` exits 0",
      "",
      "### Step 2: render",
      "",
      "Done when: `pnpm gate` ends with every gate `ok`",
    ].join("\n"),
  };
  return [
    "# Plan",
    "",
    "Tier: cheap",
    "Tier reason: one file",
    "",
    ...Object.entries(sections)
      .filter(([name]) => !without.includes(name))
      .map(([, text]) => text),
  ].join("\n");
}

test("a complete cheap-tier plan passes", () => {
  expect(cheapPlanProblems(cheapPlan())).toEqual([]);
});

test("plans for other tiers are not checked", () => {
  expect(cheapPlanProblems("# Plan\n\nTier: frontier\n")).toEqual([]);
  expect(cheapPlanProblems("# Plan\n\nTier: mid\n\n### Step 1: x\n")).toEqual([]);
});

test("a cheap-tier plan without Allowed files or Stop conditions fails", () => {
  expect(cheapPlanProblems(cheapPlan(["allowed", "stop"]))).toEqual([
    "`Tier: cheap` plan has no `## Allowed files` section; list the files the steps may touch, or plan for a higher tier",
    "`Tier: cheap` plan has no `## Stop conditions` section; say when the implementer stops and hands back, or plan for a higher tier",
  ]);
});

test("a cheap-tier plan with no steps fails", () => {
  expect(cheapPlanProblems(cheapPlan(["steps"]))).toEqual([
    "`Tier: cheap` plan has no `### Step` headings; write each step with its own Done when line, or plan for a higher tier",
  ]);
});

test("a step without a Done when line fails and is named", () => {
  const plan = cheapPlan().replace(
    "Done when: `pnpm gate` ends with every gate `ok`",
    "Run the tests.",
  );
  expect(cheapPlanProblems(plan)).toEqual([
    "step `### Step 2: render` has no Done when line; add the command and its expected output",
  ]);
});

test("a step whose Done when runs only Vitest fails, because Vitest strips types", () => {
  const plan = cheapPlan().replace(", and `pnpm typecheck` exits 0", "");
  expect(cheapPlanProblems(plan)).toEqual([
    "step `### Step 1: parse` has no type check in its Done when line; Vitest strips types, so add `pnpm typecheck` (or end with `pnpm gate`)",
  ]);
  expect(
    cheapPlanProblems(plan.replace("`pnpm test`", "`pnpm exec tsc --noEmit -p tsconfig.json`")),
  ).toEqual([]);
});

test("every plan file but the README is checked, and problems name the file", () => {
  const root = mkdtempSync(join(tmpdir(), "plan-tier-"));
  scratch.push(root);
  mkdirSync(join(root, "plans"));
  writeFileSync(join(root, "plans", "README.md"), "Tier: cheap\n");
  writeFileSync(join(root, "plans", "_template-cheap.md"), cheapPlan());
  writeFileSync(join(root, "plans", "12-x.md"), cheapPlan(["stop"]));
  expect(checkPlanTiers(root)).toEqual([
    "/plans/12-x.md: `Tier: cheap` plan has no `## Stop conditions` section; say when the implementer stops and hands back, or plan for a higher tier",
  ]);
});

test("every plan in this repository, the cheap template included, is complete for its tier", () => {
  expect(readFileSync(join(ROOT, "plans", "_template-cheap.md"), "utf8")).toMatch(/^Tier: cheap$/m);
  expect(checkPlanTiers(ROOT)).toEqual([]);
});
