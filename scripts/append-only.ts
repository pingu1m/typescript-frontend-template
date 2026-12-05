/**
 * Files under {@link APPEND_ONLY_DIRS} (the golden event corpus) are only ever added, never
 * modified or deleted, compared with the merge base of {@link BASE_REF}. An `expected-state.json`
 * there may gain keys but never change or lose one. Old histories in users' browsers can't be
 * rewritten, so the files that stand for them can't be either.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

/** Stored histories every later build must still read. */
const APPEND_ONLY_DIRS = ["contracts/events"];

/** The one file name in an append-only folder that grows: a new corpus file adds its key. */
const GROWING_FILE = "expected-state.json";

/** What the check compares against; CI checks out full history, so it exists there. */
const BASE_REF = "origin/main";

/** Git's trimmed output, or `undefined` when git is missing or the command fails. */
type Git = (...args: readonly string[]) => string | undefined;

function gitIn(root: string): Git {
  return (...args) => {
    const outcome = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    return outcome.status === 0 ? outcome.stdout.trim() : undefined;
  };
}

function jsonObject(text: string): Readonly<Record<string, unknown>> {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? Object.fromEntries(Object.entries(parsed))
      : {};
  } catch {
    return {};
  }
}

/** An `expected-state.json` may gain keys; every key it had keeps its exact value. */
export function growingFileProblems(path: string, before: string, after: string): string[] {
  const old = jsonObject(before);
  const current = jsonObject(after);
  return Object.keys(old)
    .filter((key) => JSON.stringify(old[key]) !== JSON.stringify(current[key]))
    .map((key) => `${path}: \`${key}\` changed or was removed; this file only gains keys`);
}

/**
 * One problem per append-only file changed or deleted since the merge base. A folder that is not
 * a git checkout has nothing to compare and passes; a checkout without the base passes outside CI
 * and fails in CI, where full history is fetched.
 */
export function appendOnlyProblems(
  root: string,
  git: Git = gitIn(root),
  isCi: boolean = process.env["CI"] !== undefined,
): string[] {
  if (!existsSync(join(root, ".git"))) return [];
  const base = git("merge-base", BASE_REF, "HEAD");
  if (base === undefined) return isCi ? [`append-only: no merge base with \`${BASE_REF}\``] : [];
  const changed = git(
    "diff",
    "--name-status",
    "--no-renames",
    "--diff-filter=MD",
    base,
    "--",
    ...APPEND_ONLY_DIRS,
  );
  return (changed ?? "")
    .split("\n")
    .filter((line) => line !== "")
    .flatMap((line) => {
      const [status = "", path = ""] = line.split("\t");
      if (status === "M" && basename(path) === GROWING_FILE) {
        const after = existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : "";
        return growingFileProblems(path, git("show", `${base}:${path}`) ?? "{}", after);
      }
      return [`${path}: append-only; add a new file instead of changing this one`];
    });
}
