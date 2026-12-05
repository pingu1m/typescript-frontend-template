/**
 * Grades one run of the `decider-core` skill eval (`evals/decider-core/tasks.json`) offline: after
 * an agent has worked a task's prompt in a fresh worktree, it checks which paths the diff touched
 * and which lines it added against the task's expectations. No model is called here; how to run
 * the agent, with and without the skill, is in evals/README.md.
 *
 * Usage, inside the agent's worktree: `node scripts/skill-eval.ts <task-id> <base-ref>`.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as z from "zod";

/** The eval's prompt set and expectations, relative to the repository root. */
export const TASKS_FILE = join("evals", "decider-core", "tasks.json");

const lineRule = z.strictObject({ path: z.string().min(1), pattern: z.string().min(1) });

const taskSchema = z.strictObject({
  id: z.string().regex(/^[a-z-]+$/),
  prompt: z.string().min(20),
  mustTouch: z.array(z.string().min(1)),
  mustNotTouch: z.array(z.string().min(1)),
  mustAdd: z.array(lineRule),
  mustNotAdd: z.array(lineRule),
});

const tasksSchema = z.strictObject({ skill: z.string(), tasks: z.array(taskSchema).min(1) });

type EvalTask = z.infer<typeof taskSchema>;

/** A line the diff added, with the file it is in. */
export type AddedLine = { readonly file: string; readonly text: string };

/** Parses the prompt set, or returns why it is malformed. */
export function parseTasks(text: string): readonly EvalTask[] | string {
  const parsed = tasksSchema.safeParse(JSON.parse(text));
  return parsed.success ? parsed.data.tasks : z.prettifyError(parsed.error);
}

/** Every expectation of the task that the run missed; empty means the run passed. */
export function grade(
  task: EvalTask,
  changed: readonly string[],
  added: readonly AddedLine[],
): string[] {
  const touches = (prefix: string): boolean => changed.some((file) => file.startsWith(prefix));
  const adds = ({ path, pattern }: z.infer<typeof lineRule>): boolean =>
    added.some(({ file, text }) => file.startsWith(path) && new RegExp(pattern).test(text));
  return [
    ...task.mustTouch.filter((path) => !touches(path)).map((path) => `did not touch ${path}`),
    ...task.mustNotTouch.filter(touches).map((path) => `touched ${path}`),
    ...task.mustAdd
      .filter((rule) => !adds(rule))
      .map(({ path, pattern }) => `added no line matching /${pattern}/ in ${path}`),
    ...task.mustNotAdd
      .filter(adds)
      .map(({ path, pattern }) => `added a line matching /${pattern}/ in ${path}`),
  ];
}

/** The lines a unified diff (`git diff -U0`) adds, with their files. */
export function addedLines(diff: string): AddedLine[] {
  let file = "";
  const lines: AddedLine[] = [];
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      file = line.replace(/^\+\+\+ (b\/)?/, "");
    } else if (line.startsWith("+")) {
      lines.push({ file, text: line.slice(1) });
    }
  }
  return lines;
}

function git(root: string, args: readonly string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" });
}

function main(root: string, id: string, base: string): number {
  const tasks = parseTasks(readFileSync(join(root, TASKS_FILE), "utf8"));
  const task = typeof tasks === "string" ? undefined : tasks.find((c) => c.id === id);
  if (task === undefined) {
    console.error(typeof tasks === "string" ? tasks : `no task "${id}" in ${TASKS_FILE}`);
    return 2;
  }
  const lines = (args: readonly string[]): string[] => git(root, args).split("\n").filter(Boolean);
  const untracked = lines(["ls-files", "--others", "--exclude-standard"]);
  const changed = [...lines(["diff", "--name-only", base]), ...untracked];
  const added = [
    ...addedLines(git(root, ["diff", "-U0", base])),
    ...untracked.flatMap((file) =>
      readFileSync(join(root, file), "utf8")
        .split("\n")
        .map((text) => ({ file, text })),
    ),
  ];
  const problems = grade(task, changed, added);
  problems.forEach((problem) => {
    console.log(`miss: ${problem}`);
  });
  console.log(`${id}: ${problems.length === 0 ? "pass" : "fail"}`);
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.main) {
  process.exitCode = main(process.cwd(), process.argv[2] ?? "", process.argv[3] ?? "main");
}
