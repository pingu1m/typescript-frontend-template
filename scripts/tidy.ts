/**
 * Structural rules the linters don't cover, over every source file, test, script and config:
 *
 * - a file has at most {@link MAX_LINES} lines;
 * - a lint suppression names its rules and gives a reason after ` -- `; `@ts-` suppressions other
 *   than an explained `@ts-expect-error` are refused;
 * - a to-do marker names an issue, like `(#123)`;
 * - a top-level UPPER_CASE constant has a doc comment saying what it is and why;
 * - comments describe the end state, not the change history (see {@link HISTORY_OPENINGS});
 * - no commented-out code: AI tools copy defective commented-out code into new code (FSE 2026,
 *   "Comment Traps"); deleted code lives in git history;
 * - a lint suppression covers one line (`-next-line`), never a file or a block;
 * - tests of the pure core use no test doubles ({@link TEST_DOUBLE}): agents add mocks more often
 *   than people do (Hora and Robbes, MSR 2026, correlational), and the core needs none;
 * - no test assertion that cannot fail ({@link isTautologicalAssertion});
 * - the config that keeps the core pure and the types strict is still in place (see
 *   {@link REQUIRED});
 * - docs name only paths that exist (`doc-paths.ts`); a `Tier: cheap` plan has allowed files, stop
 *   conditions and a Done when line per step (`plan-tier.ts`); the event corpus is append-only;
 * - no tracked file holds a zero-width, bidirectional control or tag character (`hidden-chars.ts`);
 * - git hooks, agent hooks and editor tasks run only what the allow-list names (`agent-config.ts`).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { checkAgentConfig } from "./agent-config.ts";
import { appendOnlyProblems } from "./append-only.ts";
import { checkDocPaths } from "./doc-paths.ts";
import { checkHiddenCharacters } from "./hidden-chars.ts";
import { checkPlanTiers } from "./plan-tier.ts";
import { listFiles } from "./spec-evidence.ts";

/** The largest a file may grow before it must be split; most modules here are under 150. */
const MAX_LINES = 400;

/** Source folders checked file by file. Root-level config files are checked too. */
const DIRS = ["src", "scripts", "e2e"];

/** Files tidy reads: TypeScript and JavaScript. */
const SOURCE_FILE = /\.(ts|tsx|js|cjs|mjs)$/;

/** Openings that mark a comment as change history rather than an explanation of the code. */
const HISTORY_OPENINGS = [
  "added",
  "changed",
  "now ",
  "previously",
  "was ",
  "fixed",
  "updated",
  "removed",
  "replaced",
  "refactored",
];

/** Openings that mark a comment as a statement rather than prose. */
const CODE_OPENINGS = [
  "const ",
  "let ",
  "var ",
  "import ",
  "export ",
  "return ",
  "await ",
  "if (",
  "for (",
  "function ",
  "console.",
  "throw ",
  "expect(",
  "<",
];

/** Endings that mark a comment as a statement rather than prose. */
const CODE_ENDINGS = [";", "{", "}", ");", "/>"];

