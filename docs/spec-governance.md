# Spec governance

**Status:** spec packages, contract scenarios, the close workflow's state model, the owner-approval
rule and the `spec-evidence` gate are in the template. The spec-adequacy checks below are to
**build** as the project grows.

## Why the spec is the thing humans own

Agents now write most test and proof text, but only *within a given specification*. Writing the
right spec is still weak: in one study only 35.6% of LLM-written specs that passed the verifier were
actually adequate, and 22.7% had no postcondition at all. A test suite that passes against a
weakened spec proves nothing useful. On the frontend this is sharper: the common failure is intent
mismatch, where types pass, screenshots match and the screen still does the wrong thing. So:

- **Humans approve meaning, once, and it is reused** across many PRs. Writing and reviewing a small
  spec takes about 40 minutes; spend that on durable contracts and models, never per PR.
- **Agents may draft spec changes only with the owner's approval,** and every spec change is a
  human-lane PR.
- **The expected result always comes from a human-owned artifact.** A check whose expected value
  the agent wrote in the same change (a new screenshot baseline, a regenerated snapshot, a test that
  recomputes the code's own logic) is not evidence of intent.

## What counts as intent here

| Artifact | Owns | Checked by |
|---|---|---|
| `specs/<domain>.md` | The contract table, invariants, screen and workflow rules, assumptions | `pnpm spec-evidence`; every invariant names a test that exists |
| `contracts/<domain>/*.scenario` | Executable examples, shared with the Rust core | `src/domain/contracts.test.ts` |
| Workflow models (`src/ui/close-dialog.ts`) | Which steps a consequential workflow allows and forbids | path tests replayed against the component |
| The journey (`e2e/journey.spec.ts`) | The golden path a user must be able to complete | Playwright, in CI |
| Screenshot baselines (when added) | What the screen looks like | a human approves every new baseline |

## The spec package

One file per domain in `specs/`. It holds: owner, status, version; the contract; every invariant
with the evidence that checks it; screen and workflow invariants; examples and counterexamples;
assumptions. `contracts/` holds the executable examples. `pnpm spec-evidence` fails if an invariant
names a test title or path that doesn't exist, or if the `replay-matches` invariant is missing.

Keep specs small. Write invariants only for rules that would actually hurt if broken; a handful per
domain is right, dozens is a burden.

## One contract, two implementations

`contracts/ledger/basic.scenario` is byte-for-byte the scenario the Rust template runs (only the
header comment naming the runner differs). When a project has a Rust or Python backend and a
TypeScript frontend sharing rules, keep one scenario file per rule set, run it in every language,
and treat any disagreement as a spec question, not a test to adjust.

## Two certificates

1. **The spec matches the approved intent** (a human's approval, or equivalence to a trusted
   reference).
2. **The implementation satisfies the spec.**

A PR that leaves approved specs, contracts and models unchanged needs only the second, and machines
can check it. A PR that changes them needs the first, which is a human decision.

## The spec-adequacy gate (to build)

Run on every spec or model change:

1. **No empty promises:** reject invariants with no observable outcome, and specs written while the
   code was being changed by the same agent.
2. **Witnesses and reachability:** every success and error path is reachable; every model state
   has a path to it, and every forbidden event is asserted absent.
3. **Behavioral probes:** approved valid runs are accepted; deliberately wrong outputs and forbidden
   transitions are rejected. Keep some probes hidden from the agent.
4. **Mutation:** mutate the implementation and check the tests reject it (Stryker does this now);
   mutate the spec and check the suite notices.
5. **Assumption inventory:** every assumption in the spec; any growth is a trust-boundary change.

## How the reviewer sees a spec change

Show the changed clauses next to the inputs, outputs, errors, screens and journeys that are newly
accepted or rejected, and the requirement each clause comes from. Ask the reviewer to judge
concrete scenarios, not to approve prose.

## After approval

Approved specs still need production checks: turn the most important invariants into runtime
monitors and rollout metrics (duplicate submissions, completion), because implementations drift
from models in ways tests miss.
