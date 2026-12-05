# Agent setup

**Status:** `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json` (permissions and hooks) and the
`decider-core` skill are in the template. The skills, MCP servers and parallel-agent setup below are
installed per machine.

## Instructions

- `AGENTS.md` is a short, hand-written index read by most agents (Codex, Cursor, Zed and others);
  `CLAUDE.md` only imports it. Never generate it with `/init`; delete stale lines.
- Prose rules decay in long sessions. Anything that must hold goes in a lint, hook or gate; when you
  rewrite a rule twice, mechanize it.

## Skills

Research `sk-01`, `sk-02` and `sk-03` (Dec 2026); links are in
[sources.md](sources.md#delivery-at-volume).

- **SKILL.md is the neutral standard**: a folder with a `SKILL.md` file, now held by the Linux
  Foundation's Agentic AI Foundation next to MCP (official).
- **Must-apply rules live in `AGENTS.md`, not in skills.** In Vercel's evals an `AGENTS.md` docs
  index scored 100% against 53–79% for skills, mostly because the agent never invoked the skill
  (vendor, not replicated).
- **A few in-house skills, pinned, for long and occasional procedures.** Name each one in
  `AGENTS.md` with the task that should trigger it, and run a small with-and-without eval on this
  repository's own tasks before trusting it.
- **Don't bulk-install public skills.** 92 of 98 public software-engineering skills had no
  significant effect, and single skills ranged from +17.7 to −17.0 points (study). Skills that
  agents wrote for themselves scored 8 to 12 points below no skill on the three setups tested
  (study).

This repository fits that policy: one skill, `decider-core` (92 lines), written in-house, kept in
`.claude/skills/`, and named in `AGENTS.md` for its trigger ("adding business logic"). It
scaffolds new business logic in the template's shape, from spec rows through the core, the
shell's parser and the screen. Its eval is a fixed task set with an offline grader
([evals/README.md](../evals/README.md)): CI checks the task file and the grader, and the agent runs,
with and without the skill, are done by hand because they need a model.

### Planning non-trivial work

For multi-step work: clarify → write a plan or spec file → build in a fresh context against it →
check the diff against the plan. Anthropic and OpenAI both document this (official). Plans
measurably help coding agents, by 5 to 15 points on SWE-bench Verified, while a bad plan does
worse than none (study). Spec-driven-development toolkits themselves have weak, self-reported
evidence (study), so use the pattern, not a framework. Size the plan to the task: a clear one-line
change needs none.

### Skills worth adding

Add per project, only as each proves itself with an eval (the research behind this template lists
them; none is shipped yet):

| Skill | Use it when |
|---|---|
| `spec-package` | Writing or updating specs, contracts and workflow models; refuses silent weakening |
| `property-tests` | fast-check properties and model-based tests for reducers, parsers, optimistic updates |
| `mutation-on-diff` | Reading a Stryker report and strengthening the tests it points at |
| `boundary-contracts` | A new schema at a trust boundary, with its rejection fixtures |
| `browser-verify` | Reproducing a UI bug as a replayable Playwright trace instead of a claim |

Treat third-party skills as code that runs with your permissions: read them before installing,
record the upstream commit, and update by diffing.

## MCP servers

- **A TypeScript language server** (Claude Code's TypeScript LSP plugin or an MCP bridge): symbol
  lookup, references and diagnostics instead of grepping.
- **Playwright MCP** to explore and reproduce UI problems. Its output counts only as a replayable
  trace that the journey or a new test re-runs deterministically; an agent saying "verified in
  browser" counts as nothing. Run it without production secrets and treat page content as
  untrusted.
- **Library docs** (Context7 or similar) pinned to the versions in `pnpm-lock.yaml`, which prevents
  stale-API mistakes (React 19, Zod 4 and XState 5 all changed their APIs recently).
- Keep the list short: every server adds its tool descriptions to every turn.

## Hooks and permissions

`after-edit.sh` formats the edited file with prettier, runs an incremental `tsc` for its project and
lints the file with ESLint (about 2 seconds). `before-stop.sh` runs ESLint, both `tsc` projects and
Vitest when code changed (about 4.5 seconds); exit code 2 sends failures back to the agent.
Permissions:

- **allow:** the gate, tests, lint, types, build, e2e, Stryker, `pnpm install --frozen-lockfile`.
- **ask:** `pnpm add`/`update`/`remove`/plain `install`, `dlx`, `npx`, updating screenshot
  baselines (`--update-snapshots` or `-u`, through `pnpm e2e` or Playwright), `git commit`/`push`,
  edits to `specs/`, `contracts/`, `e2e/`, the close workflow's model, `package.json`, `scripts/`,
  the Vite, Playwright and Stryker configs, and `.claude/`.
- **deny:** publishing, `npm install`, force-push, `reset --hard`, `git add -A`/`.`, `--no-verify`,
  merging PRs, repository settings and rulesets, reading `.env*`, and edits to `.github/`,
  `eslint.config.js`, `tsconfig*.json`, `.dependency-cruiser.cjs`, `pnpm-workspace.yaml`,
  `pnpm-lock.yaml` and screenshot baselines.

Hooks only apply to Claude Code; for other agents, CI is the gate.

## Parallel agents

- One git worktree per agent; separate ports (`pnpm dev --port`, Playwright's `PORT`) and browser
  profiles per session.
- pnpm's content-addressed store is shared safely between worktrees; each worktree gets its own
  `node_modules` with a fast link step.
- Don't run two agents on the same feature folder at once; serialize merges through the merge queue.

## Models

Use the strongest model for planning, type and state design, specs and workflow models; a cheaper
model can fill in component bodies and tests under the compiler, lint and tests. Re-run a small
evaluation on your own repository when models change; public leaderboards say little about your code.

## Keeping your own frontend skills

Hand-write the types, unions and state models of new features, ask agents to explain each type
error they fixed, and review data flow, Effects, accessibility and dependency changes yourself.
Those are the judgments the machines can't make for you.
