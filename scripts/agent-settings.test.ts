/**
 * `.claude/settings.json` protects what `AGENTS.md` promises. Claude Code checks `Edit` and
 * `Write` separately, so a path denied only for `Edit` can still be overwritten whole.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import * as z from "zod";
import { ROOT } from "./gate.ts";

/** The heading of the `AGENTS.md` section listing the paths only a human changes. */
const NO_GO_HEADING = "## No-go zones";
/** The heading of the `AGENTS.md` section listing the paths an edit must ask the owner about. */
const OWNER_HEADING = "## Owner-approved zones";

/** The part of `.claude/settings.json` these tests read. */
const SETTINGS = z.object({
  permissions: z.object({ ask: z.array(z.string()), deny: z.array(z.string()) }),
});

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), "utf8");
}

function permissions(list: "ask" | "deny"): readonly string[] {
  return SETTINGS.parse(JSON.parse(read(".claude/settings.json"))).permissions[list];
}

/** The backticked file and folder names in one section of `AGENTS.md`, skipping commands. */
function sectionPaths(agents: string, heading: string): string[] {
  const start = agents.indexOf(heading);
  if (start < 0) return [];
  const rest = agents.slice(start + heading.length);
  const end = rest.indexOf("\n## ");
  const section = end < 0 ? rest : rest.slice(0, end);
  return section.split("`").filter((token, index) => index % 2 === 1 && !token.includes(" "));
}

/** The permission pattern for a repository path; a trailing `/` means the whole folder. */
function pattern(path: string): string {
  return path.endsWith("/") ? `./${path}**` : `./${path}`;
}

test("section paths skip commands and patterns mark folders", () => {
  const agents =
    "## No-go zones\n\n- `eslint.config.js`, `.github/`.\n- Merging (`gh pr merge`).\n\n## Git\n- `x`\n";
  expect(sectionPaths(agents, NO_GO_HEADING)).toEqual(["eslint.config.js", ".github/"]);
  expect(pattern(".github/")).toBe("./.github/**");
});

test.each([
  [NO_GO_HEADING, "deny"],
  [OWNER_HEADING, "ask"],
] as const)("every path under %s is in the %s list for Edit and Write", (heading, list) => {
  const paths = sectionPaths(read("AGENTS.md"), heading);
  expect(paths.length).toBeGreaterThan(3);
  const entries = permissions(list);
  const missing = paths.flatMap((path) =>
    ["Edit", "Write"]
      .map((tool) => `${tool}(${pattern(path)})`)
      .filter((entry) => !entries.includes(entry)),
  );
  expect(missing).toEqual([]);
});

test.each(["ask", "deny"] as const)("every Edit rule in %s has a matching Write rule", (list) => {
  const entries = permissions(list);
  const unpaired = entries
    .filter((entry) => entry.startsWith("Edit("))
    .filter((edit) => !entries.includes(edit.replace("Edit(", "Write(")));
  expect(unpaired).toEqual([]);
});
