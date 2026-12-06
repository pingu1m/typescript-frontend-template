/**
 * A plan written for a cheap implementer carries what that implementer cannot work out alone.
 *
 * A plan whose `Tier:` line says `cheap` must have an `## Allowed files` section, a
 * `## Stop conditions` section and at least one `### Step` heading, and every step must hold a
 * "Done when" line that runs a type check (`pnpm typecheck`, `tsc` or `pnpm gate`) (plans/README.md,
 * research sp-02). Cheap models follow a plan literally and
 * rarely ask when it is ambiguous, so a missing stop rule or finish line is filled by a guess.
 * Plans for other tiers are not checked. Every Markdown file in `plans/` but its README is a plan,
 * `_template-cheap.md` included.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { listFiles } from "./spec-evidence.ts";

/** The line that marks a plan for the cheap tier. */
const CHEAP_TIER = /^Tier: *cheap *$/m;

/** Sections a cheap-tier plan needs, and what each must say. */
const REQUIRED_SECTIONS: readonly { readonly heading: string; readonly fix: string }[] = [
  { heading: "## Allowed files", fix: "list the files the steps may touch" },
  { heading: "## Stop conditions", fix: "say when the implementer stops and hands back" },
];

/** Opens one step of a plan. */
const STEP_HEADING = "### Step";

/** The finish line every step of a cheap-tier plan names. */
const DONE_WHEN = /done when/i;

/** A command that type-checks: Vitest strips types, so a step finished on Vitest alone can leave `tsc` red. */
const TYPE_CHECK = /pnpm typecheck|\btsc\b|pnpm gate/;

/** Each step's heading and the lines up to the next heading of level 2 or 3. */
function steps(lines: readonly string[]): { heading: string; body: string }[] {
  return lines.flatMap((line, index) => {
    if (!line.startsWith(STEP_HEADING)) return [];
    const rest = lines.slice(index + 1);
    const end = rest.findIndex((next) => next.startsWith("## ") || next.startsWith("### "));
    return [{ heading: line.trim(), body: rest.slice(0, end < 0 ? rest.length : end).join("\n") }];
  });
}

/** What a plan lacks for its tier, each phrased with its fix; empty for non-cheap plans. */
export function cheapPlanProblems(markdown: string): string[] {
  if (!CHEAP_TIER.test(markdown)) return [];
  const lines = markdown.split("\n");
  const problems = REQUIRED_SECTIONS.filter(
    ({ heading }) => !lines.some((line) => line.trim() === heading),
  ).map(
    ({ heading, fix }) =>
      `\`Tier: cheap\` plan has no \`${heading}\` section; ${fix}, or plan for a higher tier`,
  );
  const found = steps(lines);
  if (found.length === 0) {
    problems.push(
      `\`Tier: cheap\` plan has no \`${STEP_HEADING}\` headings; write each step with its own Done when line, or plan for a higher tier`,
    );
  }
  found.forEach(({ heading, body }) => {
    const doneWhen = body.split("\n").filter((line) => DONE_WHEN.test(line));
    if (doneWhen.length === 0) {
      problems.push(
        `step \`${heading}\` has no Done when line; add the command and its expected output`,
      );
    } else if (!doneWhen.some((line) => TYPE_CHECK.test(line))) {
      problems.push(
        `step \`${heading}\` has no type check in its Done when line; Vitest strips types, so add \`pnpm typecheck\` (or end with \`pnpm gate\`)`,
      );
    }
  });
  return problems;
}

/** One problem per gap in each plan under `plans/`, naming the file. */
export function checkPlanTiers(root: string): string[] {
  return listFiles(
    join(root, "plans"),
    (name) => name.endsWith(".md") && name !== "README.md",
  ).flatMap((plan) => {
    const shown = plan.slice(root.length);
    return cheapPlanProblems(readFileSync(plan, "utf8")).map((problem) => `${shown}: ${problem}`);
  });
}
