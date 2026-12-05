# Operations

**Status:** the telemetry port is built (`src/app/telemetry.ts`: Web Vitals and uncaught errors,
dropped by the default no-op reporter), and the SLO values are in `ops/slo.yaml`. The app has no
deploy target or alerts yet; the error codes and the `incident-rca` skill
(`.claude/skills/incident-rca/`) are in the template. This page is the
baseline to switch on when the app ships ([release.md](release.md)). Research: lc-04 (Dec 2026);
links in [sources.md](sources.md#lifecycle).

## Rules

- **Instrumentation lives in the shell (`src/app`), never in the core.** The core already returns
  typed errors with stable codes; it stays pure.
- **Telemetry is off unless an endpoint is set,** so the gate and tests need no collector.
- **Every code path has an owner.** Until [team.md](team.md) names roles, the owner of `specs/`
  is also the paging owner; "an agent wrote it" makes nothing unowned.

## Error codes are the telemetry key

OpenTelemetry's stable `error.type` attribute asks for predictable, low-cardinality, documented
values, set only on failure (official). The core's `DomainError` codes in `src/domain/error.ts`
(`account-closed`, `insufficient-funds`, …) are exactly that.

| Signal | What it carries |
|---|---|
| Error event | `error.type` = the core's code; command name; outcome `rejected` |
| Command counter | `ledger.commands` with `command`, `outcome` (`accepted` / `rejected`) and `error.type` |
| Log line | `code`, `command`, `stream_id`, `trace_id` when there is one |

A domain rejection is a normal outcome, not an incident; only internal errors (a corrupt history, a
storage failure) count against the availability SLO ([slo.md](slo.md)).

## Telemetry for this frontend

| Piece | Here |
|---|---|
| Web Vitals | Built: `web-vitals` 5.3.0 (`onLCP`, `onINP`, `onCLS`), inside the 128 KiB bundle budget. Version 6 is out; staying on 5 matches lc-04 until a bump PR |
| Shape | Built: `src/app/telemetry.ts` exposes one port, `Report`, wired in `src/main.tsx` to Web Vitals and the `error` and `unhandledrejection` events. Each event carries `release` (the commit); errors carry `errorType` (`uncaught` or `unhandled-rejection`) for `error.type`. The default adapter, `NO_TELEMETRY`, drops everything; an error tracker, an OTLP endpoint or the console replaces it in `src/main.tsx` |
| Boundary | Built: dependency-cruiser's `telemetry-stays-in-shell` (only `src/app` and `src/main.tsx` import the module) and `web-vitals-only-in-telemetry` |
| Not OpenTelemetry in the bundle | the browser SDK is experimental, logs and traces only, no metrics (official) |
| Domain rejections | Not reported yet: the screens show them; an adapter that wants them reports `error.type` = the core's code |
| Docs test | Not built: a test that the documented code list equals the `DomainError` union. `src/api/http-store.ts` lists every code in a `Record`, so a new code fails to compile there |

## What pages

Page only on symptoms that are urgent, actionable and visible to users now or soon; spend more
effort on symptoms than causes (Google SRE, guideline). Every alert has a runbook entry below; run a
new alert without paging for about a week first. Burn-rate thresholds are in [slo.md](slo.md).

| Alert | Runbook |
|---|---|
| Availability burn rate (fast or slow) | Check the last deploy; roll back first ([release.md](release.md#canary-and-rollback)), then investigate with `incident-rca` |
| Web Vitals p75 over target for a day | Ticket, not a page: compare the bundle budget and the last deploys |
| Corrupt stored history reported | Collect the exported history; replay it through the core as a failing test (the skill's step 3) |

## On-call context, in order

1. The alert and its runbook row.
2. The error events or trace for the failing session (`trace_id`).
3. A replay of the user's stored history through the core.
4. `evidence.json`, `bundle.json` and the PR of the last deploy.
5. `git log` and its `Agent:` trailer for who or what wrote the change.

## Error-budget freeze, tied to the lanes

When the 4-week error budget is spent, accept only reverts, P0 fixes and security fixes until the
service is back within its SLO (Google's error-budget policy, official). Every other lane in
[trusted-merge.md](trusted-merge.md#lanes) waits. Until a merge controller enforces it, this is a
manual rule the spec owner announces. A single incident that uses more than 20% of the budget gets a
postmortem with at least one P0 action ([postmortem-template.md](postmortem-template.md)).

## Ops agents

The `incident-rca` skill (named in `AGENTS.md`) investigates and proposes; a human decides. Its
guardrails, and those for any ops tool an agent can call, are in
[trusted-merge.md](trusted-merge.md#ops-agents). AI incident tools have no independent accuracy
numbers: vendor claims ("up to 95%" faster resolution) have no baseline, and the newest independent
benchmark tops out at 0.68–0.78 root-cause accuracy, with about 30% of "correct" answers missing the
evidence (study). The postmortem records whether an agent helped, so you measure it yourself.

## Replay check (documented, not built)

lc-04 recommends a `replay-check` command that folds stored events through `evolve` and re-checks
every invariant in `specs/ledger.md` with the same predicates the property tests use. Here the
predicates live inline in `src/domain/properties.test.ts`, and `scripts/` may not import `src/`
(dependency-cruiser's `scripts-outside-src`), so a script would have to copy them, which defeats
the point. Build it once the predicates are exported from `src/domain` for both the tests and the
check; run it against `contracts/ledger/basic.scenario` in the gate and on a schedule.
