/**
 * `pnpm gate`: every check CI runs, in one list, so local runs and CI can't drift apart.
 *
 * - `ci` runs every gate in order and stops at the first failure. It must pass before anyone
 *   says "done".
 * - `fast` runs the {@link FAST} subset the same way, with ESLint's cache: the Stop hook and the
 *   pre-push git hook both call it. A cache is not merge evidence, so `ci` and `evidence` lint
 *   uncached.
 * - `evidence` runs every gate without stopping and writes `target/evidence/evidence.json`.
 * - `bundle` wraps that file and every CI job's result (the JSON of CI's `needs` context, in the
 *   `NEEDS` environment variable) into `target/evidence/bundle.json`.
 * - `tidy`, `spec-evidence` and `spec-ears` run one structural check on its own.
 *
 * Run directly by Node 24 (`node scripts/gate.ts`), which strips the types; no build step.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { type GateResult, writeBundle, writeEvidence } from "./evidence.ts";
import { checkBundleBudget } from "./bundle-budget.ts";
import { checkLicenses } from "./licenses.ts";
import { checkReleaseFiles } from "./release-files.ts";
import { specEars } from "./spec-ears.ts";
import { checkSpecEvidence } from "./spec-evidence.ts";
import { checkTidy } from "./tidy.ts";

/** The repository root: the parent of this file's folder. */
export const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** A program from `node_modules/.bin` (or `PATH`), or a check in this folder returning problems. */
type Check = readonly string[] | ((root: string) => readonly string[]);

/** Every gate, cheapest first, so a failing run stops early. CI runs exactly this list. */
const GATES: readonly { readonly name: string; readonly check: Check }[] = [
  { name: "format", check: ["prettier", "--check", "--log-level", "warn", "."] },
  { name: "tidy", check: checkTidy },
  { name: "spec-evidence", check: checkSpecEvidence },
  { name: "spec-ears", check: specEars },
  { name: "typos", check: ["typos"] },
  {
    name: "audit",
    check: [
      "osv-scanner",
      "scan",
      "source",
      "--verbosity",
      "error",
      "--lockfile",
      "pnpm-lock.yaml",
    ],
  },
  { name: "licenses", check: checkLicenses },
  { name: "api-contract", check: ["node", "scripts/api-types.ts", "--check"] },
  { name: "types", check: ["tsc", "-p", "tsconfig.json"] },
  { name: "types-tooling", check: ["tsc", "-p", "tsconfig.node.json"] },
  { name: "types-e2e", check: ["tsc", "-p", "tsconfig.e2e.json"] },
  { name: "core-purity", check: ["tsc", "-p", "tsconfig.domain.json"] },
  { name: "lint", check: ["eslint", "--max-warnings", "0", "."] },
  { name: "boundaries", check: ["depcruise", "src", "scripts"] },
  { name: "knip", check: ["knip"] },
  { name: "test", check: ["vitest", "run"] },
  { name: "build", check: ["vite", "build", "--logLevel", "warn"] },
  { name: "bundle-budget", check: checkBundleBudget },
  { name: "release-files", check: checkReleaseFiles },
];

/**
 * The gates that need no network and no build, about 10 to 20 s warm: what the Stop hook and the
 * pre-push hook run. Everything else (audit, licences, API contract, build, bundle budget, release
 * files) runs only in `ci`.
 */
const FAST = new Set([
  "format",
  "tidy",
  "spec-evidence",
  "spec-ears",
  "typos",
  "types",
  "types-tooling",
  "types-e2e",
  "core-purity",
  "lint",
  "boundaries",
  "knip",
  "test",
]);

/** The `lint` gate with ESLint's cache, used only by `fast`. */
const CACHED_LINT: Check = [
  "eslint",
  "--max-warnings",
  "0",
  "--cache",
  "--cache-location",
  "node_modules/.cache/eslint/",
  ".",
];

/** The fast subset of {@link GATES}, in the same order, with the cached lint. */
export const FAST_GATES = GATES.filter(({ name }) => FAST.has(name)).map((gate) =>
  gate.name === "lint" ? { name: gate.name, check: CACHED_LINT } : gate,
);

