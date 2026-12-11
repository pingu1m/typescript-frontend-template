# AGENTS.md

A TypeScript + React frontend built so that agent-written changes arrive with machine-checked
evidence. The example domain is a small event-sourced ledger; the shape (pure core, thin shell,
screens that render replayed state, human-owned intent) is the point. Read
[ARCHITECTURE.md](ARCHITECTURE.md) for the codemap and [docs/README.md](docs/README.md) for the
engineering manual (how changes are verified and merged, and the lifecycle map of what it covers).

If this file or `docs/` disagrees with the code or the gate, the code wins; say so and fix the doc
in the same PR.

## The gate

```bash
pnpm gate        # every gate CI runs, about 20 s; must pass before you say "done"
pnpm evidence    # the same gates, plus target/evidence/evidence.json
pnpm e2e         # the browser journey with axe-core (needs `pnpm exec playwright install chromium` once)
```

Run the full gate once per feature or milestone, not after every edit. The hooks in `.claude/`
already format, type-check and lint each edited file, and run `pnpm gate:fast` (the gate without
the network and the build) before you stop. After three red runs in a row the Stop hook lets you
stop: write the handoff in the plan.

Git hooks (prek, `.pre-commit-config.yaml`): a human installs them once per clone with `pnpm hooks`. Agents never install, skip or edit hooks, and never use `--no-verify`; CI is the gate either way.

## While iterating

```bash
pnpm test                         # all Vitest projects (core, ui), about a second
pnpm exec vitest run src/domain   # one folder
pnpm exec vitest                  # watch mode
pnpm lint
pnpm typecheck
```

## After X, run Y

