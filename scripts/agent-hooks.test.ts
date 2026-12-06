/**
 * The agent hooks in `.claude/hooks/` do what `AGENTS.md` and docs/security.md say: the Bash guard
 * refuses ways of skipping git hooks, and the Stop hook checks the tree the agent is in (a worktree,
 * not the main checkout) and lets the agent stop after three red runs in a row. The Stop hook runs
 * against throwaway repositories whose `scripts/gate.ts` fails while a file named `red` exists.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ROOT } from "./gate.ts";

/** The message the Stop hook gives when it lets a red session stop. */
const GIVE_UP = "Gate still red after 3 tries. Write the handoff in the plan and stop.";

/** A stand-in for the gate: fails while `red` exists in the tree it runs in. */
const FAKE_GATE =
  'import { existsSync } from "node:fs";\nprocess.exitCode = existsSync("red") ? 1 : 0;\n';

/** Git with no user or system config, so a developer's own hooks or signing never run here. */
const GIT_ENV = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };

type Hook = "before-bash.sh" | "before-stop.sh";

function runHook(
  hook: Hook,
  input: object,
  env: Record<string, string> = {},
): { code: number | null; stderr: string } {
  const outcome = spawnSync("bash", [join(ROOT, ".claude", "hooks", hook)], {
    input: JSON.stringify(input),
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  return { code: outcome.status, stderr: outcome.stderr };
}

function git(cwd: string, ...args: string[]): void {
  const outcome = spawnSync("git", args, { cwd, env: GIT_ENV, encoding: "utf8" });
  if (outcome.status !== 0) throw new Error(`git ${args.join(" ")}: ${outcome.stderr}`);
}

/** Gives a checkout the installed-looking `node_modules/.bin/tsc` the Stop hook looks for. */
function fakeInstall(tree: string): void {
  mkdirSync(join(tree, "node_modules", ".bin"), { recursive: true });
  writeFileSync(join(tree, "node_modules", ".bin", "tsc"), "#!/bin/sh\n");
  chmodSync(join(tree, "node_modules", ".bin", "tsc"), 0o755);
}

let scratch = "";
let main = "";

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "agent-hooks-"));
  main = join(scratch, "main");
  mkdirSync(join(main, "scripts"), { recursive: true });
  writeFileSync(join(main, "scripts", "gate.ts"), FAKE_GATE);
  writeFileSync(join(main, ".gitignore"), "node_modules/\nred\n");
  git(main, "init", "-q", "-b", "main");
  git(main, "add", ".gitignore", "scripts/gate.ts");
  git(main, "-c", "user.name=t", "-c", "user.email=t@localhost", "commit", "-q", "-m", "fixture");
  fakeInstall(main);
  writeFileSync(join(main, "change.ts"), "export const x = 1;\n");
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

test.each([
  'git commit --no-verify -m "x"',
  'git commit -m "x" --no-verify',
  'git commit -nm "x"',
  'git commit -n -m "x"',
  'HUSKY=0 git commit -m "x"',
  'SKIP=gitleaks git commit -m "x"',
  'git -c core.hooksPath=/dev/null commit -m "x"',
  "rm .git/hooks/pre-commit",
  "git push --no-verify",
])("the Bash guard blocks a command that skips git hooks: %s", (command) => {
  const { code, stderr } = runHook("before-bash.sh", {
    tool_name: "Bash",
    tool_input: { command },
  });
  expect(code).toBe(2);
  expect(stderr).toContain("Blocked: this command skips or changes git hooks");
});

test.each(['git commit -am "x"', "pytest -n auto", "cargo nextest run", "NEXT_SKIP=1 pnpm build"])(
  "the Bash guard lets an ordinary command through: %s",
  (command) => {
    expect(runHook("before-bash.sh", { tool_name: "Bash", tool_input: { command } })).toEqual({
      code: 0,
      stderr: "",
    });
  },
);

test("the Stop hook checks the worktree in cwd, not the main checkout", () => {
  const worktree = join(scratch, "worktree");
  git(main, "worktree", "add", "-q", "-b", "agent", worktree);
  fakeInstall(worktree);
  writeFileSync(join(worktree, "change.ts"), "export const y = 2;\n");
  writeFileSync(join(worktree, "red"), "");
  const env = { CLAUDE_PROJECT_DIR: main, TMPDIR: scratch };
  expect(runHook("before-stop.sh", { session_id: "wt", cwd: worktree }, env).code).toBe(2);
  expect(runHook("before-stop.sh", { session_id: "main", cwd: main }, env).code).toBe(0);
  expect(runHook("before-stop.sh", { session_id: "none" }, env).code).toBe(0);
});

test("the Stop hook lets a session stop after three red runs in a row, and a pass resets the count", () => {
  writeFileSync(join(main, "red"), "");
  const stop = (session: string): { code: number | null; stderr: string } =>
    runHook("before-stop.sh", { session_id: session, cwd: main }, { TMPDIR: scratch });
  expect(stop("s1").code).toBe(2);
  expect(stop("s1").code).toBe(2);
  expect(stop("s2").code).toBe(2);
  rmSync(join(main, "red"));
  expect(stop("s1").code).toBe(0);
  writeFileSync(join(main, "red"), "");
  expect(stop("s1").code).toBe(2);
  expect(stop("s1").code).toBe(2);
  const third = stop("s1");
  expect(third.code).toBe(0);
  expect(third.stderr).toContain(GIVE_UP);
  expect(stop("s1").code).toBe(2);
  expect(stop("s2").code).toBe(2);
  expect(stop("s2")).toEqual({ code: 0, stderr: `${GIVE_UP}\n` });
});
