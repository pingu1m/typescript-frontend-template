# Skill evals

A skill earns its place only if agents do measurably better with it than without it
([docs/agent-setup.md](../docs/agent-setup.md#skills)). This folder holds a fixed task set per
in-house skill and an offline grader. CI checks that the task file is well formed and that the
grader catches each kind of shortfall (`scripts/skill-eval.test.ts`, part of `pnpm test`). CI never
runs an agent: a real run needs a model call, so you run it by hand.

## `decider-core`

`decider-core/tasks.json` has three tasks: two **new behavior** tasks (`fee-command`, `new-domain`)
that must touch the spec, the contract scenarios, the core and its properties, and one screen-only
task (`screen-only`) that must leave `specs/`, `contracts/`, `src/domain/` and `src/app/` alone, so
the skill is also checked for firing when it shouldn't. In a project whose backend owns the
domain's rules, the frontend never writes a rule first
([spec-governance.md](../docs/spec-governance.md#rule-changes-the-backend-owns)), so phrase
`fee-command` as following a backend rule change already merged there: the prompt names the
backend commit, and the agent copies the changed scenarios with their locks into
`contracts/<domain>/` (which still satisfies `mustTouch`) instead of writing them. For each task, the grader checks the diff
against the base commit:

- every path prefix in `mustTouch` changed;
- no path prefix in `mustNotTouch` changed (the no-go configs, or the core for a screen-only task);
- for each `mustAdd` rule, some added line under its path matches its pattern (a codec rejection
  test, a `replay-matches` row);
- for each `mustNotAdd` rule, no added line under its path matches (a `throw`, a clock or random
  call, an `as` assertion, `parse` instead of `safeParse`, a `useEffect`).

The grader reads text, not meaning: also run `pnpm gate` in the worktree, and count a run as passed
only when both pass.

## Running it by hand

For each task, run it twice from a clean worktree of the same commit: once with the skill
available and once with `.claude/skills/decider-core/` removed from the worktree. Use the same
model and settings for both.

```bash
git worktree add ../eval-run main
cd ../eval-run && pnpm install --frozen-lockfile
# Give the agent the task's "prompt" field. Approve the spec and contract edits it asks for.
# When it stops, grade what it left (committed or not) against the base:
pnpm gate
node scripts/skill-eval.ts fee-command main
```

Record the pass or fail of each run, and the misses the grader prints, in the PR that changes the
skill. Three tasks run once each is a smoke test, not a measurement: repeat each run at least three
times before claiming the skill helps, and grade with this script rather than with the agent that
did the work (an agent that grades its own run can quietly patch it).
