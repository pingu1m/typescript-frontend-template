# CI budget

**Status:** the template's CI runs the gate, one browser journey and mutation testing on changed
files. Lifecycle wave 2 added gate steps (`api-contract`, `release-files`, the corpus check in
`tidy`), not jobs: nothing here needs Docker or a database. The budget rules, caching and deferred-check machinery below apply as volume grows. Tokens,
not CI, are the larger machine cost per PR: [agent-cost.md](agent-cost.md).

## What this template costs today

| Check | Local (Apple silicon) | CI job (ubuntu-latest) |
|---|---:|---|
| `pnpm gate`, all 18 gates | about 20 s (16–17 s warm, Dec 5, 2026; 24.5 s measured on another Mac in a test drive). `AGENTS.md`, the onboarding page and the template's own README quote this number; a generated project's README quotes none | `gate`: 1 min job; the gates themselves 35 s (Dec 5, 2026) |
| of which ESLint (type-aware) | about 5 s | 10.5 s |
| of which Vitest (288 tests, 2 projects) | about 2.5 s | 10 s |
| of which `api-contract` (hash plus type generation) and `release-files` | about 1 s | 0.8 s |
| `pnpm e2e`: build, serve, one journey with 3 axe scans | about 3 s | `e2e`: 1 min 22 s job; 57 s installing Chromium and its system packages, 8 s the journey |
| Stryker on two changed core files | about 7 s | `mutants`: PRs only; skipped when no source file changed |
| Stryker on every source file | about 40 s | `mutants-full`: after each merge to `main`, weekly and by hand; not per PR |
| After-edit hook / before-stop hook (`pnpm gate:fast`) | 2 s / about 10–20 s | — |
| Git pre-commit hook / pre-push hook (`pnpm gate:fast`) | about 1 s / about 10–20 s | — |

The easiest CI saving left is the browser install: running the `e2e` job in Playwright's container
image (`mcr.microsoft.com/playwright`, pinned to the same version as `@playwright/test`) skips the
system packages and the download. It is not done here because the image must be bumped in step with
the package, which is one more thing to keep in sync.

The owner's limits for this template: the gate runs in seconds to a minute locally, and no CI job
takes more than a few minutes. Keep it that way: a check that can't fit goes to a scheduled job,
not the PR path.

## Targets (design targets, not benchmarks)

| Stage | Budget | Scope |
|---|---:|---|
| Install, policy, types, contracts | 30–90 s wall time | frozen lockfile, protected files, schemas |
| Logic, component and property tests | 1–3 min | affected code; replay saved failing seeds |
| Model, browser, visual and accessibility | 1–4 min | impacted states and critical journeys, in parallel shards |
| Mutation and performance | +2–10 min, triggered only | changed logic or performance-sensitive routes |
| Broad verification | off the fast path | full browser matrix, full mutation, selection audits |

Aim for about **6 runner-minutes per PR** on average. At 3,000 PRs a day that is 18,000
runner-minutes, or about 300 runner-hours: 12.5 runners busy around the clock before headroom.
Runner-minutes include parallel jobs and are not wall time.

## What saves time, from safest to riskiest

| Kind | Examples | Assurance lost |
|---|---|---|
| Exact reuse | pnpm store cache keyed by the lockfile; Playwright browser cache keyed by its version; `tsc --incremental` in hooks; Stryker's incremental file | None, if cache keys are complete and the producer is trusted |
| Scoped work | Stryker only on changed files; one browser, one journey | Some: a test elsewhere may cover the change; `mutants-full` runs the full set after each merge |
| Stale incremental mutation results | Stryker's incremental file is not invalidated by dev-dependency, environment or snapshot changes, nor by test changes for static mutants | `mutants-full` runs `pnpm mutants --force` after each merge and weekly; start it by hand (`workflow_dispatch`) after toolchain changes (see [test-quality.md](test-quality.md)) |
| Probabilistic omission | Predictive test selection; fewer property runs | Some; never in place of a required check |

## Never count these as merge evidence

- A git hook run. Hooks are fast feedback only: `--no-verify` skips them, some agent tools never
  run them, and `gate:fast` lints with a cache. The required `gate` check in CI is the gate.
- Watch-mode or `--changed` test runs: they select by import graph and miss shared CSS, global
  state and configuration.
- A cached result whose key doesn't include the lockfile, the config files and the browser version.
- An agent's own browser session, however convincing; only the journey re-run in CI counts.
- Timeouts or exhausted budgets.

## Frontend build hygiene

- Install once per job with `--frozen-lockfile`; cache the pnpm store, not `node_modules`.
- Type-check separately from the bundler: Vite strips types without checking them.
- Install only Chromium's headless shell with `--only-shell`; add browsers and viewports only where
  an approved journey needs them (each one multiplies the browser stage).
- Screenshots multiply too: 20 snapshots per PR at 3,000 PRs is 60,000 a day, and 540,000 across
  three browsers and three viewports. Add them for stable, high-value screens only.

## Batching and deferred checks

- Merge-queue batches of about 5. With a 2% per-change failure rate a batch fails about 10% of the
  time and finding one culprit takes about 3 bisection steps; shrink batches when failures rise.
- Checks that run after merge can't vouch for a change retroactively. Keep a "last fully verified"
  marker: nothing deploys until its deferred checks pass; a failure freezes everything built on the
  change, bisects, and reverts or quarantines it.