/** The usage text for `--help` and unknown commands. */
const HELP = `usage: node scripts/gate.ts <command>

commands:
  ci             run every gate, stop at the first failure
  fast           run the no-network, no-build gates (what the Stop and pre-push hooks run)
  evidence       run every gate, write target/evidence/evidence.json
  bundle         add every CI job's result (NEEDS) to it, write target/evidence/bundle.json
  spec-evidence  check every invariant in specs/ names its own evidence; list what drafts and pending rows still owe
  spec-ears      check every requirement row in specs/ is one EARS sentence; count open questions
  tidy           check file size, suppressions, to-do markers, comments, guard config, doc paths,
                 hidden characters and cheap-tier plans
`;

function runProgram(root: string, [program = "", ...args]: readonly string[]): readonly string[] {
  const path = [join(root, "node_modules", ".bin"), process.env["PATH"] ?? ""].join(delimiter);
  const outcome = spawnSync(program, args, {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PATH: path, NO_COLOR: "1" },
  });
  if (outcome.error !== undefined) {
    return [
      `could not start \`${program}\` (${outcome.error.message}); install it as docs/repository-setup.md#local-tools says`,
    ];
  }
  return outcome.status === 0
    ? []
    : [`\`${[program, ...args].join(" ")}\` exited with ${String(outcome.status)}`];
}

/** Without an install, `PATH` could reach a global tool of another version and fail on style alone. */
const MISSING_INSTALL = "node_modules/.bin is missing; run `pnpm install --frozen-lockfile` first";

/** Runs the gates and returns the result of every gate that ran. */
export function runGates(
  root: string,
  shouldStopAtFirstFailure: boolean,
  gates: typeof GATES = GATES,
): GateResult[] {
  if (!existsSync(join(root, "node_modules", ".bin"))) {
    console.log("== install");
    console.log(`!! ${MISSING_INSTALL}`);
    return [{ name: "install", passed: false, seconds: 0 }];
  }
  const results: GateResult[] = [];
  for (const { name, check } of gates) {
    console.log(`== ${name}`);
    const started = performance.now();
    const problems = typeof check === "function" ? check(root) : runProgram(root, check);
    const seconds = (performance.now() - started) / 1000;
    problems.forEach((problem) => {
      console.log(`!! ${problem}`);
    });
    results.push({ name, passed: problems.length === 0, seconds });
    if (problems.length > 0 && shouldStopAtFirstFailure) break;
  }
  return results;
}

function report(results: readonly GateResult[]): number {
  console.log(
    results
      .map((r) => `${r.passed ? "ok  " : "FAIL"} ${r.name} (${r.seconds.toFixed(1)}s)`)
      .join("\n"),
  );
  const failed = results.filter((result) => !result.passed).map((result) => result.name);
  if (failed.length > 0) {
    console.error(`gate: failed gates: ${failed.join(", ")}`);
    return 1;
  }
  return 0;
}

function single(problems: readonly string[], name: string): number {
  problems.forEach((problem) => {
    console.error(problem);
  });
  if (problems.length === 0) console.log(`${name}: ok`);
  return problems.length === 0 ? 0 : 1;
}

function main(command: string): number {
  switch (command) {
    case "ci":
      return report(runGates(ROOT, true));
    case "fast":
      return report(runGates(ROOT, true, FAST_GATES));
    case "evidence": {
      const results = runGates(ROOT, false);
      console.log(`evidence: wrote ${writeEvidence(ROOT, results)}`);
      return report(results);
    }
    case "bundle":
      return writeBundle(ROOT, JSON.parse(process.env["NEEDS"] ?? "{}")) ? 0 : 1;
    case "tidy":
      return single(checkTidy(ROOT), "tidy");
    case "spec-evidence":
      return single(checkSpecEvidence(ROOT), "spec-evidence");
    case "spec-ears":
      return single(specEars(ROOT), "spec-ears");
    default:
      console.log(HELP);
      return command === "--help" ? 0 : 1;
  }
}

if (import.meta.main) {
  process.exitCode = main(process.argv[2] ?? "--help");
}
