/**
 * Every runtime dependency (`pnpm licenses list --json --prod`) carries a licence on the allow-list
 * the three sibling templates share, or has a recorded exception. Development dependencies never
 * ship to the browser, so they are not checked here.
 */
import { spawnSync } from "node:child_process";
import * as z from "zod";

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

/** `pnpm licenses list --json`: packages grouped by licence. */
const REPORT = z.record(z.string(), z.array(z.object({ name: z.string() })));

/** One problem per package whose licence is neither allowed nor a recorded exception. */
export function licenseProblems(report: unknown): string[] {
  const parsed = REPORT.safeParse(report);
  if (!parsed.success) return ["pnpm licenses list: unexpected output; check the pnpm version"];
  return Object.entries(parsed.data).flatMap(([license, packages]) =>
    ALLOWED_LICENSES.has(license)
      ? []
      : packages
          .filter(({ name }) => EXCEPTIONS.get(name)?.license !== license)
          .map(
            ({ name }) =>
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
