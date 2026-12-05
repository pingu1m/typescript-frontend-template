# The verification stack

Every guardrail in this template, strongest first. The rule behind it: when an agent repeats a
mistake, turn it into a check lower in this list rather than another sentence in `AGENTS.md`.

```
              ▲  weakest: the agent can ignore it
   7  Guidance          AGENTS.md · docs/ · decider-core skill · ADRs · example code
   6  Human ownership   specs/ + contracts/ + workflow models (owner approves) · CODEOWNERS · PR relation · baselines
   5  Agent harness     permissions (deny / ask) · hooks after every edit and before stopping
   4  Behavior evidence unit · component · properties · spec table · contracts · model paths · simulation · journey + axe · mutation · spec-evidence
   3  Runtime boundary  Zod parsing of stored data and input, with rejection tests
   2  Lints + structure ESLint strictTypeChecked + react-hooks + jsx-a11y · dependency-cruiser · tidy (incl. hidden characters) · knip · typos · prettier · bundle budget · osv-scanner · licences · gitleaks · zizmor
   1  Types + compiler  strict tsconfig · core compiled without DOM/Node · unions · brands · never checks
              ▼  strongest: impossible to get past
```

The Rust template has proofs (Kani, Lean) at layer 3. TypeScript has no production-ready prover
for application code, so the frontend's layer 3 is the runtime boundary instead, and the
exhaustive spec-table check stands in for the proof of "the code does what the table says" over a
chosen set of boundary values.

## What each layer stops

| Layer | Stops | Can it be bypassed? |
|---|---|---|
| 1. Types and compiler | DOM, storage, network or Node in the core; impossible states (unions); mixed-up ids and money, raw arithmetic on amounts (brands); unhandled variants (`never`); unchecked index reads; `undefined` passed as an optional | Only with `as` or `@ts-ignore`, which layer 2 refuses |
| 2. Lints and structure | `any` and its unsafe flows; `as` assertions; unexplained or stale suppressions; non-exhaustive switches; floating promises; useEffect misuse, setState in render, impure render; bad names; functions over 70 lines; the core reaching outside itself, the shell importing the UI, cycles; `Date`, `Math.random`, `throw` in the core; files over 400 lines; to-dos without an issue; undocumented constants; change-history and commented-out code; guard config removed; dead files, exports and dependencies; typos; static JSX accessibility mistakes (jsx-a11y strict); mocks in core tests and assertions that cannot fail; a production bundle over its gzip budget; a doc naming a path that doesn't exist; a known advisory against a runtime dependency | Only by editing the gate config, which is denied to agents and owner-reviewed |
| 3. Runtime boundary | Malformed stored history (wrong kind, extra field, number instead of decimal string, out-of-range amount) replayed or overwritten; malformed input reaching the core | Only by skipping the parser, which the codemap and review catch |
| 4. Behavior evidence | Broken rules (unit tests); broken laws (properties); outcomes that differ from the spec table at the boundaries; changed behavior or error codes (contracts); screens that don't follow the workflow model, or offer a forbidden action; lost or duplicated commands under concurrency (simulation); a broken journey or accessibility violations of any impact (Playwright + axe); tests too weak to notice a mutated line (Stryker); spec invariants nothing checks (spec-evidence) | Only by weakening tests or specs |
| 5. Agent harness | Destructive git, publishing, reading `.env`, merging PRs, changing repo settings, editing gate config or baselines; asks before dependencies, specs, contracts, models, the journey, scripts or agent config change; type-check and lint after every edit; lint, types and tests before "done" | Only inside Claude Code; other agents rely on CI |
| 6. Human ownership | Behavior changes without the owner: specs, contracts, workflow models and screenshot baselines need the owner's approval in the session and CODEOWNERS review on the PR | **Yes, until branch protection is on** (see [repository-setup.md](repository-setup.md)) |
| 7. Guidance | Steers agents to the right shape first | Yes: advisory |

## When each check runs

