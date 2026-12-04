/**
 * A deterministic byte budget on the production build: the gzip size of everything in
 * `dist/assets` must stay under one limit. Byte counts do not vary between runs, unlike
 * Lighthouse timings, so this can fail a PR without flaking.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

/** Gzip bytes allowed for all built assets; the build was about 108 KiB when the budget was set. */
const BUDGET_GZIP_BYTES = 128 * 1024;

/** Reports every way the built assets break the budget. */
export function budgetProblems(
  gzipBytesByFile: ReadonlyMap<string, number>,
  budgetBytes: number,
): readonly string[] {
  if (gzipBytesByFile.size === 0) {
    return ["bundle budget: dist/assets is empty; run the build first"];
  }
  const total = [...gzipBytesByFile.values()].reduce((sum, bytes) => sum + bytes, 0);
  return total > budgetBytes
    ? [
        `bundle budget: ${String(total)} gzip bytes exceeds ${String(budgetBytes)}; the budget grows only with owner approval`,
      ]
    : [];
}

/** Gzips every file in `dist/assets` and checks it against {@link BUDGET_GZIP_BYTES}. */
export function checkBundleBudget(root: string): readonly string[] {
  const assets = join(root, "dist", "assets");
  const sizes = new Map<string, number>();
  for (const name of readdirSync(assets)) {
    sizes.set(name, gzipSync(readFileSync(join(assets, name))).length);
  }
  return budgetProblems(sizes, BUDGET_GZIP_BYTES);
}
