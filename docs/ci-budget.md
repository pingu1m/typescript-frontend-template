# CI budget

**Status:** the template's CI runs the gate, one browser journey and mutation testing on changed
files. The budget rules, caching and deferred-check machinery below apply as volume grows.

## What this template costs today

| Check | Local (Apple silicon) | CI job (ubuntu-latest) |
|---|---:|---|
| `pnpm gate`, all 11 gates | about 5 s | `gate`: CI_GATE |
| of which ESLint (type-aware) | about 2 s | |
| of which Vitest (87 tests, 2 projects) | about 1 s | |
| `pnpm e2e`: build, serve, one journey with 3 axe scans | about 3 s | `e2e`: CI_E2E (most of it installing Chromium) |
| Stryker on two changed core files | about 7 s | `mutants`: CI_MUTANTS |
| Stryker on every source file | about 20 s | not run per PR |
| After-edit hook / before-stop hook | 0.5 s / 4.5 s | — |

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
| Scoped work | Stryker only on changed files; one browser, one journey | Some: a test elsewhere may cover the change; run the full mutation set on a schedule |
| Probabilistic omission | Predictive test selection; fewer property runs | Some; never in place of a required check |

## Never count these as merge evidence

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
