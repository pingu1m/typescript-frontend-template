import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { checkDocPaths, docPaths, examplePaths } from "./doc-paths.ts";
import { ROOT } from "./gate.ts";

test("doc paths skip code blocks, commands and patterns", () => {
  const text = [
    "See `src/domain/account.ts` and `docs/`.",
    "Run `pnpm tidy` on `src/*/index.ts` or `<domain>/x`.",
    "```bash",
    "cat `src/ghost.ts`",
    "```",
  ].join("\n");
  expect(docPaths(text)).toEqual(["src/domain/account.ts", "docs/"]);
});

test("a doc naming a missing path fails", () => {
  const root = mkdtempSync(join(tmpdir(), "tidy-docs-"));
  try {
    mkdirSync(join(root, "docs", "adr"), { recursive: true });
    mkdirSync(join(root, "plans"));
    mkdirSync(join(root, "src", "real"), { recursive: true });
    mkdirSync(join(root, "dist"));
    writeFileSync(
      join(root, "AGENTS.md"),
      "`src/real/` `src/gone.ts` `dist/out.js` `elsewhere/x` `/init`\n",
    );
    writeFileSync(join(root, "docs", "page.md"), "`./src/real` `docs/missing.md`\n");
    writeFileSync(join(root, "docs", "adr", "0002-x.md"), "Enforced by `src/real/rule.ts`\n");
    writeFileSync(join(root, "plans", "12-x.md"), "Touches `src/real/` and `src/old.ts`\n");
    expect(checkDocPaths(root).sort()).toEqual([
      "/AGENTS.md: `src/gone.ts` does not exist; fix or drop the reference",
      "/docs/adr/0002-x.md: `src/real/rule.ts` does not exist; fix or drop the reference",
      "/docs/page.md: `docs/missing.md` does not exist; fix or drop the reference",
      "/plans/12-x.md: `src/old.ts` does not exist; fix or drop the reference",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a relative import in a plan is not a repository path", () => {
  const root = mkdtempSync(join(tmpdir(), "tidy-docs-"));
  try {
    mkdirSync(join(root, "plans"));
    mkdirSync(join(root, "src"));
    writeFileSync(
      join(root, "plans", "1-x.md"),
      "Import from `../domain/index.ts` and `./messages.ts`; touches `src/gone.ts`\n",
    );
    expect(checkDocPaths(root)).toEqual([
      "/plans/1-x.md: `src/gone.ts` does not exist; fix or drop the reference",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a plan moved to plans/done/ is history and may name removed paths; other plans stay strict", () => {
  const root = mkdtempSync(join(tmpdir(), "tidy-docs-"));
  try {
    mkdirSync(join(root, "plans", "done"), { recursive: true });
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "plans", "done", "1-x.md"), "Removed `src/old.ts`\n");
    writeFileSync(join(root, "plans", "2-y.md"), "Touches `src/old.ts`\n");
    writeFileSync(join(root, "plans", "2-done-z.md"), "Touches `src/gone.ts`\n");
    expect(checkDocPaths(root).sort()).toEqual([
      "/plans/2-done-z.md: `src/gone.ts` does not exist; fix or drop the reference",
      "/plans/2-y.md: `src/old.ts` does not exist; fix or drop the reference",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a plan may name files it creates or deletes in its Creates and Deletes sections only", () => {
  const root = mkdtempSync(join(tmpdir(), "tidy-docs-"));
  try {
    mkdirSync(join(root, "plans", "done"), { recursive: true });
    mkdirSync(join(root, "docs"));
    mkdirSync(join(root, "src"));
    writeFileSync(
      join(root, "plans", "3-a.md"),
      [
        "## Creates",
        "",
        "- `src/clock.ts`",
        "",
        "## Deletes",
        "",
        "- `src/old.ts`",
        "",
        "## Allowed files",
        "",
        "- `src/clock.ts`",
        "- `src/ghost.ts`",
        "",
      ].join("\n"),
    );
    writeFileSync(join(root, "plans", "4-b.md"), "Uses `src/clock.ts`\n");
    writeFileSync(join(root, "docs", "page.md"), "## Creates\n\n- `src/clock.ts`\n");
    expect(checkDocPaths(root).sort()).toEqual([
      "/docs/page.md: `src/clock.ts` does not exist; fix or drop the reference",
      "/plans/3-a.md: `src/ghost.ts` does not exist; fix or drop the reference",
      "/plans/4-b.md: `src/clock.ts` does not exist; fix or drop the reference",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/** A checklist like `docs/repository-setup.md`'s, naming the example's spec, files and folders. */
const CHECKLIST = [
  "# Repository setup",
  "",
  "## Starting a new project",
  "",
  "| What | Where | What to do |",
  "|---|---|---|",
  "| The spec | `specs/ex.md` | Write yours |",
  "| The core | `src/core/`, `src/core/rules.ts` | Replace it; see `docs/elsewhere.md` |",
  "",
  "## Local tools",
  "",
  "| Tool | Where |",
  "|---|---|",
  "| x | `src/tool.ts` |",
].join("\n");

test("the example's paths come from the Where column of the new-project checklist", () => {
  expect(examplePaths(CHECKLIST)).toEqual(["specs/ex.md", "src/core/", "src/core/rules.ts"]);
});

/** A repository holding the checklist and a page of each kind naming the example's files. */
function replaced(hasExample: boolean): string {
  const root = mkdtempSync(join(tmpdir(), "tidy-example-"));
  mkdirSync(join(root, "docs"));
  mkdirSync(join(root, "plans"));
  mkdirSync(join(root, "contracts", "api"), { recursive: true });
  mkdirSync(join(root, "specs"));
  mkdirSync(join(root, "src"));
  if (hasExample) writeFileSync(join(root, "specs", "ex.md"), "");
  writeFileSync(join(root, "docs", "repository-setup.md"), CHECKLIST);
  const page = "`specs/ex.md` `src/core` `src/core/rules.ts` `src/core/deep/x.ts` `src/gone.ts`\n";
  for (const doc of [
    "AGENTS.md",
    "README.md",
    "ARCHITECTURE.md",
    "docs/page.md",
    "plans/1-x.md",
    "contracts/README.md",
    "contracts/api/README.md",
  ]) {
    writeFileSync(join(root, doc), page);
  }
  return root;
}

test("once the example's spec is gone, only the template's own pages may still name its paths", () => {
  const root = replaced(false);
  try {
    const shown = checkDocPaths(root).map((problem) => problem.split(":")[0]);
    expect(shown.filter((doc) => doc === "/AGENTS.md" || doc === "/docs/page.md")).toEqual([
      "/AGENTS.md",
      "/docs/page.md",
    ]);
    expect(checkDocPaths(root).filter((problem) => problem.startsWith("/README.md"))).toEqual([
      "/README.md: `specs/ex.md` does not exist; fix or drop the reference",
      "/README.md: `src/core` does not exist; fix or drop the reference",
      "/README.md: `src/core/rules.ts` does not exist; fix or drop the reference",
      "/README.md: `src/core/deep/x.ts` does not exist; fix or drop the reference",
      "/README.md: `src/gone.ts` does not exist; fix or drop the reference",
    ]);
    for (const doc of ["/ARCHITECTURE.md", "/plans/1-x.md", "/contracts/README.md"]) {
      expect(shown.filter((name) => name === doc)).toHaveLength(5);
    }
    expect(shown.filter((name) => name === "/contracts/api/README.md")).toHaveLength(5);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("while the example's spec exists, its paths are checked on every page", () => {
  const root = replaced(true);
  try {
    expect(checkDocPaths(root).filter((problem) => problem.startsWith("/AGENTS.md"))).toEqual([
      "/AGENTS.md: `src/core` does not exist; fix or drop the reference",
      "/AGENTS.md: `src/core/rules.ts` does not exist; fix or drop the reference",
      "/AGENTS.md: `src/core/deep/x.ts` does not exist; fix or drop the reference",
      "/AGENTS.md: `src/gone.ts` does not exist; fix or drop the reference",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

describe.skipIf(!existsSync(join(ROOT, "copier.yml")))("in the template", () => {
  test("every path the new-project checklist names exists", () => {
    const checklist = readFileSync(join(ROOT, "docs", "repository-setup.md"), "utf8");
    const paths = examplePaths(checklist);
    expect(paths.length).toBeGreaterThan(10);
    expect(paths.filter((path) => !existsSync(join(ROOT, path)))).toEqual([]);
  });
});

test("every path the docs of this repository name exists", () => {
  expect(checkDocPaths(ROOT)).toEqual([]);
});
