# Service level objectives

**Status:** the values are written down in `ops/slo.yaml`; the telemetry port reports Web Vitals,
but nothing collects them until the app is deployed with a real adapter
([operations.md](operations.md)). The values are Google's published defaults (official), not
numbers measured on this app. Research: lc-04 (Dec 2026).

## The SLO document

| Field | Starting value |
|---|---|
| Owner, reviewers, approver | The spec owner ([team.md](team.md)); approved like a spec |
| Window | 4 weeks, rolling |
| SLI types | At most five; start with two |
| Availability SLI | Share of commands that don't fail with an internal error (a corrupt history, a storage failure). Domain rejections such as `insufficient-funds` are successes |
| Latency SLI | Share of interactions faster than a threshold: Interaction to Next Paint at p75 |
| Target | 99.9% availability (a placeholder until you have data) |
| Next review | Every quarter, and after any incident that used more than 20% of the budget |
| Rationale | Why this target; start from current performance only when you have nothing better |

## Frontend runtime targets

Core Web Vitals at the 75th percentile, split mobile and desktop, measured in the field with
`web-vitals` (official):

| Metric | Target |
|---|---|
| Largest Contentful Paint | ≤ 2.5 s |
| Interaction to Next Paint | ≤ 200 ms |
| Cumulative Layout Shift | ≤ 0.1 |

Until there is field data, the lab check is the bundle budget in the gate (`scripts/bundle-budget.ts`).

## Burn-rate alerts (99.9% target)

| Severity | Burn rate | Long window | Short window | Budget used |
|---|---|---|---|---|
| Page | 14.4× | 1 hour | 5 minutes | 2% |
| Page | 6× | 6 hours | 30 minutes | 5% |
| Ticket | 1× | 3 days | 6 hours | 10% |

**Low traffic:** one failure looks like a huge burn rate. Use synthetic traffic, group services,
make single failures matter less with retries, or use a lower target or longer window (official).
A new app starts here.

## Error-budget policy

When the budget is spent, halt all changes except P0 and security fixes until the service is back
within its SLO (official). How that maps onto the merge lanes:
[operations.md](operations.md#error-budget-freeze-tied-to-the-lanes).

## The file

`ops/slo.yaml` holds these values: the Web Vitals targets, the two SLIs and the burn-rate rules,
with `approved` and `next_review` empty until the owner signs them off. Next step: when an alerting
tool exists, convert it to that tool's format (OpenSLO is a vendor-neutral one) next to the alert
rules.
