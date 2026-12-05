/**
 * Every invariant in `specs/` must name evidence that exists.
 *
 * In each spec package, a table whose header has an `Evidence` column lists invariants. Every row
 * names at least one piece of evidence in backticks: a test title (which must exist as
 * `test("title", ...)` in a test file) or a path (which must exist in the repository). Every spec
 * must also contain a `replay-matches` invariant, because every domain here is event-sourced.
 * `README.md` and files starting with `_` (the `_template.md` for a new domain) are not packages.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** The invariant every spec package must contain: replaying the event log reproduces the state. */
const REQUIRED_INVARIANT = "replay-matches";

/** Folders searched for test titles. */
const TEST_DIRS = ["src", "e2e", "scripts"];

/** A test file: Vitest's `*.test.ts(x)` or Playwright's `*.spec.ts`. */
const TEST_FILE = /\.(test|spec)\.tsx?$/;

/** The title of a `test(...)` or `it(...)` call, in any quote style. */
const TEST_TITLE = /\b(?:test|it)\(\s*(["'`])(.+?)\1/g;

export function listFiles(dir: string, keep: (name: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && keep(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => !path.includes("node_modules"));
}

function testTitles(root: string): Set<string> {
  const titles = new Set<string>();
  for (const file of TEST_DIRS.flatMap((dir) =>
    listFiles(join(root, dir), (name) => TEST_FILE.test(name)),
  )) {
    for (const match of readFileSync(file, "utf8").matchAll(TEST_TITLE)) {
      if (match[2] !== undefined) titles.add(match[2]);
    }
  }
  return titles;
}

/** The `[invariant id, evidence cell]` pairs from tables that have an `Evidence` column. */
export function evidenceRows(markdown: string): [string, string][] {
  const rows: [string, string][] = [];
  let column: number | undefined;
  for (const line of markdown.split("\n").map((text) => text.trim())) {
    if (!line.startsWith("|")) {
      column = undefined;
      continue;
    }
    const cells = line
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((cell) => cell.trim());
    if (cells.every((cell) => /^[-: ]*$/.test(cell))) continue;
    if (column === undefined) {
      const index = cells.indexOf("Evidence");
      column = index >= 0 ? index : undefined;
    } else {
      rows.push([(cells[0] ?? "").replaceAll("`", ""), cells[column] ?? ""]);
    }
  }
  return rows;
}

/** Whether a file in `specs/` is a spec package rather than its README or a template. */
export function isSpecPackage(name: string): boolean {
  return name.endsWith(".md") && name !== "README.md" && !name.startsWith("_");
}

function backticked(text: string): string[] {
  return text.split("`").filter((_, index) => index % 2 === 1);
}

export function checkSpecEvidence(root: string): string[] {
  const titles = testTitles(root);
  const problems: string[] = [];
  const specs = listFiles(join(root, "specs"), isSpecPackage);
  if (specs.length === 0) problems.push("specs/: no spec package found");
  for (const spec of specs) {
    const shown = spec.slice(root.length);
    const rows = evidenceRows(readFileSync(spec, "utf8"));
    if (!rows.some(([id]) => id === REQUIRED_INVARIANT)) {
      problems.push(
        `${shown}: missing the \`${REQUIRED_INVARIANT}\` invariant (every domain is event-sourced)`,
      );
    }
    for (const [id, cell] of rows) {
      const names = backticked(cell);
      if (names.length === 0) problems.push(`${shown}: invariant \`${id}\` names no evidence`);
      const missing = names.filter((name) =>
        name.includes("/") ? !existsSync(join(root, name)) : !titles.has(name),
      );
      missing.forEach((name) => {
        problems.push(`${shown}: invariant \`${id}\` cites \`${name}\`, which does not exist`);
      });
    }
  }
  return problems;
}
