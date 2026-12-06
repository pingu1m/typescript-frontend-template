# Trusted merge: most PRs on evidence, few on people

**Status:** the evidence file, the gates and the PR relation declaration are in the template. The
merge controller, lanes, audits and metrics below are to **build**, in shadow mode first.

## The goal and its honest limit

Aim for **evidence-qualified automation**, not "AI-approved code". Humans approve meaning; machines
check conformance; a PR without enough evidence is repaired, rejected or deferred automatically. It
is never pushed to a human just because it is unclear, and never merged just because the review
budget ran out.

No public system has shown near-total unattended merging across unrestricted code. The closest
evidence is selective: Meta's RADAR auto-approved 60% of *eligible* diffs; Lauren Tan's Grok Bot
team merged about 11,000 PRs a month at roughly 0.5% reverts; OpenAI made human review optional on
one internal codebase. How far you get depends on one number: **the share of PRs that keep existing
contracts** rather than change behavior. Measure it first.

## The core idea: proof-carrying changes

Each PR must establish: *given this trusted baseline, toolchain and approved contract, this exact
merge candidate satisfies the obligations that repository policy derives for this change, under
these listed assumptions.* The agent is an untrusted producer of code and evidence; a protected
controller decides what must be shown and checks it (the proof-carrying-code model).

Every PR declares its relation (the PR template asks):

| Relation | Obligation | Evidence |
|---|---|---|
| Equivalence (refactor) | Same observations for every valid input | Old-vs-new comparison: property-based differential over generated inputs; unchanged contract, model paths and journey |
| Same contract | New code satisfies the unchanged spec | Properties, spec table, contracts, model paths and the journey all still pass |
| Bug fix | Unchanged outside the defect; corrected inside | Failing test first, then the above |
| New behavior | The spec changes; a human approves it | Semantic-change lane |

## Lanes

The lane is **computed by the controller** from the diff and policy, never declared by the agent.

| Lane | What qualifies | Required evidence | Human | Wall time |
|---|---|---|---|---|
| A. Mechanical | Formatting, generated artifacts, dependency patch bumps with exact lockfiles, known codemods from an allow-listed source | Gates on the merge candidate; equivalence where it applies | None | 1–3 min |
| B. Contract-preserving UI | Implementation inside approved workflows and design; specs, contracts, models and baselines unchanged | All gates, properties, contracts, model paths, the journey with axe, mutation on changed files | None; unexplained diffs go back to the agent | 3–8 min |
| C. Reversible semantic | Previously approved behavior with bounded exposure, behind a flag | B plus a wider browser matrix, domain metrics, flag and rollback | None, with staged release | 8–15 min |
| D. New intent or high consequence | New workflows, permissions, money, destructive actions; spec, contract, model, baseline or policy edits; dependencies, toolchain, gate config | Evidence bundle plus the owner's decision | **Yes** | budget separately |
| Audit overlay | A small random sample from A–C, with known probability | Full human review before merge | Yes | — |

