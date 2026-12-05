/**
 * The HTTP contract, copied from `python-template` and turned into types:
 *
 * - `contracts/api/ledger.openapi.json` must hash to the SHA-256 recorded in
 *   `contracts/api/ledger.openapi.lock.json`, next to the upstream commit it was copied from, so a
 *   hand edit of the copy fails and every update names its source;
 * - `src/api/schema.d.ts` must equal what openapi-typescript generates from that file.
 *
 * `node scripts/api-types.ts` writes the types; `--check` only compares (the `api-contract` gate).
 * Unsigned 64-bit integers become `bigint`, because JSON numbers above 2^53 - 1 lose precision;
 * `src/api/json.ts` reads and writes them without that loss.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import openapiTS, { astToString } from "openapi-typescript";
import { format, resolveConfig } from "prettier";
import ts from "typescript";

/** The copied OpenAPI document. */
export const CONTRACT = "contracts/api/ledger.openapi.json";
/** Where the copy came from and the hash it must have. */
export const LOCK = "contracts/api/ledger.openapi.lock.json";
/** The generated types. */
export const TYPES = "src/api/schema.d.ts";

/** The schema the backends use for every 64-bit unsigned integer (ids and amounts). */
const UNSIGNED_64 = "#/components/schemas/Unsigned64";

/** The first line of the generated file. */
const BANNER = `/** Generated from \`${CONTRACT}\` by \`scripts/api-types.ts\`; do not edit. */\n`;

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

/** Problems with the lock file, or with the copy's hash against it. */
export function lockProblems(lockText: string, contractText: string): string[] {
  let lock: unknown;
  try {
    lock = JSON.parse(lockText);
  } catch {
    return [`${LOCK}: not JSON`];
  }
  if (!isLock(lock)) return [`${LOCK}: needs string fields source, commit, path and sha256`];
  const problems: string[] = [];
  if (!/^[0-9a-f]{40}$/.test(lock.commit)) {
    problems.push(`${LOCK}: \`commit\` must be a full 40-character commit id`);
  }
  const actual = sha256(contractText);
  if (actual !== lock.sha256) {
    problems.push(
      `${CONTRACT}: SHA-256 ${actual} differs from the lock's ${lock.sha256}; copy the file from ${lock.source}@${lock.commit} and update the lock, never edit the copy`,
    );
  }
  return problems;
}

/** The types file openapi-typescript generates from `contractText`, formatted like the repo. */
export async function generateTypes(root: string, contractText: string): Promise<string> {
  const ast = await openapiTS(contractText, {
    immutable: true,
    transform: (_schema, metadata) =>
      metadata.path === UNSIGNED_64
        ? ts.factory.createKeywordTypeNode(ts.SyntaxKind.BigIntKeyword)
        : undefined,
  });
  const path = join(root, TYPES);
  const options = (await resolveConfig(path)) ?? {};
  return format(BANNER + astToString(ast), { ...options, filepath: path });
}

async function main(root: string, isCheck: boolean): Promise<number> {
  const contractText = readFileSync(join(root, CONTRACT), "utf8");
  const problems = lockProblems(readFileSync(join(root, LOCK), "utf8"), contractText);
  const generated = await generateTypes(root, contractText);
  if (isCheck) {
    if (readFileSync(join(root, TYPES), "utf8") !== generated) {
      problems.push(`${TYPES}: stale; run \`node scripts/api-types.ts\``);
    }
  } else {
    writeFileSync(join(root, TYPES), generated);
  }
  problems.forEach((problem) => {
    console.error(problem);
  });
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.main) {
  const root = join(import.meta.dirname, "..");
  process.exitCode = await main(root, process.argv.includes("--check"));
}
