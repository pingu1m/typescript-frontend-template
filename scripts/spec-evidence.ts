/**
 * Every row of an evidence table in `specs/` must name evidence that exists, and only its own.
 *
 * In each spec package, a table whose header has an `Evidence` column lists invariants or
 * requirements, a `Pinned by` column lists edge cases and a `Check` column non-functional rows;
 * messages call any of them a "row". Every row
 * names at least one piece of evidence in backticks: a test title (which must exist as
 * `test("title", ...)`, `it(...)` or `test.each(...)("title", ...)` in a test file) or a path
 * (which must exist in the repository; a `.scenario` path also needs a test whose
 * `import.meta.glob` runs its folder, or nothing runs it). Every spec
 * must also contain a `replay-matches` invariant, because every domain here is event-sourced.
 * The backticked repository paths on the `Implemented by` line must exist too.
 *
 * A spec's `Status:` decides how missing evidence counts. `approved`: it fails. `draft`: it is
 * reported as pending, so a spec PR can merge before the tests it names are written; the
 * implementation PR writes them and sets `approved`. Either way a cited title must belong to
 * exactly one test and to one spec, so a new domain's spec can't pass on another domain's tests.
 * A draft has no event corpus (`contracts/events/<spec>/`): a released spec has one, and setting it
 * back to draft would relax every row.
 *
 * A spec PR that changes an approved spec keeps it approved and starts each new row's Evidence
 * cell with `pending:`: only that row's missing evidence is pending, and every other row stays
 * strict. A cited `*.pending` file (a scenario no test runs yet) counts as missing, so only a
 * pending row may cite one. A pending row whose evidence all exists fails, so the implementation
 * PR drops the marker.
 * `README.md` and files starting with `_` (the `_template.md` for a new domain) are not packages.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";

/** The invariant every spec package must contain: replaying the event log reproduces the state. */
const REQUIRED_INVARIANT = "replay-matches";

/** Folders searched for test titles. */
const TEST_DIRS = ["src", "e2e", "scripts"];

/** A test file: Vitest's `*.test.ts(x)` or Playwright's `*.spec.ts`. */
const TEST_FILE = /\.(test|spec)\.tsx?$/;

