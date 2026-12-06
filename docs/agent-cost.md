# Agent cost

**Status:** documented only. Nothing in the template collects token or dollar cost; this page sets
starting budgets, caps and a routing default. Research: lc-07 (Dec 2026); links in
[sources.md](sources.md#lifecycle). CI cost is in [ci-budget.md](ci-budget.md).

## What is known

- **Nobody publishes a measured cost per merged PR.** Claude Code averages about $13 per developer
  per active day, under $30 for 90% of users (official). Agentic coding uses about 1,000× the tokens
  of code chat, driven by input, not output (study).
- **Failure drives cost.** A failed attempt uses over 4× the resources of a resolved one (study);
  about 23% of studied rejected agent PRs duplicated another open PR (study).
- **Measure dollars, not tokens.** Prompt-cache reads cost 0.05–0.1× the input price, so the cache
  hit rate dominates the bill. One study cut tool-output tokens 38% and raised billed cost 7%
  (study).
- **Our estimate, not a measurement:** about $1.50 per attempt on Sonnet 5.5 (about $3 on Opus 5.5)
  for a template-sized change, so **about $2–6 per merged PR** once failed and revised attempts
  count. At $100 an hour, one minute of human review costs about as much as a whole PR's tokens,
  so the first lever is still fewer PRs needing human eyes.

## Starting budgets

Per merged PR, p50 / p95. Recalibrate after the first 200 merged PRs, and on every model change.

| Metric | Start budget | Basis |
|---|---|---|
| Token cost, all attempts, USD | $4 / $15 | the estimate above |
| Attempts per merged PR | 1.3 / 3 | failure and rejection studies |
| Agent turns per attempt | 40 / 80 | a turn-cap study |
| CI runner-minutes | 6 / 15 | [ci-budget.md](ci-budget.md) |
| Builds per merged PR | 1.5 / 3 | [ci-budget.md](ci-budget.md) |
| Human minutes (lanes A–C / lane D) | 0 / 20 | [trusted-merge.md](trusted-merge.md#lanes) |
| Cache-read share of input tokens | ≥ 85% | pricing and the token-vs-cost study |

**Headline metric: cost per merged PR, including failed and abandoned attempts** (DORA's "cost per
accepted change", guideline). Show it next to change fail rate and rework, never alone. Never rank
agents or people by token volume.

## Caps for headless runs

Every unattended run (`claude -p` and the like) carries caps, in the runner script:

- `--max-budget-usd 5` (2 for lane-A codemods). Spend can pass the cap, so leave headroom
  (official).
- `--max-turns 80`; there is no limit by default (official). Tighten to the measured p75 × 1.25
  once data exists.
- After **two consecutive red gate runs** on one PR, stop, write the handoff in the plan file and
  re-plan instead of looping.

## Model routing default

Research sp-02 (Dec 2026). The tier table is a synthesis of adjacent evidence, not a measured
result: nobody has tested the same task with frontier and exact plans across implementer sizes.

| Work | Tier | Plan |
|---|---|---|
| `specs/`, `contracts/`, workflow models (`src/ui/close-dialog.ts`), the reference rules, new behavior | frontier | frontier plan |
| Same contract, more than one module | mid (Sonnet 5.5 / GPT-6.2 Sol) | mid plan |
| Equivalence refactor, codemod, single-file fix with a failing test, docs | cheap (Haiku 5.5 / GPT-6 Luna / DeepSeek V4.1 Flash) | cheap plan written by a frontier or mid model |
| A slice of new behavior that is one pure module (a wording table, a date helper) whose behavior the approved spec rows and the plan's tests fully pin | cheap | cheap plan written by a frontier or mid model, after the spec is approved |
| Read-only exploration | cheap subagent | none |

The plan shapes are in [plans/README.md](../plans/README.md#tier); the implementer subagents are
`.claude/agents/implement-cheap.md` and `.claude/agents/implement-mid.md`.

Escalate one tier after 2 consecutive red gate runs, reusing the plan file as the handoff. Keep
cheap-tier context under 100k tokens (Haiku 5.5's price rises 5× above it). Recalibrate the tier
table after the first 200 merged PRs per tier, using cost per merged PR including review minutes
and reverts.

- The plan file is the handoff: in one study the cheap handoff, not the router, produced the
  five-fold cost cut (study).

## Attribution (next step)

An optional `agent` block in the evidence file (`model`, `harness`, `attempt`, `turns`, tokens by
kind, `cost_usd`), filled from the harness's JSON output, plus the `Agent:` trailer from
[delivery-metrics.md](delivery-metrics.md#measuring-agent-work), so revert and fix-forward cost joins
back to the PR.

## Spend guardrails

In the organization's agent settings: export usage through OpenTelemetry (`claude_code.cost.usage`
and `claude_code.token.usage`, by model; official), set a spend limit per member or per bot, and
alert when daily spend passes twice its 7-day median. Any output-trimming hook or skill stays only
if it lowers billed cost per merged PR in an A/B over at least 50 PRs.
