# ADR 0001: An event-sourced functional core, a thin shell, screens that render replayed state, and human-owned intent

- **Status:** accepted
- **Date:** 2026-12-02

## Context

Most changes to this codebase are written by AI agents, at a volume where a human cannot read every
diff. Review has to move from reading code to checking evidence, and the codebase has to make that
evidence cheap to produce. On the frontend the main failure is intent mismatch: the code
type-checks and renders, and still does the wrong thing.

## Decision

1. **Decider core.** Business decisions live in `src/domain` as pure, total functions:
   `decide(state, command) -> Result<events, error>`, `evolve(state, event) -> Result<state>` and
   `replay`. The core has no access to the DOM, storage, network, clock or randomness, enforced by
   its own tsconfig, dependency-cruiser and lint.
2. **Event sourcing is required.** The event history is the source of truth; every spec has a
   `replay-matches` invariant.
3. **Thin shell.** `src/app` owns every effect behind small interfaces and is the only place
   untyped data becomes domain values (Zod).
4. **Screens render replayed state.** `src/ui` subscribes to the store with
   `useSyncExternalStore` and replays during render; it never keeps a second copy of the state.
   Effects are only for syncing with external systems.
5. **Types make wrong states unrepresentable:** discriminated unions for states and outcomes,
   branded `bigint` amounts, exhaustive switches, no `any`, no `as`.
6. **Human-owned intent.** `specs/` holds approved specifications, `contracts/` holds executable
   scenarios shared with the Rust template, and consequential workflows have XState models. Agents
   read them and change them only with the owner's approval.
7. **Evidence per change:** unit, component, property, spec-table, contract, model-path and
   simulation tests on every PR; one browser journey with axe-core; Stryker on changed files; an
   evidence file bound to the commit.

## Consequences

- Agents can change implementations freely inside the approved contracts; changing behavior means a
  spec or model change a human approves.
- The core is small and dependency-free, so the same rules can be cross-checked against the Rust
  core (and, through it, a Lean model) with the shared scenario file.
- Some code is more verbose than a typical React app (Result values instead of exceptions, a store
  interface instead of a hook that fetches). That is the price of checkability.
- TypeScript can't prove the core; boundaries are enumerated in tables, and anything that needs a
  proof belongs in a Rust core or a Lean model.
