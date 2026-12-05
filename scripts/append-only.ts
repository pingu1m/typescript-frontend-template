/**
 * JSON files under {@link CORPUS_DIR} (the golden event corpus) are only ever added, never
 * modified or deleted, compared with the merge base of {@link BASE_REF}. An `expected-state.json`
 * there may gain keys but never change or lose one. Old histories in users' browsers can't be
 * rewritten, so the files that stand for them can't be either. The READMEs beside them are
 * documentation and may change.
 *
 * One exception lets a project replace the template's example domain: a domain's corpus
 * (`contracts/events/<domain>/`) may be deleted when the whole folder goes and `specs/<domain>.md`
 * is deleted in the same change. Deleting a spec needs the owner's review (CODEOWNERS), so a domain
 * that stays can never lose a corpus file.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { listFiles } from "./spec-evidence.ts";

/** Stored histories every later build must still read, one folder per domain. */
const CORPUS_DIR = "contracts/events";

/** The guarded files: the histories and their expected states, at any depth of the corpus. */
const GUARDED = `${CORPUS_DIR}/**/*.json`;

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

/** The domain a corpus path belongs to: the folder right under {@link CORPUS_DIR}. */
function domainOf(path: string): string {
  return path.slice(CORPUS_DIR.length + 1).split("/")[0] ?? "";
}

/** Whether a deleted corpus file goes with its whole domain and that domain's spec. */
function isDomainRemoval(root: string, git: Git, base: string, path: string): boolean {
  const domain = domainOf(path);
  const spec = `specs/${domain}.md`;
  return (
    domain !== "" &&
    listFiles(join(root, CORPUS_DIR, domain), () => true).length === 0 &&
    !existsSync(join(root, spec)) &&
    git("cat-file", "-e", `${base}:${spec}`) !== undefined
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
  return (changed ?? "")
    .split("\n")
    .filter((line) => line !== "")
    .flatMap((line) => {
      const [status = "", path = ""] = line.split("\t");
      if (status === "D" && isDomainRemoval(root, git, base, path)) return [];
      if (status === "M" && basename(path) === GROWING_FILE) {
        const after = existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : "";
        return growingFileProblems(path, git("show", `${base}:${path}`) ?? "{}", after);
      }
      return [`${path}: append-only; add a new file instead of changing this one`];
    });
}
