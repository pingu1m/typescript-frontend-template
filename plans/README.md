# Plans

One file per piece of work that the triage table in
[docs/spec-governance.md](../docs/spec-governance.md#from-request-to-pr) says needs a plan: new
behavior, and equivalence or same-contract work that touches more than one module. A clear
one-line change needs none; a heavy or wrong plan does worse than no plan.

- **File:** `plans/<issue-number>-<slug>.md`, committed in the PR that implements it. The PR
  template's `Plan:` line names it.
- **Sections** (OpenAI's ExecPlan shape): Goal and issue link · Relation · Files and APIs touched ·
  Steps · Progress · Surprises and discoveries · Decision log · Outcome.
- **Before compaction or a handoff,** bring Progress up to date with what is done, the next step
  and the open questions, so a fresh session can continue from the file alone.
- **At the end,** check the diff against the plan and fill in Outcome.
- A Decision-log entry that matches an ADR trigger (see
  [spec-governance.md](../docs/spec-governance.md#architecture-decision-records)) becomes an ADR.
- Every backticked repository path in a plan must exist; `pnpm tidy` checks it, as it does for
  `docs/`.