**Hard exclusions** (always lane D, whatever a risk score says): auth, payments, privacy, persisted
formats and migrations (`codec.ts`'s history version), destructive or irreversible actions, public
APIs, specs, contracts, workflow models, screenshot baselines, gate and CI config, agent config,
dependencies, toolchain.

### Lane-D paths

A change to any of these is lane D. A hook, MCP entry or editor task in them runs code in the next
session, before any review ([security.md](security.md#injection-paths-one-real-incident-each)).
CODEOWNERS requires the owner's review; `.claude/settings.json` makes an agent session ask (or, for
`.github/` and `pnpm-workspace.yaml`, refuse); the evidence file records each one's git id.

| Kind | Paths |
|---|---|
| Agent config | `AGENTS.md`, `CLAUDE.md`, `.claude/`, `.mcp.json`, `.codex/`, `.gemini/`, `.cursor/`, `.vscode/`, `.pre-commit-config.yaml` |
| Repository policy | `.github/` (workflows, `CODEOWNERS`, templates), `renovate.json`, the secret scan's exceptions (`.gitleaks.toml`, `.gitleaksignore`) |
| Toolchain and package-manager policy | `package.json`, `pnpm-workspace.yaml`, `.node-version`, `.npmrc`, `osv-scanner.toml` |
| Lockfile | A `pnpm-lock.yaml` diff that adds a package name (slopsquatting); a review rule until a check exists |

**Agents never approve their own screenshot baselines.** A pre-approved transformation may update
baselines automatically; an unexplained visual change goes back to the agent or to lane D.

## The merge controller (to build)

Holds the only merge credential; agents never do. Sequence:

1. **Normalize:** reject malformed or overlapping work; identify the source and requirement.
2. **Hard exclusions:** route to lane D before any scoring.
3. **Build the merge candidate** (GitHub merge queue, `merge_group` event) and compute the affected
   obligations (which specs, contracts, models and journeys the change reaches). Evidence from the
   PR branch alone authorizes nothing.
4. **Verify the evidence independently:** the producer (protected CI), the binding (exact tree,
   lockfile, approved model and baselines), the validity (results, assumptions unchanged),
   freshness. An agent's prose saying "verified in browser" is not evidence; a replayable trace re-run
   by the verifier is.
5. **Cumulative check:** evaluate the cumulative diff against a fixed trusted anchor, so a series of
   innocent-looking PRs can't erode an invariant.
6. **Decide:** allow, human, repair, reject or defer. Never a bare confidence number.
7. **Audit overlay:** random selection with recorded probabilities.
8. **Merge, then release separately:** behavior changes ship behind flags and canaries.
9. **Close the loop:** freeze a lane on any severe escape; keep counterexamples; recalibrate without
   silently relaxing.

Write the policy as default-deny OPA/Rego over the verified evidence facts, tested with `opa test`,
and protect it like a spec. Copy Claude Ship's split: the reviewer *finds*, the repair agent
*fixes* (and cannot approve or merge), the approval policy *decides*, the merge queue *merges*.

## Routing: rules first, score second, audit always

Research `rr-01` (Dec 2026). The pattern that works in production: hard rules send a fixed set of
changes to a human whatever else is true, a cheap score sends the riskiest few percent of the rest,
and a random sample of the "safe" lanes is audited. Vercel runs exactly this and merges 58% of PRs
with no human, with 0 of 671 skipped PRs reverted; its one incident came from a PR the classifier
flagged and a human approved (self-reported, read once). Meta runs a scaled-up version.

### Routing rules v0 (shadow mode: label only, do not enforce)

A PR goes to lane D if any rule fires. Rules are checked before any score. Anyone may raise a PR's
lane; only the code owner may lower it.

| Rule | This template |
|---|---|
| A CODEOWNERS path with required owner approval | yes |
| CI, gate or policy config | `.github/`, the [lane-D paths](#lane-d-paths) |
| Dependencies added or major-bumped (patch bumps from the bot are lane A) | `package.json` dependencies, a new package in `pnpm-lock.yaml` |
| Toolchain | `.node-version`, `vite.config.ts`, `tsconfig*.json` |
| Persistence formats | `src/app/codec.ts` |
| Trust boundary added in the diff | `eval`, `dangerouslySetInnerHTML`, CSP or headers config |
| Sensitive areas, by path | auth, payments, privacy, crypto, env and secrets handling |
| Specs, contracts, models and reference rules | `specs/`, `contracts/`, `e2e/`, `src/ui/close-dialog.ts`, `src/domain/spec-table.test.ts`, `src/domain/properties.test.ts` |
| Tests weakened | a test file deleted, net assertions removed, a new `.skip` or `.only`, a threshold lowered |
| New lint or type suppression | `eslint-disable`, `@ts-expect-error` |
| Very large diff | 100+ files changed, or 400+ lines added: split it or a human reviews it |
| Unknown author or agent; evidence bundle missing or contradictory | yes |

Test-weakening rules weigh more for agents: within a repository, agents delete tests less often than
humans do (study), so a deletion stands out.

### The score: lines added, logged not enforced

- **Start with lines added.** A logistic regression on lines added alone matched or beat deep
  models (AUC 0.72 against 0.71, study), and every model loses accuracy on a new repository. Rank per
  repository, with files touched as a tie-breaker; in shadow mode mark the top 5% of the remaining
  PRs "would go to a human".
- **A score ranks; it never decides.** Offline, Meta's diff-risk model caught 42.3% of incidents
  when gating 10% of diffs, against 27.9% for a logistic regression baseline (self-reported). Even
  the best model misses most incidents at that budget. The evidence bundle and the gates authorize
  a merge; the score only says where people look.
- **An LLM classifier is an upgrade path only:** it may raise a PR to lane D, never lower a rule
  hit; no tools, two allowed outputs, invalid output means a human.
- **Model only later:** after a few hundred revert- or incident-linked positives (our pick; no
  source gives a number), compared with the rules at the same review budget on a strictly
  time-ordered split.

### Log per PR from day one

Repository, agent and model, lane, every rule that fired, score and rank, files and lines, plan
file, tests and assertions added and removed, suppressions added, CI retries, reviewer, outcome and
time to merge. Then, linked back to the PR: **revert within 30 and 90 days, the hotfix PR that
references it, incident links, rollbacks**. Revert-anchored labels were about 92% precise in one
audit; SZZ-style blame labels add about one wrong label per right one (studies), so don't use SZZ.

**Kill switches, set in advance:** freeze a lane when its revert rate passes 3× the human-reviewed
baseline, on any severe escape, or when audits find a miss.

## Risk features (computed outside the agent)

| Feature | Inputs | Effect |
|---|---|---|
| Blast radius | Reverse dependencies, public API, data touched | Wider reach needs stronger evidence |
| Change impact | Import-graph changes, affected obligations, shared CSS or global state touched, uncovered code | Unknown impact blocks the fast lanes |
| Criticality | The hard-exclusion areas above | Lane D |
| Churn | Lines, files, overlapping PRs | Expanded checks |
| Novelty | New change type, missing features, calibration drift | Abstain to lane D or defer |

Risk scores allocate attention; they never authorize a merge (see the score rules above).

## The full evidence bundle

The template writes `ts-pr-evidence/v1-lite`. The controller's target schema adds intent, scope,
obligations and provenance:

```json
{
  "schema": "ts-pr-evidence/v1",
  "change": { "base_tree": "…", "candidate_merge_tree": "…", "trusted_anchor": "…", "cumulative_diff": "…" },
  "policy": { "digest": "…", "obligation_manifest": "…" },
  "environment": { "node": "…", "pnpm": "…", "typescript": "…", "pnpm_lock": "…", "browser": "chromium …" },
  "intent": { "specs": "…", "contracts": "…", "models": "…", "baselines": "…" },
  "obligations": [{ "id": "…", "method": "compile-time | exhaustive | contract | sampled | journey", "result": "passed", "bounds": null }],
  "supporting_evidence": { "test_report": "…", "mutation_report": "…", "axe_report": "…", "trace": "…" },
  "execution": { "workflow": "protected-verification-workflow", "run_id": "…", "provenance": "…" }
}
```

Package it as an in-toto statement, sign it with Sigstore (GitHub artifact attestations do this on
public repositories), and verify it against SLSA rules. GitHub attestations alone reach SLSA Build
L2; L3 needs the build in a reusable workflow (official). The controller re-derives the obligation
list itself and compares; a missing obligation, unknown result, unsupported configuration or
changed assumption is a denial.

## What humans review

| Type | What they look at | Not this |
|---|---|---|
| Semantic changes | The spec or model diff, with newly accepted and rejected examples and journeys side by side | The implementation diff |
| Trust-boundary changes | New assumptions, parsers and stored formats, dependencies, gate or toolchain changes | Test text |
| Visual changes | New or changed screenshot baselines, next to the screen that produced them | Pixel diffs on their own |
| Random audits | A full review of a sampled auto-mergeable PR | Hand-picked PRs |

If demand exceeds review capacity, queue the work or add reviewers. Never lower the thresholds.
The capacity rule and response times are in [team.md](team.md#review-capacity).

## Review policy at volume

Research `sk-04` and `dora-03` (Dec 2026); links are in
[sources.md](sources.md#delivery-at-volume).

| Rule | Why |
|---|---|
| Deterministic checks block: the gate, secret push protection, dependency policy | They give the same answer every time |
| At most **one** AI reviewer, posting comments only, **never a required check** | Developers accepted 36.4% of one AI reviewer's comments that got a reply, and adopted AI suggestions at 16.6% against 56.5% for human ones (study). At 1,000 PRs a day a required check that is wrong that often blocks hundreds of good PRs (our arithmetic) |
| Route humans to risky PRs by cheap metadata: paths (CODEOWNERS), PR size, file types | A model on patch size and file types predicted the highest-review-effort agent PRs with AUC 0.96, 0.84 across repositories; a model on the PR text did no better than chance (study; it predicts review cost, not defects) |
| AI security triage is not a gate | An LLM triaging Semgrep findings reached precision 0.14 (study) |
| Run Anthropic's security-review action only on trusted PRs | Its README says it is not hardened against prompt injection; never on untrusted or fork PRs (official) |

Merge rate is not a quality signal either: most agent PRs in open-source data got no explicit
review, and reviewer abandonment, not code defects, was the top reason agent PRs failed (study).
Track AI comment acceptance per week; [delivery-metrics.md](delivery-metrics.md) has the rest.

## Ops agents

Research `sk-05`. Incident root-cause agents are the most mature ops agents, yet independent
benchmarks put the best root-cause accuracy at 0.68–0.78 on replayed faults, and the best tested
model fixed 18.9% of real CI failures (study).

- **Every agent change is a PR** that re-runs the full CI, including bot fixes, upgrades and
  mitigations written as code. A CI fix counts only when the whole workflow re-runs green, never
  when the one failing step passes.
- **A root cause needs evidence:** log lines, metrics or a reproduction for each claimed cause.
  Longer investigations added false causes (study).
- **Guardrails** for any ops tool an agent can call (Google SRE, guideline): its own
  least-privilege identity, a dry-run mode, rate limits and circuit breakers, and a pause button
  that stops every in-flight agent action.

## Audits and statistics

With zero defects in *n* independent random audits, the 95% upper bound on the escape rate is
`1 − 0.05^(1/n)`: about 2% after 150 clean audits and 0.1% after 3,000. So audits detect
degradation; they can't certify tiny escape rates. Prevention (types, contracts, models) carries the
assurance. Use confidence sequences for live dashboards, keep random and targeted audits separate,
and freeze a lane on a severe escape, a verifier compromise or unexplained drift (an error-budget
policy). At 2% of lanes A–C and about 700 auto-merged PRs a day, that is about 14 audits a day and
300 a month; 300 clean audits put the upper bound near 1%. When the service's error budget is spent,
only reverts, P0 and security fixes merge ([operations.md](operations.md#error-budget-freeze-tied-to-the-lanes)).

## Metrics

Track from day one: share of PRs preserving contracts (the decisive number), unexplained
escalations (a 1% false-alarm rate alone is 30 investigations a day at 3,000 PRs), baseline
approvals, bad-approval risk (harmful auto-merged ÷ all auto-merged), miss rate,
reverts and fix-forwards, incidents, escalations per day, queue age, CI minutes per PR, spec
coverage of changes. Never reward raw PR or token volume. How to define, read and collect the
delivery numbers (DORA, revert and fix-forward rates, agent slices):
[delivery-metrics.md](delivery-metrics.md).

## After merge

Merge and deployment are separate gates; the release rule, watermark, flags and rollback are in
[release.md](release.md). Keep a deployable "last fully verified" watermark:
artifacts with pending checks don't deploy; a post-merge failure freezes descendants, bisects, and
reverts or quarantines. Ship behavior changes behind flags with guarded rollout and automatic
rollback on domain metrics (duplicate submissions, completion rate, JavaScript errors). Rollback
can't undo a purchase, a sent email or a closed account, which is why those are lane D. Turn key
invariants into production monitors (Datadog's FETCh caught rare violations that specs and tests
had missed).

## Rollout

1. **Now:** controller-only merge rights, merge queue, default-deny policy with hard exclusions,
   lane A for allow-listed sources, random audits, and the whole policy in **shadow mode** to
   measure the contract-preserving share.
2. **Next:** spec packages and workflow models for each domain, the spec-adequacy gate, signed
   evidence, calibrated risk scores; open lane B per domain. Expand autonomy only after blind
   seeded-defect tests show the gates catch the failures you care about.
3. **Later:** formalize selected reducers, cumulative-diff anchors, runtime monitors; grow lane B
   as contract coverage grows. Expand by change class, never by quota.
