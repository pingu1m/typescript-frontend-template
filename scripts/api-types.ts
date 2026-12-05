/**
 * The HTTP contract, copied from the backend and turned into types:
 *
 * - `contracts/api/` holds one lock, `<name>.openapi.lock.json`, whose `path` names the file in the
 *   backend repository; the copy sits in `contracts/api/` under that file's name (the template ships
 *   `ledger.openapi.json` from `python-template`). Switching backends means a new copy and lock,
 *   never an edit here;
 * - the copy must hash to the lock's SHA-256, next to the upstream commit it was copied from, so a
 *   hand edit of the copy fails and every update names its source;
 * - `src/api/schema.d.ts` must equal what openapi-typescript generates from that file.
 *
 * A project with no backend yet has no lock and no `src/api/schema.d.ts`, and passes; a types file
 * without a lock fails. `node scripts/api-types.ts` writes the types; `--check` only compares (the
 * `api-contract` gate).
 * Unsigned 64-bit integers become `bigint`, because JSON numbers above 2^53 - 1 lose precision;
 * `src/api/json.ts` reads and writes them without that loss.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import openapiTS, { astToString } from "openapi-typescript";
import { format, resolveConfig } from "prettier";
import ts from "typescript";

/** The folder holding the copied OpenAPI document and its lock. */
export const API_DIR = "contracts/api";
/** The lock's file-name ending: where the copy came from and the hash it must have. */
const LOCK_SUFFIX = ".openapi.lock.json";
/** The generated types. */
export const TYPES = "src/api/schema.d.ts";

/** The schema the backends use for every 64-bit unsigned integer (ids and amounts). */
const UNSIGNED_64 = "#/components/schemas/Unsigned64";

/** The first line of the generated file. */
function banner(contract: string): string {
  return `/** Generated from \`${contract}\` by \`scripts/api-types.ts\`; do not edit. */\n`;
}

export type Lock = {
  readonly source: string;
  readonly commit: string;
  readonly path: string;
  readonly sha256: string;
};

function isLock(value: unknown): value is Lock {
  return (
    typeof value === "object" &&
    value !== null &&
    "source" in value &&
    typeof value.source === "string" &&
    "commit" in value &&
    typeof value.commit === "string" &&
    "path" in value &&
    typeof value.path === "string" &&
    "sha256" in value &&
    typeof value.sha256 === "string"
  );
}

export function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** The lock files in `contracts/api/`, as repository paths. */
export function lockFiles(root: string): string[] {
  const dir = join(root, API_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(LOCK_SUFFIX))
    .sort()
    .map((name) => `${API_DIR}/${name}`);
}

/** The lock, or `undefined` when its text is not one. */
export function parseLock(lockText: string): Lock | undefined {
  try {
    const lock: unknown = JSON.parse(lockText);
    return isLock(lock) ? lock : undefined;
  } catch {
    return undefined;
  }
}

/** Where the copy of the lock's upstream file sits: `contracts/api/` and the upstream file name. */
export function contractPath(lock: Lock): string {
  return `${API_DIR}/${basename(lock.path)}`;
}

/** Problems with the lock file at `lockPath`, or with the copy's hash against it. */
export function lockProblems(lockPath: string, lockText: string, contractText: string): string[] {
  const lock = parseLock(lockText);
  if (lock === undefined) {
    return [`${lockPath}: needs to be JSON with string fields source, commit, path and sha256`];
  }
  const problems: string[] = [];
  if (!/^[0-9a-f]{40}$/.test(lock.commit)) {
    problems.push(`${lockPath}: \`commit\` must be a full 40-character commit id`);
  }
  const actual = sha256(contractText);
  if (actual !== lock.sha256) {
    problems.push(
      `${contractPath(lock)}: SHA-256 ${actual} differs from the lock's ${lock.sha256}; copy the file from ${lock.source}@${lock.commit} and update the lock, never edit the copy`,
    );
  }
  return problems;
}

/** The types file openapi-typescript generates from `contractText`, formatted like the repo. */
export async function generateTypes(
  root: string,
  contract: string,
  contractText: string,
): Promise<string> {
  const ast = await openapiTS(contractText, {
    immutable: true,
    transform: (_schema, metadata) =>
      metadata.path === UNSIGNED_64
        ? ts.factory.createKeywordTypeNode(ts.SyntaxKind.BigIntKeyword)
        : undefined,
  });
  const path = join(root, TYPES);
  const options = (await resolveConfig(path)) ?? {};
  return format(banner(contract) + astToString(ast), { ...options, filepath: path });
}

/**
 * Every problem with the API contract in `root`. With `shouldWrite`, the types file is rewritten
 * instead of compared.
 */
export async function contractProblems(root: string, shouldWrite: boolean): Promise<string[]> {
  const read = (path: string): string => readFileSync(join(root, path), "utf8");
  const locks = lockFiles(root);
  if (locks.length > 1) {
    return [`${API_DIR}: one \`*${LOCK_SUFFIX}\` expected, found ${locks.join(", ")}`];
  }
  const [lockPath] = locks;
  if (lockPath === undefined) {
    return existsSync(join(root, TYPES))
      ? [`${TYPES}: no \`*${LOCK_SUFFIX}\` in \`${API_DIR}\` to generate it from`]
      : [];
  }
  const lockText = read(lockPath);
  const lock = parseLock(lockText);
  if (lock === undefined) return lockProblems(lockPath, lockText, "");
  const contract = contractPath(lock);
  if (!existsSync(join(root, contract))) {
    return [`${lockPath}: names \`${lock.path}\`, but \`${contract}\` is missing`];
  }
  const contractText = read(contract);
  const problems = lockProblems(lockPath, lockText, contractText);
  const generated = await generateTypes(root, contract, contractText);
  if (shouldWrite) {
    writeFileSync(join(root, TYPES), generated);
  } else if (!existsSync(join(root, TYPES)) || read(TYPES) !== generated) {
    problems.push(`${TYPES}: stale; run \`node scripts/api-types.ts\``);
  }
  return problems;
}

if (import.meta.main) {
  const root = join(import.meta.dirname, "..");
  const problems = await contractProblems(root, !process.argv.includes("--check"));
  problems.forEach((problem) => {
    console.error(problem);
  });
  process.exitCode = problems.length === 0 ? 0 : 1;
}
