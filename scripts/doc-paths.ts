/**
 * Every backticked repository path in the docs exists, so a rename can't leave them pointing at
 * nothing. A token counts as a path when it has a `/`, no spaces and no pattern characters, sits
 * outside a code block, and its first segment is a folder in the repository (never `.` or `..`, so
 * a relative import in a plan is not a path). The docs are
 * `README.md`, `ARCHITECTURE.md`, `AGENTS.md`, `docs/` (ADRs included), `plans/` and every
 * `README.md` under `contracts/`. A plan under `plans/done/` is a record of finished work and is
 * not checked: a later PR that removes a path it names moves the plan there instead of editing it.
 * A plan not yet done may list the files its work creates or deletes, as backticked paths in its
 * `## Creates` and `## Deletes` sections; those paths may be missing anywhere in that plan. Every
 * other path in a plan, and every path on every other page, must exist.
 *
 * The example domain is the one exception. The template's own manual (`AGENTS.md` and `docs/`,
 * which `copier update` keeps in sync) shows the example's files by name; a project that replaced
 * the example would otherwise have to edit those pages and fight every template update. So once the
 * example's spec is gone, a path the new-project checklist lists (the Where column of
 * {@link CHECKLIST}'s {@link CHECKLIST_HEADING} table, a trailing `/` meaning the folder) may be
 * missing from those pages. The pages that describe the project itself stay strict, and in the
 * template every listed path must exist (`doc-paths.test.ts`).
 */
import { existsSync, readFileSync } from "node:fs";
import { join, relative as relativePath } from "node:path";
import { isRepositoryFolder, listFiles } from "./spec-evidence.ts";

/** Characters that mark a backticked token as a pattern or placeholder rather than one real path. */
const PATTERN_CHARACTERS = /[*<>{}$]/;

/** A code fence: paths inside are commands or examples, not references. */
const FENCE = "```";

/** Backticked tokens outside code blocks that look like one path. */
export function docPaths(text: string): string[] {
  let isInCodeBlock = false;
  const paths: string[] = [];
  for (const line of text.split("\n")) {
    if (line.trimStart().startsWith(FENCE)) {
      isInCodeBlock = !isInCodeBlock;
      continue;
    }
    if (isInCodeBlock) continue;
    const tokens = line.split("`").filter((_, index) => index % 2 === 1);
    paths.push(
      ...tokens.filter(
        (token) => token.includes("/") && !/\s/.test(token) && !PATTERN_CHARACTERS.test(token),
      ),
    );
  }
  return paths;
}

/** The folder of implementation plans. */
const PLANS = "plans";

/** Folders whose Markdown files are checked, every level down. */
const DOC_DIRS = ["docs", PLANS];

/** Where finished plans go; they record what was done, so the paths they name may be gone. */
const DONE_PLANS = join(PLANS, "done");

/** Root pages that are checked. */
const ROOT_DOCS = ["README.md", "ARCHITECTURE.md", "AGENTS.md"];

/** The folder whose READMEs are checked, every level down. */
const CONTRACTS = "contracts";

/** The page whose new-project checklist lists the example domain's files. */
const CHECKLIST = "docs/repository-setup.md";

/** The heading of that checklist. */
const CHECKLIST_HEADING = "## Starting a new project";

/** The checklist's column of example paths. */
const WHERE = "Where";

/** Sections of a plan listing files its work creates or deletes, which may not exist yet or any more. */
const PLANNED_SECTIONS = ["## Creates", "## Deletes"];

/** The backticked paths in a plan's {@link PLANNED_SECTIONS}. */
function plannedPaths(plan: string): string[] {
  let isPlanned = false;
  const lines = plan.split("\n").filter((line) => {
    if (line.startsWith("## ")) isPlanned = PLANNED_SECTIONS.includes(line.trim());
    return isPlanned;
  });
  return docPaths(lines.join("\n"));
}

/** The paths a doc names, minus a plan's own Creates and Deletes paths. */
function planned(relative: string, text: string): string[] {
  const paths = docPaths(text);
  if (!relative.startsWith(`${PLANS}/`)) return paths;
  const exempt = new Set(plannedPaths(text));
  return paths.filter((path) => !exempt.has(path));
}

/** The template's own manual: pages that may name the example's files after it is replaced. */
function isTemplatePage(relative: string): boolean {
  return relative === "AGENTS.md" || relative.startsWith("docs/");
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
}

/** The backticked paths in the Where column of the new-project checklist's table. */
export function examplePaths(checklist: string): string[] {
  const start = checklist.indexOf(CHECKLIST_HEADING);
  if (start < 0) return [];
  const rest = checklist.slice(start + CHECKLIST_HEADING.length);
  const end = rest.indexOf("\n## ");
  const table = (end < 0 ? rest : rest.slice(0, end))
    .split("\n")
    .filter((line) => line.trimStart().startsWith("|"));
  const column = cells(table[0] ?? "").indexOf(WHERE);
  if (column < 0) return [];
  return table
    .slice(2)
    .flatMap((line) => (cells(line)[column] ?? "").split("`").filter((_, i) => i % 2 === 1))
    .filter((token) => token.includes("/"));
}

/** A predicate for paths the template's pages may name although they're missing. */
function replacedExample(root: string): (relative: string) => boolean {
  const checklist = join(root, CHECKLIST);
  const paths = existsSync(checklist) ? examplePaths(readFileSync(checklist, "utf8")) : [];
  const spec = paths.find((path) => path.startsWith("specs/"));
  if (spec === undefined || existsSync(join(root, spec))) return () => false;
  return (relative) =>
    paths.some(
      (path) =>
        relative === path.replace(/\/$/, "") || (path.endsWith("/") && relative.startsWith(path)),
    );
}

/** One problem for each backticked path in the docs that does not exist. */
export function checkDocPaths(root: string): string[] {
  const docs = [
    ...ROOT_DOCS.map((name) => join(root, name)).filter((path) => existsSync(path)),
    ...DOC_DIRS.flatMap((dir) => listFiles(join(root, dir), (name) => name.endsWith(".md"))).filter(
      (doc) => !relativePath(root, doc).startsWith(`${DONE_PLANS}/`),
    ),
    ...listFiles(join(root, CONTRACTS), (name) => name === "README.md"),
  ];
  const isReplacedExample = replacedExample(root);
  return docs.flatMap((doc) =>
    planned(relativePath(root, doc), readFileSync(doc, "utf8"))
      .filter((path) => {
        const relative = path.replace(/^\.\//, "");
        const top = relative.split("/")[0] ?? "";
        const isMissing = isRepositoryFolder(root, top) && !existsSync(join(root, relative));
        return (
          isMissing && !(isTemplatePage(relativePath(root, doc)) && isReplacedExample(relative))
        );
      })
      .map(
        (path) =>
          `${doc.slice(root.length)}: \`${path}\` does not exist; fix or drop the reference`,
      ),
  );
}
