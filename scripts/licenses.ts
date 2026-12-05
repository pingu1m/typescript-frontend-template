/**
 * Every runtime dependency (`pnpm licenses list --json --prod`) carries a licence on the allow-list
 * the three sibling templates share, or has a recorded exception. Development dependencies never
 * ship to the browser, so they are not checked here. The evidence job imports this file without
 * installing dependencies, so it uses only Node built-ins.
 */
import { spawnSync } from "node:child_process";

/**
 * The shared allow-list: `rust-template`'s `deny.toml` list plus 0BSD and PSF-2.0. Anything else is
 * an owner-approved exception in {@link EXCEPTIONS}, never a new entry here.
 */
export const ALLOWED_LICENSES: ReadonlySet<string> = new Set([
  "MIT",
  "Apache-2.0",
  "Apache-2.0 WITH LLVM-exception",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "Zlib",
  "Unicode-3.0",
  "0BSD",
  "PSF-2.0",
]);

/**
 * Packages allowed outside the list, each with its licence and the owner's reason. Empty: every
 * runtime dependency is on the list.
 */
const EXCEPTIONS: ReadonlyMap<string, { readonly license: string; readonly reason: string }> =
  new Map();

type LicenseGroups = readonly (readonly [license: string, packages: readonly string[]])[];

function packageName(entry: unknown): string | undefined {
  if (typeof entry !== "object" || entry === null || !("name" in entry)) return undefined;
  return typeof entry.name === "string" ? entry.name : undefined;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `pnpm licenses list --json` groups packages by licence; anything else is `undefined`. */
function parseReport(report: unknown): LicenseGroups | undefined {
  if (!isRecord(report)) return undefined;
  const groups: (readonly [string, readonly string[]])[] = [];
  for (const [license, entries] of Object.entries(report)) {
    if (!Array.isArray(entries)) return undefined;
    const names = entries.map(packageName);
    if (names.some((name) => name === undefined)) return undefined;
    groups.push([license, names.filter((name) => name !== undefined)]);
  }
  return groups;
}

/** One problem per package whose licence is neither allowed nor a recorded exception. */
export function licenseProblems(report: unknown): string[] {
  const groups = parseReport(report);
  if (groups === undefined)
    return ["pnpm licenses list: unexpected output; check the pnpm version"];
  return groups.flatMap(([license, packages]) =>
    ALLOWED_LICENSES.has(license)
      ? []
      : packages
          .filter((name) => EXCEPTIONS.get(name)?.license !== license)
          .map(
            (name) =>
              `${name}: licence ${license} is not on the allow-list; ask the owner for an exception`,
          ),
  );
}

/** Runs pnpm's licence report on the runtime dependencies and checks it. */
export function checkLicenses(root: string): string[] {
  const outcome = spawnSync("pnpm", ["licenses", "list", "--json", "--prod"], {
    cwd: root,
    encoding: "utf8",
  });
  if (outcome.status !== 0) return [`pnpm licenses list exited with ${String(outcome.status)}`];
  return licenseProblems(JSON.parse(outcome.stdout));
}
