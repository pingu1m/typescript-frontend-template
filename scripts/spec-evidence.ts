/**
 * Every row of an evidence table in `specs/` must name evidence that exists, and only its own.
 *
 * In each spec package, a table whose header has an `Evidence` column lists invariants or
 * requirements; messages call either a "row". Every row
 * names at least one piece of evidence in backticks: a test title (which must exist as
 * `test("title", ...)` in a test file) or a path (which must exist in the repository). Every spec
 * must also contain a `replay-matches` invariant, because every domain here is event-sourced.
 * The backticked repository paths on the `Implemented by` line must exist too.
 *
 * A spec's `Status:` decides how missing evidence counts. `approved`: it fails. `draft`: it is
 * reported as pending, so a spec PR can merge before the tests it names are written; the
 * implementation PR writes them and sets `approved`. Either way a cited title must belong to
 * exactly one test and to one spec, so a new domain's spec can't pass on another domain's tests.
 * `README.md` and files starting with `_` (the `_template.md` for a new domain) are not packages.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** The invariant every spec package must contain: replaying the event log reproduces the state. */
const REQUIRED_INVARIANT = "replay-matches";

/** Folders searched for test titles. */
const TEST_DIRS = ["src", "e2e", "scripts"];

/** A test file: Vitest's `*.test.ts(x)` or Playwright's `*.spec.ts`. */
const TEST_FILE = /\.(test|spec)\.tsx?$/;

