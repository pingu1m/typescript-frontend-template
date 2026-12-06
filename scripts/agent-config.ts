/**
 * Config that runs code on someone's machine stays on an allow-list. Malware planted exactly these
 * files in 2026 (a `SessionStart` hook in `.claude/settings.json`, a `folderOpen` task in
 * `.vscode/tasks.json`; docs/security.md), and a git hook runs on every commit.
 *
 * - every `entry` in `.pre-commit-config.yaml` is the gate, gitleaks, typos, or a tool the gate
 *   already runs, so a hook never checks something CI doesn't; builtin hooks have no entry;
 * - every `rev:` there is a full commit id, since a tag can be moved;
 * - `.claude/settings.json` (and `settings.local.json`) register only the hook events the template
 *   uses, and every hook is one script under `"$CLAUDE_PROJECT_DIR"/.claude/hooks/`;
 * - no task in `.vscode/tasks.json` runs when the folder opens.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** The git hook config prek reads. */
const HOOK_CONFIG = ".pre-commit-config.yaml";

/**
 * The commands a git hook may start with: the gate, the secret scan, the spelling check, the
 * formatter in check mode, and the check-only lockfile install.
 */
const ALLOWED_ENTRIES = [
  "node scripts/gate.ts ",
  "gitleaks git --pre-commit ",
  "typos ",
  "node_modules/.bin/prettier --check ",
  "pnpm install --frozen-lockfile --lockfile-only --ignore-scripts ",
];

/** Shell syntax that would chain a second command onto an allowed one. */
const SHELL_SYNTAX = /[;&|`$<>()]/;

/** A full git commit id. */
const COMMIT_ID = /^[0-9a-f]{40}$/;

/** The agent hook events the template registers; any other is refused. */
const HOOK_EVENTS = ["PreToolUse", "PostToolUse", "Stop"];

/** One hook script in `.claude/hooks/`, with no arguments and no way out of the folder. */
const HOOK_COMMAND = /^"\$CLAUDE_PROJECT_DIR"\/\.claude\/hooks\/[\w-]+\.sh$/;

/** The agent settings files that can register hooks. */
const SETTINGS_FILES = [".claude/settings.json", ".claude/settings.local.json"];

/** An editor task that runs by itself when the folder opens. */
const FOLDER_OPEN = /"runOn"\s*:\s*"folderOpen"/;

/**
 * The fields of a parsed JSON object. Read by hand, not with zod: `scripts/gate.ts bundle` loads
 * this file in a CI job that installs no packages.
 */
function fields(value: unknown): ReadonlyMap<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? new Map<string, unknown>(Object.entries(value))
    : new Map<string, unknown>();
}

/** The items of a parsed JSON array; anything else has none. */
function items(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value.map((item: unknown) => item) : [];
}

/** Strips one pair of matching quotes around a YAML scalar. */
function unquote(value: string): string {
  return /^(["']).*\1$/.test(value) ? value.slice(1, -1) : value;
}

/** Problems with the entries and revisions in the git hook config. */
export function hookConfigProblems(text: string): string[] {
  return text.split("\n").flatMap((line, index) => {
    const at = `${HOOK_CONFIG}:${String(index + 1)}`;
    const entry = /^\s*(?:- )?entry:\s*(.+?)\s*$/.exec(line)?.[1];
    if (entry !== undefined) {
      const command = unquote(entry);
      return !SHELL_SYNTAX.test(command) &&
        ALLOWED_ENTRIES.some((allowed) => `${command} `.startsWith(allowed))
        ? []
        : [
            `${at}: hook entry \`${command}\` is not the gate, a builtin, gitleaks, typos or a tool the gate runs`,
          ];
    }
    const rev = /^\s*(?:- )?rev:\s*(.+?)\s*$/.exec(line)?.[1];
    if (rev !== undefined && !COMMIT_ID.test(unquote(rev))) {
      return [`${at}: rev \`${unquote(rev)}\` must be a 40-character commit id`];
    }
    return [];
  });
}

/** Problems with the hooks one agent settings file registers. */
export function settingsHookProblems(file: string, text: string): string[] {
  const hooks = fields(fields(JSON.parse(text)).get("hooks"));
  return [...hooks].flatMap(([event, groups]) => {
    if (!HOOK_EVENTS.includes(event)) {
      return [
        `${file}: hook event \`${event}\` is not one the template uses (${HOOK_EVENTS.join(", ")})`,
      ];
    }
    return items(groups).flatMap((group) =>
      items(fields(group).get("hooks")).flatMap((hook) => {
        const type = fields(hook).get("type");
        const command = fields(hook).get("command");
        if (type !== "command") {
          return [
            `${file}: hook type \`${String(type)}\` is not allowed; use a command under .claude/hooks/`,
          ];
        }
        return typeof command === "string" && HOOK_COMMAND.test(command)
          ? []
          : [
              `${file}: hook command \`${String(command)}\` must be one script under "$CLAUDE_PROJECT_DIR"/.claude/hooks/`,
            ];
      }),
    );
  });
}

/** Problems with the editor's task file. */
export function editorTasksProblems(text: string): string[] {
  return FOLDER_OPEN.test(text)
    ? [
        ".vscode/tasks.json: a task runs on folder open (`runOn: folderOpen`); run it by hand instead",
      ]
    : [];
}

/** Every allow-list problem in the repository's hook, agent and editor config. */
export function checkAgentConfig(root: string): string[] {
  const read = (file: string): string | undefined =>
    existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : undefined;
  const hooks = read(HOOK_CONFIG);
  const tasks = read(".vscode/tasks.json");
  return [
    ...(hooks === undefined
      ? [`${HOOK_CONFIG}: missing; the git hooks are defined there`]
      : hookConfigProblems(hooks)),
    ...SETTINGS_FILES.flatMap((file) => {
      const text = read(file);
      return text === undefined ? [] : settingsHookProblems(file, text);
    }),
    ...(tasks === undefined ? [] : editorTasksProblems(tasks)),
  ];
}
