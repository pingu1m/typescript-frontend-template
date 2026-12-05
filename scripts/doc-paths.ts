/**
 * Every backticked repository path in `AGENTS.md`, `docs/` (ADRs included) and `plans/` exists, so a
 * rename can't leave the docs pointing at nothing. A token counts as a path when it has a `/`, no spaces and no pattern
 * characters, sits outside a code block, and its first segment is a folder in the repository.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { listFiles } from "./spec-evidence.ts";

/** Characters that mark a backticked token as a pattern or placeholder rather than one real path. */
const PATTERN_CHARACTERS = /[*<>{}$]/;

/** Top-level folders of build output and installs, which docs may name but a checkout lacks. */
const GENERATED_DIRS = new Set([
  "target",
  "dist",
  "reports",
  "node_modules",
  "playwright-report",
  "test-results",
]);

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

function isRepositoryFolder(root: string, name: string): boolean {
  const path = join(root, name);
  return (
    name !== "" && !GENERATED_DIRS.has(name) && existsSync(path) && statSync(path).isDirectory()
  );
}

/** Folders whose Markdown files are checked, every level down. */
const DOC_DIRS = ["docs", "plans"];

/** One problem for each backticked path in `AGENTS.md`, `docs/` or `plans/` that does not exist. */
export function checkDocPaths(root: string): string[] {
  const docs = [
    join(root, "AGENTS.md"),
    ...DOC_DIRS.flatMap((dir) => listFiles(join(root, dir), (name) => name.endsWith(".md"))),
  ];
  return docs.flatMap((doc) =>
    docPaths(readFileSync(doc, "utf8"))
      .filter((path) => {
        const relative = path.replace(/^\.\//, "");
        const top = relative.split("/")[0] ?? "";
        return isRepositoryFolder(root, top) && !existsSync(join(root, relative));
      })
      .map(
        (path) =>
          `${doc.slice(root.length)}: \`${path}\` does not exist; fix or drop the reference`,
      ),
  );
}