| After you… | Run |
|---|---|
| change `src/domain` | `pnpm test`; then `pnpm mutants --mutate <changed files>` to see whether the tests notice breakage |
| change a ledger rule | it's a spec change: update `specs/` and `contracts/` first (owner-approved), and keep the scenario format identical to `rust-template` |
| change the store, ids or retries in `src/app` | the simulation in `src/app/simulation.test.ts` must still pass and must still catch the broken stores |
| change parsing in `src/app/codec.ts` | add a rejection case to `src/app/codec.test.ts` for each new shape; every file in `contracts/events/` must still replay (`src/app/corpus.test.ts`) |
| need a newer API contract, or your own backend's | copy the OpenAPI file from a merged commit of the backend repository named in the lock (or your backend's), write the lock's `source`, `commit`, `path` and SHA-256 (owner-approved), then `pnpm api-types`; recipe in [contracts/api/README.md](contracts/api/README.md) |
| change a screen in `src/ui` | `pnpm test` and `pnpm e2e` |
| change a test helper (`src/testing/`, or a function several tests call) | `pnpm mutants --force` before opening the PR: incremental mode reuses cached results that the changed helper may no longer earn ([docs/test-quality.md](docs/test-quality.md#mutation-testing-stryker)) |
| change a consequential workflow (close, pay, delete) | its XState model is intent: owner-approved, like a spec |
| need a new dependency | **stop and ask**: propose the package, its npm and repository links, its weekly downloads and why the platform or existing deps don't do |

## From request to PR

Every PR declares its relation (the PR template's `Relation:` line). Before coding, classify the
request; if expected behavior, area or acceptance criteria are missing or contradict `specs/`, ask
at most five targeted questions in the issue, label it `needs-clarification`, and stop
([docs/spec-governance.md](docs/spec-governance.md#from-request-to-pr)).

| Relation | Means | Spec change? | Plan in `plans/`? | Approved by |
|---|---|---|---|---|
| **equivalence** | a refactor; behavior must not change | no | if more than one module | machine evidence |
| **same contract** | new implementation, same spec; properties, contracts, models, journeys still pass | no | if more than one module | machine evidence |
| **bug fix** | unchanged outside the defect; a failing test first | no (a wrong spec makes it new behavior) | no | machine evidence |
| **new behavior** | a change to `specs/` and `contracts/` (or a state model) | yes, in a spec PR merged first | yes | the spec owner, a human |

Propose an ADR (`docs/adr/0000-template.md`, status `proposed`) when a change alters structure, a
non-functional choice, a dependency or toolchain, an interface or stored format, or adds, removes or
weakens a tool or gate. Only a human accepts it.

## Refactoring

- A refactor is **equivalence**: change structure, never behavior. Make one move at a time, then run
  `pnpm typecheck` and `pnpm test`; run `pnpm gate` at the end.
- Don't change an exported component's props, a hook's return shape, or a file's exports in the
  same step as moving its body. Do the rename or signature change alone, with the compiler's help.
- Prefer a type-aware tool (the TypeScript language service, `ts-morph`) to find-and-replace for
  renames across files. `jscodeshift` sees syntax only. Dependencies are owner-approved: ask first.
- Split a component by responsibility, not to hit a line count. Don't extract a hook that only
  moves lines; extract one that names a job. Replace piles of boolean props with a union or
  `children`. Judgment guidance, not gate-enforced: [docs/code-quality.md](docs/code-quality.md).
- Behavior you can't prove unchanged by existing tests: add a test that pins today's behavior
  first, then refactor.

## Rules the gate enforces

- Types: `tsconfig.json` is `strict` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  `noImplicitOverride`, `noFallthroughCasesInSwitch`, `erasableSyntaxOnly`. `src/domain` also
  compiles alone without DOM or Node types (`tsconfig.domain.json`).
- Lint: typescript-eslint `strictTypeChecked` (no `any`, no unsafe flows of `any`), React hooks v7
  rules, exhaustive `switch`, no `as` assertions, naming rules, size limits; every warning fails.
  An exception is `// eslint-disable-next-line rule -- reason`; a suppression that no longer
  suppresses anything fails too. `@ts-ignore` is refused; `@ts-expect-error` needs a description.
- Boundaries (dependency-cruiser): `src/domain` imports nothing outside itself; `src/app` never
  imports `src/ui`; only `src/main.tsx` and tests import `src/api` (the HTTP adapter) and
  `openapi-fetch` stays inside it; only the shell and `src/main.tsx` import `src/app/telemetry.ts`,
  the one importer of `web-vitals`; only tests import `src/testing`; `scripts/` never imports
  `src/`; no cycles.
- Purity: `src/domain` may not use `Date`, `Math.random`, `throw`, or browser and Node globals.
- Brands: `as`, `is` or `custom<` with a branded type's name appears only in the file that declares
  it (`scripts/brands.test.ts`), so its smart constructor is the only way to make one.
- Spec evidence: every invariant row in `specs/*.md` names a test title or path, and every spec has
  `replay-matches`. In a `Status: approved` spec all of it must exist; in a `Status: draft` spec,
  or a row whose Evidence cell starts with `pending:`, what is not written yet is listed as pending.
  An approved spec stays approved when it changes: new rows are `pending:`, new scenarios
  `*.scenario.pending` ([docs/spec-governance.md](docs/spec-governance.md#changing-an-approved-spec)).
  A draft has no event corpus. A cited title belongs to exactly one test and one spec
  ([docs/spec-governance.md](docs/spec-governance.md#draft-and-approved-specs)).
- Spec EARS (`scripts/spec-ears.ts`): every `R<n>` row in `specs/*.md` is one EARS sentence with
  exactly one SHALL and no weak word; a spec has at most three `[NEEDS CLARIFICATION` markers, and
  none once approved.
- Tidy: files at most 400 lines; suppressions give reasons and cover one line; to-dos name an
  issue; constants have a doc; a `Tier: cheap` plan has Allowed files, Stop conditions and a Done
  when line per step; no change-history comments; no commented-out code; no `vi.mock`,
  `vi.fn`, `vi.spyOn` or `vi.stubGlobal` in `src/domain` tests; no assertion that cannot fail
  (`expect(x).toBe(x)`, `expect(true)…`); no zero-width or bidi control character in any tracked
  file (Unicode tag characters included); git hooks, agent hooks and editor tasks run only what
  `scripts/agent-config.ts` allows; the guard config is still there; JSON files in `contracts/events/` are only added, never
  changed or deleted (`expected-state.json` may gain keys; only files the owner lists in
  `append-only-bootstrap.txt` under `.github/` may be deleted, see
  [docs/repository-setup.md](docs/repository-setup.md#starting-a-new-project)).
- API contract: the OpenAPI copy in `contracts/api/` hashes to its lock, and `src/api/schema.d.ts`
  is exactly what openapi-typescript generates from it (`scripts/api-types.ts`).
- Release files: built assets have content-hashed names, `dist/version.json` names the commit, and
  `public/_headers` caches assets as immutable (`scripts/release-files.ts`).
- Accessibility: `jsx-a11y` strict rules on `src/ui`; the journey has axe-core (any impact) and a
  keyboard-only dialog test.
- Bundle size: a gzip budget on the production build (`scripts/bundle-budget.ts`).
- Dead code: knip (unused files, exports, dependencies). Spelling: typos.
- Supply chain: pnpm only, exact versions, a three-day release-age cooldown matched by Renovate, no
  trust downgrades, install scripts blocked (`pnpm-workspace.yaml`); osv-scanner finds no known
  advisory in `pnpm-lock.yaml` beyond the dated exceptions in `osv-scanner.toml`; every runtime
  dependency's licence is on the allow-list (`scripts/licenses.ts`).
- Docs and settings: every backticked repository path in `README.md`, `ARCHITECTURE.md`,
  `AGENTS.md`, `docs/`, `plans/` and the `contracts/` READMEs exists (tidy; once the example spec is
  gone, `AGENTS.md` and `docs/` may still name the example's files; finished plans moved to
  a `done/` folder in `plans/` are not checked);
  every path in the two zone lists below is in `.claude/settings.json` for both `Edit` and `Write`
  (`scripts/agent-settings.test.ts`); every workflow action is pinned to a commit
  (`scripts/workflows.test.ts`).

## Write code like this

The why behind these rules: [docs/functional-patterns.md](docs/functional-patterns.md) and
[docs/code-quality.md](docs/code-quality.md). Adding business logic? Load the `decider-core` skill
(`.claude/skills/decider-core/`) first. An alert or a broken screen in production? Load
`incident-rca` (`.claude/skills/incident-rca/`). Turning an issue into a draft spec, reviewing a
spec PR, or writing a plan? Load `spec-interview`, `spec-review` or `write-plan`. Skills:
[docs/agent-setup.md](docs/agent-setup.md#skills).
How merged work is judged: [docs/delivery-metrics.md](docs/delivery-metrics.md).

- For a multi-step task, write the plan to a file first; at the end, check the diff against it.
- Write the plan for the tier that will implement it (`plans/README.md`). Don't over-specify for a
  frontier implementer; don't under-specify for a cheap one.
- Every domain is event-sourced: state is a replay of events (required; this template is not for CRUD).
- `src/domain` stays pure: `decide(state, command) -> Result<events>`, `evolve(state, event) -> Result<state>`.
  Time, ids and randomness come in as inputs.
- Make wrong states unrepresentable: discriminated unions for states, branded types for ids and
  money, `bigint` for amounts, `readonly` everywhere. A brand is made only by its smart
  constructor, in the file that declares it. Modeling a new domain:
  [docs/domain-modeling.md](docs/domain-modeling.md).
- Errors are values with stable codes. Never throw in the core; never `parse` untrusted data
  without `safeParse` and a rejection test.
- Screens derive state during render from the replayed history. No `useEffect` to compute or copy
  state; Effects only sync with something outside React.
- Test by role and accessible name. Assert outcomes, not that an element exists.
- Every screen that loads or can fail renders its loading, error and empty states, and a test shows each.
  No static rule checks this. Do not start a fetch inside an Effect; go through the store.
- Before you write a function, component, prop or helper, search `src/` for one that already does
  it and reuse it. Props are the smallest set the caller needs; no option "for flexibility".
- Don't refactor code the task doesn't need; keep the diff to the change asked for.
- When a check fails, fix the code; never delete the behavior that triggered it.
- The gate cannot see everything. After `pnpm gate` turns green, reread your diff for removed
  behavior, casts you could avoid, comments that narrate the change, and tests that restate the
  code instead of the spec. In one vendor study, one model deleted the feature in 44 of 125 runs
  while repairing a flagged violation (arXiv 2611.29162).
- Small units: functions at most 70 lines, files at most 400. Size limits are prompts to look, not
  targets.

## Context

- One task per session and a fresh session per PR; explore in a subagent that returns a short
  summary.
- Before compaction or a handoff, update the plan file: done, next step, open questions.
- Don't edit `AGENTS.md` or `CLAUDE.md` mid-session: it breaks the prompt cache, most of the bill.
- Keep MCP servers few; prefer CLI tools with trimmed output.
  Caps and routing: [docs/agent-cost.md](docs/agent-cost.md).

## Naming

- Components PascalCase, hooks `useX`, handler props `onX`, booleans `isX`/`hasX`/`canX` (the gate
  checks boolean variables and parameters, not properties). Non-component files are kebab-case;
  components are named after their file.
- Unions of string literals, not `enum` (`erasableSyntaxOnly` refuses `enum`). `type` for data
  shapes. No `I` or `T` prefixes (the gate checks type names).
- No `Manager`, `Helper`, `Util`, `Data`. Details and evidence: [docs/code-quality.md](docs/code-quality.md).

## Comments

- No comment by default. A comment is for the local, non-obvious reason the code can't express.
  Every other "why" has a checked home: specs, contracts, ADRs, commit messages, names, types, tests.
- Describe the **end state**, never the journey: no "added", "changed", "previously", "now uses".
- Exported functions in `src/domain` and `src/app` get a short `/** */` when the name doesn't say
  it all: errors returned, invariants, units.
- Never keep two values in sync with a comment ("same as X"); give the value one home and import it.
- `/** */` is for users of the code; `//` is for implementation notes. No `{type}` in JSDoc.
- Never leave commented-out code; git keeps the history. `pnpm tidy` checks this.

## Owner-approved zones

- `contracts/`, `specs/`, `e2e/` (the journey), `evals/` (the skill eval's tasks),
  `src/ui/close-dialog.ts` (the close workflow's model), and the reference rules
  `src/domain/spec-table.test.ts` and `src/domain/properties.test.ts`: draft changes only for
  **new behavior**, and only after the owner approves the edit (the session asks). A failing
  contract means the code changed behavior; fix the code, don't edit the contract.
- Stored formats and template sync: `src/app/codec.ts` (the stored history), `contracts/api/`,
  `contracts/events/` (append-only), `copier.yml`, `README.md.jinja`, `package.json.jinja`. Edits
  ask the owner first.
- Dependencies and tooling: `package.json`, `public/_headers`, `scripts/`, `vite.config.ts`, `playwright.config.ts`,
  `stryker.config.json`, `renovate.json`, `osv-scanner.toml`, `.node-version`, `.npmrc`, and the
  secret scan's exceptions `.gitleaks.toml` and `.gitleaksignore`. Edits ask the owner first.
- Agent config (a hook or MCP entry here runs code next session): `AGENTS.md`, `CLAUDE.md`,
  `.claude/`, `.mcp.json`, `.codex/`, `.gemini/`, `.cursor/`, `.vscode/`, and the git hook config
  `.pre-commit-config.yaml`. Edits ask the owner first.

## No-go zones (only a human changes these)

- `eslint.config.js`, `tsconfig*.json`, `.dependency-cruiser.cjs`, `pnpm-workspace.yaml`,
  `pnpm-lock.yaml` by hand, `.github/`, and screenshot baselines (`e2e/**/*-snapshots/`). An agent
  never approves its own new baseline.
- Merging PRs and changing repository settings (`gh pr merge`, `gh repo edit` are denied).
- Never weaken a gate, a property, a contract, a model or a journey to make a change pass.
- Never edit shipped code, a reference rule or an assumption just to make a proof or check pass;
  say in the PR which inputs now behave differently.

## Git

- Stage only the files you changed. Never `git add -A` or `git add .`, never force-push, never `--no-verify`.
- Never delete a file you didn't create without asking.
