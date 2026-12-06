# Delivery metrics

**Status:** a recommendation. The template collects none of these numbers yet; this page says
which ones to collect and how to read them. Research `dora-01`, `dora-02` and `dora-03` (Dec 2026);
links are in [sources.md](sources.md#delivery-at-volume).

## DORA's five metrics

| Factor | Metric | Definition |
|---|---|---|
| Throughput | Change lead time | Commit to version control until deployed in production |
| Throughput | Deployment frequency | How often a service deploys to production |
| Throughput | Failed deployment recovery time | Time to recover from a deployment that needed immediate intervention; external failures (a data-center outage) are left out |
| Instability | Change fail rate | Share of deployments that need immediate intervention, usually a rollback or hotfix |
| Instability | Deployment rework rate | "The ratio of deployments that are unplanned but happen as a result of an incident in production" |

All official (dora.dev). Rework rate was added in **2024** to test DORA's view that change fail
rate stands in for rework. The 2024 survey asked about unplanned deployments that fixed a
**user-facing bug**, while the definition says **incident**: decide which one you count.

- **No more tiers.** 2024 still used Elite, High, Medium and Low on the four original metrics.
  2025 replaced them with **seven team profiles** built on eight measures (study).
- **AI is an amplifier.** DORA 2025 (about 5,000 respondents): AI adoption now goes with more
  throughput but still more instability, and it amplifies an organization's existing strengths
  and weaknesses (study, survey correlation; DORA is run by Google Cloud, which sells AI tools).
- DORA's own advice: measure one service at a time, don't compare teams, and don't make the
  metrics targets (guideline).

## Do fast merges stick?

Track four numbers per week. Under fix-forward, a bad change shows up as an unplanned fix rather
than a rollback, so change fail rate alone hides it.

| Metric | Counts |
|---|---|
| Change fail rate | DORA's definition above |
| Deployment rework rate | DORA's definition above |
| PR revert rate | Merged PRs later reverted ÷ merged PRs |
| Fix-forward rate | Merged PRs followed by a fix PR within N days ÷ merged PRs |

- **No verified magic ratio.** Both candidate absolute baselines (a 1–5% revert rate; reviewed vs
  unreviewed bug rates) were refuted. Watch the **trend against throughput**: if change fail rate or
  rework rate climbs while merged PRs climb, faster merging is not working.
- The only population benchmark is DORA 2025's change-failure buckets: 8.5% of teams at 0–2%,
  26% at 8–16%, 39.5% above 16% (study, percentages read from a secondary source).
- Skipping review went with 2–4× the odds of inducing a later bug fix in three open-source projects
  (study, 2015, correlational; a relative effect only).

## Roll back first

- **Roll back first** when main or a deploy is broken. Google: "rollbacks are normal" and hasty
  roll-forward fixes have repeatedly made things worse (official, 2017).
- **Fix forward** when the author owns the change and the fix is small. Shopify lets the author
  pick either through one emergency deploy path, and its deploy tool stops a reverted commit from
  shipping alone (official).

Safety nets that make speed tolerable:

| Net | What it does |
|---|---|
| Canary with automated judgment | Kayenta scores a canary against the baseline and promotes, asks a human, or rolls back (official) |
| Staged rollout | Meta releases incrementally to limit blast radius (study) |
| Evidence-gated auto-revert | Google's SafeRevert reverts automatically only with enough evidence of the culprit (study); see [ci-budget.md](ci-budget.md#what-to-do-as-volume-grows) |
| Error budget | Past budget, halt all changes except P0 and security fixes until back within SLO (guideline) |

## Measuring agent work

What the studies show (dora-03): AI gives 20–100% more PRs, but bigger PRs, slower review and a
few more bugs (vendor data). Agent PRs merge 7–50 points less often than human ones (study), and
about 45% of merged Claude Code PRs needed revision commits first (study). **Don't trust
self-reports:** METR's developers felt about 20% faster while taking 19% longer (study, early 2025).

| Group | Metrics |
|---|---|
| Throughput, always paired with stability | Merged PRs, against change fail rate, recovery time, PR revert rate, fix-forward rate |
| Rework before merge | Revision commits after the first green CI |
| Review health | Time to first review, PR size p50 and p90, share merged with no substantive review, abandoned PRs |
| Codebase health | Duplication and churn |

- Judge at **organization level**, sliced **by agent and by risk lane**
  ([trusted-merge.md](trusted-merge.md#lanes)). Never rank individuals. No source prescribes this exact set; it is assembled from the evidence
  (opinion).
- Never count raw PRs, lines or tokens as success. Cost per merged PR, failed attempts included,
  sits next to these numbers, never alone ([agent-cost.md](agent-cost.md)).
- **The biggest hole:** nobody has published a post-merge revert or incident rate for agent-written
  code. Your own numbers are the only ones you will have.

## How to collect them

Three event streams are enough:

| Stream | Fields |
|---|---|
| Changes | PR number, commit SHAs, merged time, author (agent or human), lane |
| Deployments | Deploy id, service, finished time, commit SHAs and PR numbers, planned or unplanned |
| Incidents | Incident id, the deploy ids that caused it, created and resolved times |

- Keep PR numbers on each deployment: squash merges break the commit-to-deploy link.
- Google's Four Keys reference implementation is **archived** (January 2024). Apache DevLake is
  maintained but **does not compute rework rate**, so every deploy needs your own planned or
  unplanned flag (official project docs).
- Collecting them: count agent commits by Claude Code's `Co-Authored-By` trailer (match the name
  ignoring case), reverts by git's own "This reverts commit" text, and the agent and lane from PR
  labels set by the harness, never from a trailer the model writes. CI checks the PR title, which a
  squash merge makes the commit subject.
- Start with a short script over these events or DevLake's webhook ingest; don't build a dashboard
  first.
