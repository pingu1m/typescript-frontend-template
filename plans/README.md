# Plans

One file per piece of work that the triage table in
[docs/spec-governance.md](../docs/spec-governance.md#from-request-to-pr) says needs a plan: new
behavior, and equivalence or same-contract work that touches more than one module. A clear
one-line change needs none; a heavy or wrong plan does worse than no plan.

- **File:** `plans/<issue-number>-<slug>.md`, committed in the PR that implements it. The PR
  template's `Plan:` line names it.
- **Sections** (OpenAI's ExecPlan shape): Goal and issue link · Relation · Files and APIs touched ·
  Steps · Progress · Surprises and discoveries · Decision log · Outcome.
- **Tier:** every plan starts with a `Tier:` line (below). A `Tier: cheap` plan starts from
  [_template-cheap.md](_template-cheap.md); `pnpm tidy` fails one without Allowed files, Stop
  conditions, or a Done when line in each step that runs a type check (`scripts/plan-tier.ts`).
- **Before compaction or a handoff,** bring Progress up to date with what is done, the next step
  and the open questions, so a fresh session can continue from the file alone.
- **At the end,** check the diff against the plan and fill in Outcome.
- A Decision-log entry that matches an ADR trigger (see
  [spec-governance.md](../docs/spec-governance.md#architecture-decision-records)) becomes an ADR.
- Every backticked repository path in a plan must exist; `pnpm tidy` checks it, as it does for
  `docs/`. A merged plan is a record of what was done: when a later PR removes a path one names,
  that PR moves the plan into a `done/` folder here (create it then), which the check skips,
  instead of editing it. A plan lists the files its own work creates or deletes, one backticked
  path per bullet, in `## Creates` and `## Deletes` sections; the check skips those paths in that
  plan only. Every other path in a plan, and every other page, stays strict.

## Tier

Every plan starts with:

```text
Tier: frontier | mid | cheap
Tier reason: <one line: why this tier can do it>
```

The spec in `specs/` is the same for every tier; the tier only decides how much of the "how"
this plan fixes in advance.

- **frontier**: goal, spec ids, files or area, the gate command. No step list unless asked.
  Don't add emphasis words, "be thorough" lines, or rules the spec already states: current
  frontier models follow them too literally (official).
- **mid**: the above plus an ordered step outline and the named tests.
- **cheap**: the above plus, per step: allowed files, new or changed signatures, the test
  written first, the "Done when" command with expected output, and exact code for fragile
  logic; a Facts section (verified call shapes and paths); a Forbidden list; Stop conditions.
  Each step is at most about 150 diff lines. If the plan does not meet this, the task is not
  a cheap-tier task.

Which tier does which work: [docs/agent-cost.md](../docs/agent-cost.md#model-routing-default).