| Moment | What runs | Typical time (this template) |
|---|---|---|
| Every edit (Claude Code hook) | prettier on the file, incremental `tsc`, ESLint on the file | about 2 s |
| Agent tries to stop (hook) | ESLint, `tsc` (two projects), Vitest | about 4.5 s |
| End of a feature (developer or agent) | `pnpm gate`: all gates | about 10 s |
| Push or PR (CI) | `gate` (all gates + evidence file), `e2e` (build + Playwright + axe), `mutants` (PRs, changed files) | see [ci-budget.md](ci-budget.md) |
| After each merge, weekly, by hand (CI) | `mutants-full`: Stryker on every source file with `--force` | about 40 s locally |
| Merge | CODEOWNERS review on protected paths; required checks; merge queue | human |
| After merge (build it, see [trusted-merge.md](trusted-merge.md)) | random audits, runtime monitors, rollout metrics | async |

## Evidence strengths

Never collapse these into one "verified" badge. The merge policy decides which strength each kind
of change needs.

| Strength | Examples here | What it establishes |
|---|---|---|
| Compile-time guarantee | Unions, brands, `never` checks, the core's tsconfig | No program that violates the rule compiles (inside the type system's escape hatches, which lint closes) |
| Exhaustive over chosen values | Spec-table check, state-model paths | Agreement on every combination enumerated; nothing about values outside the set |
| Executable contract | Contract scenarios, the browser journey | Agreement on the approved examples |
| Sampled evidence | fast-check properties, the simulation seeds | No counterexample found in the samples tried |
| Test-quality evidence | Stryker mutation score | The tests notice deliberate breakage |
| Regression sensor | axe-core scan (and screenshots, when added) | No new detectable violation or difference; not conformance, not intent |
| Advisory | AI review comments, an agent saying "verified in browser" | A second opinion; never a certificate |

Report every proof result as "proved X about Y, trusting Z", and every other check as "checked X
against Y, trusting Z". What each check here trusts is in the
[trusted-base table](deeper-verification.md#what-is-checked-against-what).

## The evidence file

`pnpm evidence` writes `target/evidence/evidence.json` (`ts-pr-evidence/v1-lite`): commit, tree,
dirty flag, Node, pnpm and TypeScript versions, the `pnpm-lock.yaml` id, the git ids of
`contracts/`, `specs/`, `e2e/`, the reference rules (`src/domain/spec-table.test.ts`,
`src/domain/properties.test.ts`), `scripts/`, `eslint.config.js`, `.dependency-cruiser.cjs`, the
four `tsconfig` files, the Vite, Playwright and Stryker configs, every
[lane-D path](trusted-merge.md#lane-d-paths) (agent config, `.github/`, `renovate.json`,
`osv-scanner.toml`, `.gitleaks.toml`, `.gitleaksignore`, `.node-version`, `pnpm-workspace.yaml`,
`package.json`; a missing one records an
empty id), and the result and time of every
gate in `pnpm gate`. The browser journey and mutation testing are separate CI jobs, so a last
`evidence` job (`node scripts/gate.ts bundle`) writes `target/evidence/bundle.json`
(`ts-pr-evidence-bundle/v1-lite`): this file, the result of every CI job (`gate`, `e2e`,
`mutants`) from the workflow's `needs` context, and one `result` that passes only when `gate` and
`e2e` succeeded, no job failed or was cancelled, and the gate's evidence names the same commit. CI
uploads both and, on public repositories, signs the bundle with a GitHub artifact attestation. A
merge controller checks the bundle rather than trusting a green badge; see [trusted-merge.md](trusted-merge.md) for the full
schema it grows into.

## Known gaps

| Gap | Where it is handled |
|---|---|
| Branch protection is not on by default | [repository-setup.md](repository-setup.md) |
| No merge controller or lanes yet | [trusted-merge.md](trusted-merge.md) |
| Hooks are Claude Code only | CI is the gate for every agent |
| No proofs; properties sample and tables enumerate | [deeper-verification.md](deeper-verification.md) |
| Web Storage can't make the version check atomic across tabs | `specs/ledger.md` assumptions; a server store must |
| Whether types, specs and models are well designed | Human review of spec changes ([spec-governance.md](spec-governance.md)) |
