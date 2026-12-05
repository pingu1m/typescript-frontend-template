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

Project skill (in this repository): `decider-core` scaffolds new business logic in the template's
shape, from spec rows through the core, the shell's parser and the screen.

Worth adding per project as they prove themselves (the research behind this template lists them;
none is shipped yet):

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