/** The title of a `test(...)` or `it(...)` call, in any quote style. */
const TEST_TITLE = /\b(?:test|it)\(\s*(["'`])(.+?)\1/g;

/** The spec's status line; its value decides whether missing evidence fails or is pending. */
const STATUS_LINE = /^- \*\*Status:\*\* *(.*)$/m;

/** The bullet that names the code implementing the spec; it may wrap onto indented lines. */
const IMPLEMENTED_BY = "- **Implemented by:**";

/** Top-level folders of build output and installs, which docs may name but a checkout lacks. */
const GENERATED_DIRS = new Set([
  "target",
  "dist",
  "reports",
  "node_modules",
  "playwright-report",
  "test-results",
]);

/** A spec's status: missing evidence fails an approved spec and is pending in a draft. */
type Status = "draft" | "approved";

/** What the check found: failures, and evidence a draft spec names that is not written yet. */
export type SpecEvidence = { readonly problems: string[]; readonly pending: string[] };

export function listFiles(dir: string, keep: (name: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && keep(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => !path.includes("node_modules"));
}

/** Whether `name` is a top-level folder of this checkout, so a token starting with it is a path. */
export function isRepositoryFolder(root: string, name: string): boolean {
  const path = join(root, name);
  return (
    name !== "" && !GENERATED_DIRS.has(name) && existsSync(path) && statSync(path).isDirectory()
  );
}

/** How many tests carry each title. */
function testTitles(root: string): ReadonlyMap<string, number> {
  const titles = new Map<string, number>();
  for (const file of TEST_DIRS.flatMap((dir) =>
    listFiles(join(root, dir), (name) => TEST_FILE.test(name)),
  )) {
    for (const match of readFileSync(file, "utf8").matchAll(TEST_TITLE)) {
      if (match[2] !== undefined) titles.set(match[2], (titles.get(match[2]) ?? 0) + 1);
    }
  }
  return titles;
}

/** The `[row id, evidence cell]` pairs from tables that have an `Evidence` column. */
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

/** The package's status, or `undefined` when the line is missing or holds anything else. */
export function specStatus(markdown: string): Status | undefined {
  const value = STATUS_LINE.exec(markdown)?.[1]?.trim();
  return value === "draft" || value === "approved" ? value : undefined;
}

function backticked(text: string): string[] {
  return text.split("`").filter((_, index) => index % 2 === 1);
}

function isRepositoryPath(root: string, token: string): boolean {
  return token.includes("/") && isRepositoryFolder(root, token.split("/")[0] ?? "");
}

/** The backticked repository paths on the `Implemented by` bullet and its wrapped lines. */
export function implementedBy(root: string, markdown: string): string[] {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => line.startsWith(IMPLEMENTED_BY));
  if (start < 0) return [];
  const end = lines.findIndex((line, index) => index > start && !/^\s+\S/.test(line));
  const bullet = lines.slice(start, end < 0 ? lines.length : end).join(" ");
  return backticked(bullet).filter((token) => isRepositoryPath(root, token));
}

/** Each cited test title (not path) and the specs that cite it. */
function citations(root: string, specs: readonly string[]): ReadonlyMap<string, Set<string>> {
  const cited = new Map<string, Set<string>>();
  for (const spec of specs) {
    for (const [, cell] of evidenceRows(readFileSync(spec, "utf8"))) {
      for (const name of backticked(cell).filter((token) => !token.includes("/"))) {
        cited.set(name, (cited.get(name) ?? new Set()).add(spec.slice(root.length)));
      }
    }
  }
  return cited;
}

/** What the repository knows when one citation is judged. */
type Context = {
  readonly root: string;
  readonly titles: ReadonlyMap<string, number>;
  readonly cited: ReadonlyMap<string, Set<string>>;
};

/** A citation's verdict: fine, missing (pending in a draft), or a problem whatever the status. */
type Verdict =
  | { readonly kind: "ok" }
  | { readonly kind: "missing" }
  | { readonly kind: "problem"; readonly why: string };

function judge(context: Context, shown: string, name: string): Verdict {
  if (name.includes("/")) {
    return existsSync(join(context.root, name)) ? { kind: "ok" } : { kind: "missing" };
  }
  const others = [...(context.cited.get(name) ?? [])].filter((other) => other !== shown);
  const count = context.titles.get(name) ?? 0;
  if (others.length > 0) {
    return {
      kind: "problem",
      why: `which ${others.join(", ")} also cites; give each domain's test its own title`,
    };
  }
  if (count > 1) {
    return {
      kind: "problem",
      why: `which is the title of ${String(count)} tests; give the evidence a unique title`,
    };
  }
  return count === 0 ? { kind: "missing" } : { kind: "ok" };
}

/** One spec package's problems, and the evidence it names that does not exist. */
function checkPackage(
  context: Context,
  spec: string,
): {
  readonly status: Status | undefined;
  readonly problems: string[];
  readonly missing: string[];
} {
  const shown = spec.slice(context.root.length);
  const markdown = readFileSync(spec, "utf8");
  const status = specStatus(markdown);
  const problems: string[] = [];
  const missing = implementedBy(context.root, markdown)
    .filter((path) => !existsSync(join(context.root, path)))
    .map((path) => `${shown}: \`Implemented by\` names \`${path}\``);
  if (status === undefined)
    problems.push(`${shown}: \`Status:\` must be \`draft\` or \`approved\``);
  const rows = evidenceRows(markdown);
  if (!rows.some(([id]) => id === REQUIRED_INVARIANT)) {
    problems.push(
      `${shown}: missing the \`${REQUIRED_INVARIANT}\` invariant (every domain is event-sourced)`,
    );
  }
  for (const [id, cell] of rows) {
    const names = backticked(cell);
    if (names.length === 0) problems.push(`${shown}: row \`${id}\` names no evidence`);
    for (const name of names) {
      const at = `${shown}: row \`${id}\` cites \`${name}\``;
      const verdict = judge(context, shown, name);
      if (verdict.kind === "missing") missing.push(at);
      if (verdict.kind === "problem") problems.push(`${at}, ${verdict.why}`);
    }
  }
  return { status, problems, missing };
}

export function specEvidence(root: string): SpecEvidence {
  const problems: string[] = [];
  const pending: string[] = [];
  const specs = listFiles(join(root, "specs"), isSpecPackage);
  if (specs.length === 0) problems.push("specs/: no spec package found");
  const context = { root, titles: testTitles(root), cited: citations(root, specs) };
  for (const spec of specs) {
    const result = checkPackage(context, spec);
    problems.push(...result.problems);
    if (result.status !== "draft") {
      problems.push(...result.missing.map((line) => `${line}, which does not exist`));
    } else if (result.missing.length > 0) {
      pending.push(...result.missing.map((line) => `${line}, which does not exist yet`));
    } else {
      const shown = spec.slice(root.length);
      pending.push(`${shown}: every piece of evidence exists; set \`Status: approved\``);
    }
  }
  return { problems, pending };
}

/** The gate's check: prints what a draft spec still owes, returns only the failures. */
export function checkSpecEvidence(root: string): string[] {
  const { problems, pending } = specEvidence(root);
  pending.forEach((line) => {
    console.log(`pending (draft spec): ${line}`);
  });
  return problems;
}
