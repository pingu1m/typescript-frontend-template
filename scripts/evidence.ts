/**
 * The evidence file: gate results bound to the exact commit, toolchain, lockfile and the
 * human-owned policy files (by git object id). CI uploads it and, on public repositories, signs it
 * with an artifact attestation; a merge controller checks it instead of trusting a green badge.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type GateResult = {
  readonly name: string;
  readonly passed: boolean;
  readonly seconds: number;
};

/**
 * Paths whose exact content the evidence records: intent, the gates and their config, the agent
 * harness, CI and the supply chain.
 */
const POLICY_PATHS = [
  "contracts",
  "specs",
  "e2e",
  "scripts",
  "eslint.config.js",
  ".dependency-cruiser.cjs",
  "tsconfig.json",
  "tsconfig.domain.json",
  "tsconfig.node.json",
  "vite.config.ts",
  "playwright.config.ts",
  "stryker.config.json",
  ".claude/settings.json",
  ".github/workflows",
  "pnpm-workspace.yaml",
  "package.json",
];

/** Runs a program and returns its trimmed output, or "" when it fails. */
function output(root: string, program: string, args: readonly string[]): string {
  try {
    return execFileSync(program, args, { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
  } catch {
    return "";
  }
}

/** Writes `target/evidence/evidence.json` and returns its path. */
export function writeEvidence(root: string, results: readonly GateResult[]): string {
  const git = (...args: string[]): string => output(root, "git", args);
  const evidence = {
    schema: "ts-pr-evidence/v1-lite",
    change: {
      commit: git("rev-parse", "HEAD"),
      tree: git("rev-parse", "HEAD^{tree}"),
      dirty: git("status", "--porcelain") !== "",
    },
    environment: {
      node: process.version,
      pnpm: output(root, "pnpm", ["--version"]),
      typescript: output(root, join(root, "node_modules", ".bin", "tsc"), ["--version"]),
      pnpm_lock: git("hash-object", "pnpm-lock.yaml"),
    },
    policy: Object.fromEntries(
      POLICY_PATHS.map((path) => [path, git("rev-parse", `HEAD:${path}`)]),
    ),
    gates: results.map((r) => ({
      name: r.name,
      result: r.passed ? "passed" : "failed",
      seconds: Number(r.seconds.toFixed(1)),
    })),
    result: results.every((r) => r.passed) ? "passed" : "failed",
  };
  const dir = join(root, "target", "evidence");
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "evidence.json");
  writeFileSync(path, `${JSON.stringify(evidence, null, 2)}\n`);
  return path;
}
