# typescript-frontend-template

A starting point for TypeScript + React frontends where most code is written by AI agents and most
changes should merge on machine-checked evidence instead of a human reading the diff. It is the
frontend sibling of [`pingu1m/rust-template`](https://github.com/pingu1m/rust-template) and
[`pingu1m/python-template`](https://github.com/pingu1m/python-template).

It is a small, working app (an event-sourced ledger account: open, deposit, withdraw, close) that
already has the whole setup:

- **A pure functional core** (`src/domain`): `decide`, `evolve` and `replay`, no DOM, storage,
  clock or randomness, discriminated unions, branded `bigint` amounts, errors as values with stable
  codes.
- **A thin shell** (`src/app`) that owns every effect: a Web Storage event store with optimistic
  concurrency, retries keyed by command id, and Zod parsing at the trust boundary.
- **Screens that render replayed state** (`src/ui`): React 19, `useSyncExternalStore`, no Effects
  except one genuine subscription, and an XState model for the irreversible close workflow.
- **Human-owned intent:** an approved spec package (`specs/ledger.md`), executable acceptance
  scenarios (`contracts/`, the same file the Rust core passes) and the close workflow's state model.
- **Evidence at several strengths:** unit and component tests, fast-check properties, an exhaustive
  spec-table check, a two-client concurrency simulation that proves it catches broken stores, model
  paths replayed against the component, one Playwright journey with axe-core, and Stryker mutation
  testing on changed files.
- **One gate:** `pnpm gate` runs prettier, tidy, spec-evidence, spec-ears, typos, `tsc` (three projects),
  ESLint (`strictTypeChecked`, react-hooks v7, jsx-a11y strict, zero warnings), dependency-cruiser,
  knip, Vitest, the production build, a gzip bundle budget, osv-scanner over the lockfile and a
  licence allow-list, in about 20 seconds. CI also scans new commits for secrets (gitleaks) and
  audits the workflows (zizmor).
- **An evidence file:** `pnpm evidence` writes `target/evidence/evidence.json`, binding gate results
  to the commit, toolchain, lockfile and policy files. In CI a final `evidence` job bundles it with
  every other job's result and signs the bundle.
- **Agent setup:** `AGENTS.md`, `CLAUDE.md` (imports it), `.claude/settings.json` (permissions and
  hooks: format, type-check and lint after every edit, lint, types and tests before stopping), and a
  `decider-core` skill.
- **Supply chain:** pnpm with exact versions, a three-day release-age cooldown, no trust
  downgrades, install scripts blocked unless reviewed, a frozen lockfile in CI, a vulnerability
  audit in the gate, and every CI action pinned to a commit.

## Which template?

Three sibling templates share one example domain, one spec, one set of contract scenarios and one
evidence idea. Pick by what you are building:

| You are building | Use | Why |
|---|---|---|
| A backend, CLI or library where some rules need a proof about the shipped code | [`rust-template`](https://github.com/pingu1m/rust-template) | Kani proves harnesses over the real code; Lean and Aeneas connect proofs to it |
| A Python service, data tool or library | [`python-template`](https://github.com/pingu1m/python-template) | A strongly checked core inside a tested shell; a Lean model tied to the core by differential testing, not proof |
| A browser frontend (TypeScript and React) | `typescript-frontend-template` (this one) | The same decider core in TypeScript, UI flows as XState machines, Playwright and axe for the browser |

**Backend plus frontend:** use two repositories, one from a backend template and one from the
frontend template. Keep one copy of the shared contract scenarios (`contracts/`) as the source of
truth and run them in both, as the three templates already do with `contracts/ledger/`; for a new
domain the backend owns the spec and the frontend copies its scenarios with a lock
([docs/spec-governance.md](docs/spec-governance.md#one-contract-two-repositories)). The backends
publish an OpenAPI file; this template copies it into `contracts/api/` with a lock, generates types
from it and ships a typed HTTP adapter (`src/api/`) tested against an in-process stand-in
([docs/persistence.md](docs/persistence.md#the-api-contract)).

## The engineering manual

[`docs/README.md`](docs/README.md) is the single source of truth for the whole approach: the
verification stack, the functional patterns, code quality, how most PRs merge on evidence, spec
governance, the GitHub settings you must configure, the CI budget, delivery metrics
([`docs/delivery-metrics.md`](docs/delivery-metrics.md)), deeper verification, agent setup and the
research behind it. People new to the project start at
[`docs/onboarding.md`](docs/onboarding.md); the lifecycle map in `docs/README.md` lists every stage
of a project's life and what the template does and doesn't cover.

## Use it for a new project

1. Generate it with Copier (not GitHub's *Use this template*, whose history can't take template
   updates); the exact command is in
   [docs/template-sync.md](docs/template-sync.md#creating-a-project). Copier asks for the project
   name and owner and writes them into `package.json`, the README and `.github/CODEOWNERS`.
2. Set the owner in `specs/`, then follow
   [Starting a new project](docs/repository-setup.md#starting-a-new-project).
3. Replace the ledger with your domain, keeping the shape: pure `decide`/`evolve`/`replay` in
   `src/domain`, effects and parsing in `src/app`, screens that render replayed state in `src/ui`,
   a spec in `specs/`, scenarios in `contracts/`, properties and a spec-table check for each
   invariant, a state model for each consequential workflow.
4. Update the codemap in `ARCHITECTURE.md` and the layer rules in `.dependency-cruiser.cjs` if you
   add folders.
5. Configure GitHub as described in [`docs/repository-setup.md`](docs/repository-setup.md): branch
   protection with the `gate` and `e2e` checks, code-owner review, the merge queue, and a separate
   identity for agents.

## Tools

```bash
# Node 24 and pnpm 10 (pnpm reads the exact version from package.json's packageManager)
corepack enable
pnpm install --frozen-lockfile
pnpm exec playwright install chromium   # once, for pnpm e2e
cargo install --locked typos-cli        # or: brew install typos-cli
pnpm hooks                              # once per clone: git hooks (humans only; agents never install them)
```

## Commands

```bash
pnpm dev             # the app at http://localhost:5173
pnpm gate            # every gate; stop at the first failure
pnpm gate:fast       # the gate without the network and the build (Stop and pre-push hooks)
pnpm evidence        # every gate; write target/evidence/evidence.json
pnpm test            # Vitest: core (node) and ui (jsdom) projects
pnpm e2e             # build, serve and run the Playwright journey with axe-core
pnpm mutants --mutate src/domain/account.ts   # Stryker on chosen files
pnpm tidy            # file size, suppressions, to-dos, comments, guard config
pnpm spec-evidence   # every spec invariant names evidence that exists
pnpm spec-ears       # every requirement row is one EARS sentence
```

## Why it is built this way

Agents can now produce far more changes than people can review. The answer is not more reviewers
but changing what needs review: humans approve **meaning** (a small set of stable specs, contracts
and workflow models), and machines check **conformance** on every change, with the result recorded
as evidence. On the frontend the main failure is **intent mismatch**: types pass, screenshots
match, and the screen still does the wrong thing. So intent lives in places an agent can't edit
alone, and every check that runs is wired and running in CI.

See [`docs/functional-patterns.md`](docs/functional-patterns.md) for the eight techniques and what
enforces each, and [`docs/adr/0001-functional-core.md`](docs/adr/0001-functional-core.md) for the
decision record.

## Not included yet

See [`docs/deeper-verification.md`](docs/deeper-verification.md): visual regression, Lighthouse CI,
Storybook and Vitest browser mode are described with the reason they are not wired yet. The HTTP
adapter (`src/api/`) is tested against an in-process stand-in, not a live backend, and the screens
still use the browser store.