/** The suppression markers, built from pieces so this file doesn't flag itself. */
const LINT_DISABLE = ["eslint", "disable"].join("-");
/** The one accepted lint suppression: it covers the next line only. */
const LINT_DISABLE_NEXT_LINE = `${LINT_DISABLE}-next-line`;
/** Tests of the pure core; they call it directly, with no test doubles. */
const CORE_TEST = /^\/?src\/domain\/.*\.test\.ts$/;
/** Test files, where assertions are checked. */
const TEST_FILE = /\.test\.tsx?$/;
/** Vitest's test doubles. */
const TEST_DOUBLE = /\bvi\.(mock|fn|spyOn|stubGlobal)\(/;
/**
 * `expect(x).toBe(x)` and friends: the same name on both sides. Calls are left out, because
 * `expect(store.load()).toBe(store.load())` checks that two calls agree.
 */
const SAME_BOTH_SIDES = /expect\(([\w$.]+)\)\.(?:not\.)?(?:toBe|toEqual|toStrictEqual)\(\1\)/;
/** `expect(true)` and other assertions on a literal: the code under test is not involved. */
const LITERAL_SUBJECT = /expect\((?:true|false|null|undefined|-?\d+n?|"[^"]*"|'[^']*')\)\./;
/** The one accepted type-check suppression; it fails when the error it expects goes away. */
const TS_EXPECT = ["@ts", "expect-error"].join("-");
/** Type-check suppressions that are never accepted: they hide errors silently. */
const TS_BANNED = [["@ts", "ignore"].join("-"), ["@ts", "nocheck"].join("-")];
/** To-do markers that must name an issue. */
const TASK_MARKERS = [["TO", "DO"].join(""), ["FIX", "ME"].join("")];

/** Guard config that must stay, because removing it would quietly switch off a guarantee. */
export const REQUIRED: readonly {
  readonly file: string;
  readonly text: string;
  readonly why: string;
}[] = [
  { file: "tsconfig.json", text: '"strict": true', why: "strict types" },
  {
    file: "tsconfig.json",
    text: '"noUncheckedIndexedAccess": true',
    why: "index reads may be undefined",
  },
  {
    file: "tsconfig.json",
    text: '"exactOptionalPropertyTypes": true',
    why: "optional is not undefined",
  },
  {
    file: "tsconfig.json",
    text: '"noImplicitReturns": true',
    why: "every path returns a value",
  },
  {
    file: "tsconfig.domain.json",
    text: '"lib": ["ES2023"]',
    why: "the core compiles without the DOM",
  },
  {
    file: "tsconfig.domain.json",
    text: '"types": []',
    why: "the core compiles without Node or Vite types",
  },
  {
    file: "eslint.config.js",
    text: 'name: "domain/purity"',
    why: "the core's lint ban on clocks, randomness, globals and throw",
  },
  {
    file: "eslint.config.js",
    text: "tseslint.configs.strictTypeChecked",
    why: "the type-aware no-unsafe-* rules",
  },
  {
    file: "eslint.config.js",
    text: 'reportUnusedDisableDirectives: "error"',
    why: "stale suppressions fail",
  },
  {
    file: "eslint.config.js",
    text: 'assertionStyle: "never"',
    why: "no `as` assertions",
  },
  {
    file: "eslint.config.js",
    text: "reactHooks.configs.flat.recommended",
    why: "the rules of hooks and the compiler-derived rules",
  },
  {
    file: "eslint.config.js",
    text: "jsxA11y.flatConfigs.strict",
    why: "the strict accessibility rules on src/ui",
  },
  {
    file: "eslint.config.js",
    text: 'custom: { regex: "^[IT][A-Z]", match: false }',
    why: "no `I` or `T` prefixes on type names",
  },
  {
    file: "scripts/gate.ts",
    text: '["eslint", "--max-warnings", "0", "."]',
    why: "lint warnings fail the gate",
  },
  {
    file: "scripts/gate.ts",
    text: '{ name: "bundle-budget", check: checkBundleBudget }',
    why: "the gzip budget on the production build",
  },
  {
    file: "scripts/gate.ts",
    text: '"osv-scanner",\n      "scan",\n      "source",',
    why: "known vulnerabilities in any locked dependency fail the gate",
  },
  {
    file: "scripts/gate.ts",
    text: '{ name: "licenses", check: checkLicenses }',
    why: "runtime dependencies stay on the licence allow-list",
  },
  {
    file: ".dependency-cruiser.cjs",
    text: 'name: "domain-is-pure"',
    why: "the core imports nothing outside itself",
  },
  {
    file: ".dependency-cruiser.cjs",
    text: 'name: "scripts-outside-src"',
    why: "the tooling never imports the app",
  },
  {
    file: "scripts/gate.ts",
    text: '{ name: "api-contract", check: ["node", "scripts/api-types.ts", "--check"] }',
    why: "the API copy matches its upstream lock and the generated types match the copy",
  },
  {
    file: "scripts/gate.ts",
    text: '{ name: "release-files", check: checkReleaseFiles }',
    why: "hashed asset names, the commit stamp and the immutable cache rule",
  },
  {
    file: ".dependency-cruiser.cjs",
    text: 'name: "telemetry-stays-in-shell"',
    why: "the core and the screens never import the telemetry port",
  },
  {
    file: ".dependency-cruiser.cjs",
    text: 'name: "api-is-an-adapter"',
    why: "only the entry point wires the HTTP adapter; the shell depends on its port",
  },
  {
    file: "scripts/gate.ts",
    text: '["depcruise", "src", "scripts"]',
    why: "the boundaries gate covers the tooling too",
  },
  {
    file: "pnpm-workspace.yaml",
    text: "minimumReleaseAge: 4320",
    why: "the three-day release cooldown",
  },
  {
    file: "renovate.json",
    text: '"minimumReleaseAge": "3 days"',
    why: "the update bot waits as long as pnpm's floor, or its PRs fail to lock",
  },
  {
    file: "pnpm-workspace.yaml",
    text: "trustPolicy: no-downgrade",
    why: "a version with weaker publish evidence than its predecessor fails the install",
  },
  {
    file: "pnpm-workspace.yaml",
    text: "strictDepBuilds: true",
    why: "install scripts stay blocked",
  },
];

/** The text of a comment on this line, or `undefined` when the line has none. */
function commentOf(line: string): string | undefined {
  const trimmed = line.trim();
  if (
    trimmed.startsWith("//") ||
    trimmed.startsWith("/*") ||
    trimmed.startsWith("*") ||
    trimmed.startsWith("{/*")
  ) {
    return trimmed;
  }
  const inline = line.indexOf(" // ");
  return inline >= 0 ? line.slice(inline + 1) : undefined;
}

/** The text after `//` when the whole line is a plain line comment. */
function lineComment(line: string): string | undefined {
  const trimmed = line.trim();
  return trimmed.startsWith("//") && !trimmed.startsWith("///")
    ? trimmed.slice(2).trim()
    : undefined;
}

export function isCommentedOutCode(line: string): boolean {
  const text = lineComment(line);
  if (text === undefined || text.startsWith(LINT_DISABLE)) return false;
  return (
    CODE_OPENINGS.some((opening) => text.startsWith(opening)) ||
    CODE_ENDINGS.some((ending) => text.endsWith(ending))
  );
}

export function isHistoryComment(line: string): boolean {
  const text = lineComment(line)?.toLowerCase();
  return text !== undefined && HISTORY_OPENINGS.some((opening) => text.startsWith(opening));
}

export function suppressionProblem(comment: string): string | undefined {
  if (TS_BANNED.some((marker) => comment.includes(marker))) {
    return `use ${TS_EXPECT} with a description; other @ts- suppressions hide errors silently`;
  }
  const expectAt = comment.indexOf(TS_EXPECT);
  if (
    expectAt >= 0 &&
    comment
      .slice(expectAt + TS_EXPECT.length)
      .replace("*/", "")
      .trim().length < 10
  ) {
    return `${TS_EXPECT} needs a description of the error it expects`;
  }
  const disableAt = comment.indexOf(LINT_DISABLE);
  if (disableAt < 0) return undefined;
  const directive = /^[a-z-]+/.exec(comment.slice(disableAt))?.[0];
  if (directive !== LINT_DISABLE_NEXT_LINE) {
    return `use ${LINT_DISABLE_NEXT_LINE}; a suppression covers one line, not a file or a block`;
  }
  const [rules = "", reason = ""] = comment.slice(disableAt + directive.length).split(" -- ");
  if (rules.replace("*/", "").trim() === "")
    return "a lint suppression must name the rules it turns off";
  return reason.replace("*/", "").trim().length < 10
    ? "a lint suppression needs a reason after ` -- `"
    : undefined;
}

/** Whether an assertion passes whatever the code under test does. */
function isTautologicalAssertion(line: string): boolean {
  return SAME_BOTH_SIDES.test(line) || LITERAL_SUBJECT.test(line);
}

/** Problems that only apply to test files: always-true assertions, doubles in core tests. */
function testProblems(shown: string, line: string): string[] {
  if (!TEST_FILE.test(shown)) return [];
  const problems: string[] = [];
  if (isTautologicalAssertion(line)) {
    problems.push("assertion cannot fail; assert what the code must do");
  }
  if (CORE_TEST.test(shown) && TEST_DOUBLE.test(line)) {
    problems.push("mock in a core test; the core is pure, call it directly");
  }
  return problems;
}

/** Whether a top-level UPPER_CASE constant lacks a doc comment, skipping suppression lines. */
function isUndocumentedConstant(lines: readonly string[], index: number): boolean {
  if (!/^(export )?const [A-Z][A-Z0-9_]*\b/.test(lines[index] ?? "")) return false;
  const above = lines
    .slice(0, index)
    .reverse()
    .find((line) => !line.trim().startsWith(`// ${LINT_DISABLE}`));
  return !(above ?? "").trim().endsWith("*/");
}

export function checkFile(shown: string, text: string): string[] {
  const lines = text.split("\n");
  const problems: string[] = [];
  if (lines.length > MAX_LINES) {
    problems.push(`${shown}: ${String(lines.length)} lines (max ${String(MAX_LINES)}); split it`);
  }
  lines.forEach((line, index) => {
    const at = `${shown}:${String(index + 1)}`;
    const comment = commentOf(line);
    const suppression = comment === undefined ? undefined : suppressionProblem(comment);
    if (suppression !== undefined) problems.push(`${at}: ${suppression}`);
    if (
      comment !== undefined &&
      TASK_MARKERS.some((m) => comment.includes(m)) &&
      !/\(#\d+\)/.test(comment)
    ) {
      problems.push(`${at}: a to-do marker needs an issue number, like (#123)`);
    }
    if (isHistoryComment(line)) {
      problems.push(
        `${at}: comment describes change history; say what the code does and why, and put history in the commit`,
      );
    }
    if (isCommentedOutCode(line))
      problems.push(`${at}: commented-out code; delete it (git keeps the history)`);
    testProblems(shown, line).forEach((problem) => problems.push(`${at}: ${problem}`));
    if (isUndocumentedConstant(lines, index)) {
      problems.push(
        `${at}: constant without a /** doc */ saying what it is and why it has this value`,
      );
    }
  });
  return problems;
}

export function checkTidy(root: string): string[] {
  const rootFiles = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isFile() && SOURCE_FILE.test(entry.name))
    .map((entry) => join(root, entry.name));
  const files = [
    ...rootFiles,
    ...DIRS.flatMap((dir) => listFiles(join(root, dir), (name) => SOURCE_FILE.test(name))),
  ];
  const problems = files.flatMap((file) =>
    checkFile(file.slice(root.length), readFileSync(file, "utf8")),
  );
  return [
    ...problems,
    ...missingGuards((file) => readFileSync(join(root, file), "utf8")),
    ...checkDocPaths(root),
    ...checkPlanTiers(root),
    ...checkHiddenCharacters(root),
    ...appendOnlyProblems(root),
    ...checkAgentConfig(root),
  ];
}

/** One problem for each {@link REQUIRED} guard whose text is gone from its file. */
export function missingGuards(read: (file: string) => string): string[] {
  return REQUIRED.filter(({ file, text }) => !read(file).includes(text)).map(
    ({ file, text, why }) => `${file}: missing \`${text}\` (${why})`,
  );
}