## Budget at high PR volume

Research `ci-01` and `ci-02` (Dec 2026). Links are in [sources.md](sources.md#delivery-at-volume).

### The target

- Keep the **required gate at or under 10 minutes wall time**, and track **p95 as well as the
  median**. The 10 minutes is guidance, not an experiment: DORA's "upper limit of about 10 minutes"
  (official), the XP ten-minute build (guideline) and Meta's design goal for test selection (study,
  self-reported).
- Google's build-latency study found **no magic threshold**: every cut helps, and
  **predictability matters on its own**, because developers decide to switch tasks from how long
  they expect a build to take (study, read through a vendor summary).
- BMW, with selection, still averages 34 min pre-submit and 56 min post-submit (study): at scale
  the gap between guidance and practice is wide, so measure your own numbers.

### The shape every large operator uses

Fast pre-merge gate → merge queue → full post-merge run that catches what selection missed and
triggers a revert. Google, Meta, Uber, BMW, GitHub and Shopify all use it (study, mostly
self-reported). In this template:

| Stage | Here today | Trigger |
|---|---|---|
| Fast pre-merge gate | `gate` and `e2e`, the required checks ([repository-setup.md](repository-setup.md)); `mutants` on changed files | `pull_request` |
| Merge queue | the same `gate` and `e2e` on the merge candidate | `merge_group` |
| Post-merge run | `gate`, `e2e` and `mutants-full` (every mutant, no incremental file) on `main` | `push` to `main` |
| Scheduled deep check | `mutants-full` again, so toolchain drift shows up without a merge | weekly `schedule`, or `workflow_dispatch` by hand |

The suite is small enough that the gate runs everything except mutation, so nothing is selected
yet. Once a stage selects tests, the post-merge run must run the full set: selection is only safe
because of it (Google: a fixed per-commit budget caught regressions pre-merge for 40% of failing
commits; the rest relied on post-submit). The "last fully verified" marker above is what stops an
unverified change from deploying.

`ci.yml` cancels a superseded run on a PR branch, but never on `main`: every merge gets its own
post-merge run, so a failure points at one merge and bisection has a finished run on each side.

### Job timeouts and measured times

Every job has `timeout-minutes`. Measured on ubuntu-latest over the last 32 runs (Dec 2026):

| Job | Required | Timeout | p50 | p95 |
|---|---|---:|---:|---:|
| `gate` | yes | 10 min | 37 s | 49 s |
| `e2e` | yes | 10 min | 40 s | 82 s |
| `mutants` | not yet (add once PRs flow) | **15 min**, above the 10-minute budget | 14 s | 38 s |
| `mutants-full` | no; after each merge, weekly, by hand | 15 min | no run yet | no run yet |
| `evidence` | no (bundles and signs the others' results) | 5 min | no run yet | no run yet |
| `generated-project` (own workflow; template only, Copier leaves it out of projects) | no; on `main` and on PRs touching `copier.yml`, `*.jinja`, `docs/` or `scripts/` | 10 min | no run yet | no run yet |

`mutants` is the one job headed for the required path with a timeout above 10 minutes. Its runs so
far take well under a minute because most PRs change few source files; a PR that touches many
files is what would approach the timeout.

### What to do as volume grows

| Lever | What the evidence says | Policy |
|---|---|---|
| Test selection | The biggest lever once the suite is big: Meta runs under a third of dependency-selected tests at half the cost and still catches over 99.9% of faulty changes (study, self-reported; recall measured against dependency selection) | Add only together with a post-merge full run; never count a selected run as merge evidence |
| Caches | 10–30% median wall-time cuts in independent reports, not the 2–8× vendor headlines (study, self-reported). Reuse is safe only for reproducible builds (Bazel docs, official) | Keep exact, lockfile-keyed caches. Only CI on `main` writes a shared cache; PR and agent jobs read it |
| Flaky tests | Uber and Slack detect them automatically and route them to the owning team (study, self-reported) | See below |
| Merge queue | A serial queue collapses near 1,000 changes a day: 1,000 × 30-minute builds is about 21 days for the last PR (study, arithmetic). GitHub's queue tests each PR on top of the PRs ahead of it (official) | Raise build concurrency well above 1 and the group size as volume grows; shrink groups when group failures rise |
| Auto-revert | Google's SafeRevert reverts automatically only when CI has enough evidence of the culprit; flake-aware culprit finding beat plain bisection (study) | Recommendation only: rerun to rule out a flake, find the culprit, open a revert PR through the queue; never revert on one red run |
| Volume | Anthropic reports 25× more CI jobs in six months from agentic coding, and had to rebuild its test-impact service (vendor) | Budget the queue, not just the job: runner-minutes and builds per merged PR, queue wait p50 and p95 |

**Flaky-test policy** (adopt when flakes appear; no tooling is built here). The gate keeps
retries at 0.

1. Detect automatically: a test that fails and then passes an identical retry, or fails once in a
   sliding window of recent runs, is flaky.
2. Move it off the blocking path but keep running it and reporting its result.
3. File it automatically to the owning area (CODEOWNERS).
4. Bring it back automatically after N consecutive passes, or with a fix PR. No source publishes
   N; pick one and write it down.
5. Never quarantine critical tests: spec invariants, contract scenarios, workflow model paths and
   the journey.
