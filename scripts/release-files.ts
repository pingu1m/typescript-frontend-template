/**
 * The production build is deployable as immutable files: every file in `dist/assets` carries a
 * content hash in its name (so a long cache is safe), `dist/version.json` names the commit the
 * build came from, and `dist/_headers` gives the hashed assets a one-year immutable cache. See
 * `docs/release.md`.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Vite's default asset name: `name-HASH.ext`, the hash eight URL-safe base64 characters. */
const HASHED_NAME = /^[\w.-]+-[\w-]{8}\.(js|css|svg|png|woff2)$/;

/** A full git commit id, or the build's stand-in when it had no git. */
const COMMIT = /^([0-9a-f]{40}|unknown)$/;

/** The cache rule the hashed assets must have. */
const IMMUTABLE_RULE = "/assets/*\n  Cache-Control: public, max-age=31536000, immutable";

/** The `commit` field of the version file's JSON, if there is one. */
function commitOf(text: string | undefined): unknown {
  try {
    const json: unknown = JSON.parse(text ?? "null");
    return typeof json === "object" && json !== null && "commit" in json ? json.commit : undefined;
  } catch {
    return undefined;
  }
}

/** Problems with the asset names, the version file's text and the headers file's text. */
export function releaseProblems(
  assetNames: readonly string[],
  versionText: string | undefined,
  headersText: string | undefined,
): string[] {
  const problems = assetNames
    .filter((name) => !HASHED_NAME.test(name))
    .map((name) => `dist/assets/${name}: no content hash in the name; it can't be cached forever`);
  if (assetNames.length === 0) problems.push("dist/assets is empty; run the build first");
  const commit = commitOf(versionText);
  if (typeof commit !== "string" || !COMMIT.test(commit)) {
    problems.push('dist/version.json: needs {"commit": "<40-character commit id>"}');
  }
  if (headersText?.includes(IMMUTABLE_RULE) !== true) {
    problems.push("dist/_headers: needs the one-year immutable cache rule for /assets/*");
  }
  return problems;
}

function readIfThere(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

export function checkReleaseFiles(root: string): readonly string[] {
  const dist = join(root, "dist");
  const assets = join(dist, "assets");
  return releaseProblems(
    existsSync(assets) ? readdirSync(assets) : [],
    readIfThere(join(dist, "version.json")),
    readIfThere(join(dist, "_headers")),
  );
}
