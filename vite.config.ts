import { execFileSync } from "node:child_process";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** What the build reports as its commit when neither `COMMIT_SHA` nor git can say. */
const UNKNOWN_COMMIT = "unknown";

/** The commit this build is made from: `COMMIT_SHA` if set, else the checkout's `HEAD`. */
function commitSha(): string {
  const fromEnvironment = process.env["COMMIT_SHA"];
  if (fromEnvironment !== undefined && fromEnvironment !== "") return fromEnvironment;
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return UNKNOWN_COMMIT;
  }
}

/**
 * Writes `dist/version.json` naming the commit, so a deployed build (and any error report, which
 * carries `import.meta.env.VITE_COMMIT_SHA`) can be traced to its source. Checked by the
 * `release-files` gate.
 */
function versionFile(commit: string): Plugin {
  return {
    name: "version-file",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: `${JSON.stringify({ commit })}\n`,
      });
    },
  };
}

const commit = commitSha();

export default defineConfig({
  plugins: [react(), versionFile(commit)],
  define: { "import.meta.env.VITE_COMMIT_SHA": JSON.stringify(commit) },
  test: {
    projects: [
      {
        test: {
          name: "core",
          environment: "node",
          include: [
            "src/domain/**/*.test.ts",
            "src/app/**/*.test.ts",
            "src/api/**/*.test.ts",
            "scripts/**/*.test.ts",
          ],
        },
      },
      {
        test: {
          name: "ui",
          environment: "jsdom",
          include: ["src/ui/**/*.test.{ts,tsx}"],
          setupFiles: ["src/ui/test-setup.ts"],
        },
      },
    ],
  },
});