/** The title of a `test(...)`, `it(...)`, `test.each(...)(...)` or `it.each(...)(...)` call, in any quote style. */
const TEST_TITLE = /\b(?:test|it)(?:\.each\b[\s\S]*?\))?\(\s*(["'`])(.+?)\1/g;

/** The folder in a test's `import.meta.glob("<folder>/*.scenario")`, which runs every scenario in it. */
const SCENARIO_GLOB = /["'`]([^"'`\s]+)\/\*\.scenario["'`]/g;

/** Ends a contract scenario, which counts as evidence only when a test runs it. */
const SCENARIO_SUFFIX = ".scenario";

/** Opens the Evidence cell of a row the spec's next version adds; its missing evidence is pending. */
const PENDING_MARK = "pending:";

/** Ends a contract file of the spec's next version, such as `desk.scenario.pending`. */
const PENDING_SUFFIX = ".pending";

/** What to do instead of setting a released spec back to draft. */
const DRAFT_CORPUS_HINT =
  "keep a released spec approved and mark its new rows `pending:` (docs/spec-governance.md#changing-an-approved-spec)";

/** Why a cited scenario that exists still counts as missing. */
const SCENARIO_NOT_RUN =
  "which no test runs; add its folder to a contract test's `import.meta.glob`";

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

/** Names that resolve to a folder but are not one of the checkout's: a relative import starts with them. */
const NOT_FOLDERS = new Set(["", ".", ".."]);

/** A spec's status: missing evidence fails an approved spec and is pending in a draft. */
type Status = "draft" | "approved";

/** What the check found: failures, and evidence drafts and pending rows name but lack. */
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
    !NOT_FOLDERS.has(name) &&
    !GENERATED_DIRS.has(name) &&
    existsSync(path) &&
    statSync(path).isDirectory()
  );
}

/** Every test file and its text. */
function testFiles(root: string): [string, string][] {
  return TEST_DIRS.flatMap((dir) => listFiles(join(root, dir), (name) => TEST_FILE.test(name))).map(
    (file) => [file, readFileSync(file, "utf8")],
  );
}

/** How many tests carry each title. */
function testTitles(files: readonly [string, string][]): ReadonlyMap<string, number> {
  const titles = new Map<string, number>();
  for (const [, text] of files) {
    for (const match of text.matchAll(TEST_TITLE)) {
      if (match[2] !== undefined) titles.set(match[2], (titles.get(match[2]) ?? 0) + 1);
    }
  }
  return titles;
}

/** The repository folders whose scenarios some test globs, relative to `root`. */
function scenarioFolders(root: string, files: readonly [string, string][]): ReadonlySet<string> {
  return new Set(
    files.flatMap(([file, text]) =>
      [...text.matchAll(SCENARIO_GLOB)].map(([, folder = ""]) =>
        relative(root, folder.startsWith("/") ? join(root, folder) : join(dirname(file), folder)),
      ),
    ),
  );
}

/**
 * Headers of a column that cites evidence: requirements and invariants (`Evidence`), the edge-case
 * table (`Pinned by`) and non-functional rows (`Check`).
 */
const EVIDENCE_COLUMNS = ["Evidence", "Pinned by", "Check"];

/** The `[row id, evidence cell]` pairs from tables that have an evidence column. */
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
      const index = cells.findIndex((cell) => EVIDENCE_COLUMNS.includes(cell));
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
  readonly scenarioFolders: ReadonlySet<string>;
  readonly cited: ReadonlyMap<string, Set<string>>;
};

/** A citation's verdict: fine, missing (pending in a draft or a pending row), or a problem. */
type Verdict =
  | { readonly kind: "ok" }
  | { readonly kind: "missing"; readonly why?: string }
  | { readonly kind: "problem"; readonly why: string };

function judge(context: Context, shown: string, name: string): Verdict {
  if (name.includes("/") && name.endsWith(PENDING_SUFFIX))
    return { kind: "missing", why: "which waits for the next version" };
  if (name.includes("/")) {
    if (!existsSync(join(context.root, name))) return { kind: "missing" };
    if (name.endsWith(SCENARIO_SUFFIX) && !context.scenarioFolders.has(dirname(name))) {
      return { kind: "missing", why: SCENARIO_NOT_RUN };
    }
    return { kind: "ok" };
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

/** Why a missing citation counts as missing, when its verdict gives no reason of its own. */
function absence(isPending: boolean): string {
  return isPending ? "which does not exist yet" : "which does not exist";
}

/** A problem when a draft spec has an event corpus, which only a released spec has. */
function draftCorpus(root: string, spec: string, shown: string): string[] {
  const corpus = `contracts/events/${basename(spec, ".md")}/`;
  const path = join(root, corpus);
  const hasCorpus =
    existsSync(path) && readdirSync(path, { withFileTypes: true }).some((e) => e.isDirectory());
  return hasCorpus
    ? [`${shown}: a draft, but \`${corpus}\` holds a corpus; ${DRAFT_CORPUS_HINT}`]
    : [];
}

/** One evidence row's failures, and what it waits for when the spec is a draft or it is marked. */
function checkRow(
  context: Context,
  shown: string,
  [id, cell]: [string, string],
  isDraft: boolean,
): SpecEvidence {
  const isMarked = cell.startsWith(PENDING_MARK);
  const isPending = isDraft || isMarked;
  const problems: string[] = [];
  const missing: string[] = [];
  const names = backticked(cell);
  if (names.length === 0) problems.push(`${shown}: row \`${id}\` names no evidence`);
  for (const name of names) {
    const at = `${shown}: row \`${id}\` cites \`${name}\``;
    const verdict = judge(context, shown, name);
    if (verdict.kind === "missing") missing.push(`${at}, ${verdict.why ?? absence(isPending)}`);
    if (verdict.kind === "problem") problems.push(`${at}, ${verdict.why}`);
  }
  if (isMarked && names.length > 0 && missing.length === 0) {
    problems.push(
      `${shown}: row \`${id}\` is marked \`${PENDING_MARK}\` but all its evidence exists; drop the marker`,
    );
  }
  return isPending
    ? { problems, pending: missing }
    : { problems: [...problems, ...missing], pending: [] };
}

/** One spec package's failures, and what it still waits for. */
function checkPackage(context: Context, spec: string): SpecEvidence {
  const shown = spec.slice(context.root.length);
  const markdown = readFileSync(spec, "utf8");
  const status = specStatus(markdown);
  const isDraft = status === "draft";
  const problems: string[] = isDraft ? draftCorpus(context.root, spec, shown) : [];
  const pending: string[] = [];
  for (const path of implementedBy(context.root, markdown)) {
    if (!existsSync(join(context.root, path))) {
      const line = `${shown}: \`Implemented by\` names \`${path}\`, ${absence(isDraft)}`;
      (isDraft ? pending : problems).push(line);
    }
  }
  if (status === undefined)
    problems.push(`${shown}: \`Status:\` must be \`draft\` or \`approved\``);
  const rows = evidenceRows(markdown);
  if (!rows.some(([id]) => id === REQUIRED_INVARIANT)) {
    problems.push(
      `${shown}: missing the \`${REQUIRED_INVARIANT}\` invariant (every domain is event-sourced)`,
    );
  }
  for (const row of rows) {
    const result = checkRow(context, shown, row, isDraft);
    problems.push(...result.problems);
    pending.push(...result.pending);
  }
  if (isDraft && pending.length === 0) {
    pending.push(`${shown}: every piece of evidence exists; set \`Status: approved\``);
  }
  return { problems, pending };
}

export function specEvidence(root: string): SpecEvidence {
  const problems: string[] = [];
  const pending: string[] = [];
  const specs = listFiles(join(root, "specs"), isSpecPackage);
  if (specs.length === 0) problems.push("specs/: no spec package found");
  const files = testFiles(root);
  const context = {
    root,
    titles: testTitles(files),
    scenarioFolders: scenarioFolders(root, files),
    cited: citations(root, specs),
  };
  for (const spec of specs) {
    const result = checkPackage(context, spec);
    problems.push(...result.problems);
    pending.push(...result.pending);
  }
  return { problems, pending };
}

/** The gate's check: prints what drafts and pending rows still owe, returns only the failures. */
export function checkSpecEvidence(root: string): string[] {
  const { problems, pending } = specEvidence(root);
  pending.forEach((line) => {
    console.log(`pending: ${line}`);
  });
  return problems;
}
