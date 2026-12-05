/**
 * The evidence file: gate results bound to the exact commit, toolchain, lockfile and the
 * human-owned policy files (by git object id). The `gate` job writes and uploads it; the final
 * `evidence` job wraps it with every other job's result into one bundle and, on public
 * repositories, signs that with an artifact attestation. A merge controller checks the bundle
 * instead of trusting a green badge.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type GateResult = {
  readonly name: string;
  readonly passed: boolean;
  readonly seconds: number;
};

/**
 * Paths whose exact content the evidence records: intent, the gates and their config, the agent
 * config (the lane-D list in docs/trusted-merge.md), CI and the supply chain. A path the
 * repository lacks records an empty id, so adding one later shows up as a change.
 */
const POLICY_PATHS = [
  "contracts",
  "specs",
  "e2e",
  "src/domain/spec-table.test.ts",
  "src/domain/properties.test.ts",
  "scripts",
  "eslint.config.js",
  ".dependency-cruiser.cjs",
  "tsconfig.json",
  "tsconfig.domain.json",
  "tsconfig.node.json",
  "tsconfig.e2e.json",
  "vite.config.ts",
  "playwright.config.ts",
  "stryker.config.json",
  "AGENTS.md",
  "CLAUDE.md",
  ".claude",
  ".mcp.json",
  ".codex",
  ".gemini",
  ".cursor",
  ".vscode",
  ".github",
  "renovate.json",
  "osv-scanner.toml",
  ".gitleaks.toml",
  ".gitleaksignore",
  ".node-version",
  ".npmrc",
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

type EvidenceBundle = {
  readonly schema: string;
  readonly commit: string;
  readonly required: readonly string[];
  readonly jobs: Readonly<Record<string, string>>;
  readonly gate: unknown;
  readonly result: "passed" | "failed";
};

/** Where the gate's evidence and the bundle are written, relative to the repository root. */
const EVIDENCE_DIR = join("target", "evidence");

/** The jobs branch protection requires; the bundle passes only when each of them succeeded. */
const REQUIRED_JOBS = ["gate", "e2e"];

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
  return writeJson(root, "evidence.json", evidence);
}

function writeJson(root: string, name: string, value: unknown): string {
  const dir = join(root, EVIDENCE_DIR);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, name);
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
  return path;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Each job's conclusion from CI's `needs` context, such as `{ gate: "success" }`. */
export function jobResults(needs: unknown): Record<string, string> {
  if (!isRecord(needs)) return {};
  return Object.fromEntries(
    Object.entries(needs).map(([job, value]) => [
      job,
      isRecord(value) && typeof value["result"] === "string" ? value["result"] : "unknown",
    ]),
  );
}

/**
 * The evidence bundle: the gate's evidence plus the result of every other CI job for the same
 * commit. It passes when every required job succeeded, every other job succeeded or was skipped
 * (some run only on some events), and the gate's evidence names this commit.
 */
export function bundle(
  commit: string,
  gate: unknown,
  jobs: Readonly<Record<string, string>>,
): EvidenceBundle {
  const isGateForCommit =
    isRecord(gate) && isRecord(gate["change"]) && gate["change"]["commit"] === commit;
  const hasPassed =
    isGateForCommit &&
    isRecord(gate) &&
    gate["result"] === "passed" &&
    REQUIRED_JOBS.every((job) => jobs[job] === "success") &&
    Object.values(jobs).every((result) => result === "success" || result === "skipped");
  return {
    schema: "ts-pr-evidence-bundle/v1-lite",
    commit,
    required: REQUIRED_JOBS,
    jobs,
    gate: gate ?? null,
    result: hasPassed ? "passed" : "failed",
  };
}

/**
 * Reads the gate's evidence from `target/evidence/evidence.json`, writes
 * `target/evidence/bundle.json` and returns whether the bundle passed.
 */
export function writeBundle(root: string, needs: unknown): boolean {
  const gatePath = join(root, EVIDENCE_DIR, "evidence.json");
  const gate: unknown = existsSync(gatePath) ? JSON.parse(readFileSync(gatePath, "utf8")) : null;
  const commit = output(root, "git", ["rev-parse", "HEAD"]);
  const result = bundle(commit, gate, jobResults(needs));
  console.log(`evidence: wrote ${writeJson(root, "bundle.json", result)}`);
  return result.result === "passed";
}
