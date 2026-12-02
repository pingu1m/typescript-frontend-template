## What and why

<!-- One or two sentences. Link the issue or spec. -->

## Relation to existing behavior (pick one)

- [ ] **equivalence**: refactor only; behavior must not change
- [ ] **same contract**: new implementation, unchanged spec; properties, contracts, models and journeys still pass
- [ ] **bug fix**: unchanged outside the defect; a failing test was added first
- [ ] **new behavior**: changes `specs/` and `contracts/` (or a state model) and needs the owner's review

## Evidence

- [ ] `pnpm gate` passes locally (and `pnpm e2e` if a screen changed)
- [ ] New or changed invariants have a property or spec-table check; new workflows have a state model with path tests
- [ ] No gate, property, contract, model or journey was weakened
- [ ] No new or changed screenshot baseline was approved by the agent that produced it; a human approves baselines
