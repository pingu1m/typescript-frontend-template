/**
 * JSON files under {@link CORPUS_DIR} (the golden event corpus) are only ever added, never
 * modified or deleted, compared with the merge base of {@link BASE_REF}. An `expected-state.json`
 * there may gain keys but never change or lose one. Old histories in users' browsers can't be
 * rewritten, so the files that stand for them can't be either. The READMEs beside them are
 * documentation and may change.
 *
 * One exception lets a project replace the template's example domain once: the owner lists exact
 * file paths, one per line, in {@link BOOTSTRAP_ALLOWANCE}, and a listed file may be deleted (never
 * edited). A folder is never matched, so files added beside the listed ones stay protected. The
 * file sits under `.github/`, where CODEOWNERS routes every change to the owner. Without it,
 * nothing may be deleted.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

/** Stored histories every later build must still read, one folder per domain. */
const CORPUS_DIR = "contracts/events";

/** The guarded files: the histories and their expected states, at any depth of the corpus. */
const GUARDED = `${CORPUS_DIR}/**/*.json`;

/** The owner's one-time list of example corpus files a new project may delete, one per line. */
export const BOOTSTRAP_ALLOWANCE = ".github/append-only-bootstrap.txt";

/** The one file name in an append-only folder that grows: a new corpus file adds its key. */
const GROWING_FILE = "expected-state.json";

/** Points a deletion at the one way to delete: the owner's allowance for the example corpus. */
const DELETE_HINT =
  `Replacing the template's example? The owner lists the file in ${BOOTSTRAP_ALLOWANCE} ` +
  "(docs/repository-setup.md#starting-a-new-project)";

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

/** The exact paths the allowance lists; blank lines and `#` comments are skipped. */
function bootstrapAllowance(root: string): ReadonlySet<string> {
  const path = join(root, BOOTSTRAP_ALLOWANCE);
  const lines = existsSync(path) ? readFileSync(path, "utf8").split("\n") : [];
  return new Set(
    lines.map((line) => line.trim()).filter((line) => line !== "" && !line.startsWith("#")),
  );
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
    `:(glob)${GUARDED}`,
  );
  const allowed = bootstrapAllowance(root);
  return (changed ?? "")
    .split("\n")
    .filter((line) => line !== "")
    .flatMap((line) => {
      const [status = "", path = ""] = line.split("\t");
      if (status === "D" && allowed.has(path)) return [];
      if (status === "M" && basename(path) === GROWING_FILE) {
        const after = existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : "";
        return growingFileProblems(path, git("show", `${base}:${path}`) ?? "{}", after);
      }
      return status === "D"
        ? [`${path}: append-only; add a new file instead of deleting this one. ${DELETE_HINT}`]
        : [`${path}: append-only; add a new file instead of changing this one`];
    });
}
