---
name: decider-core
description: Add a new domain, aggregate or command to the pure TypeScript core in the decider shape (status union, branded values, command and event unions, decide/evolve/replay returning Result, stable error codes) together with its spec rows, fast-check properties, contract scenario, Zod boundary and the React screen that reads replayed state. Use when adding business logic to src/domain, a store or command handler to src/app, a screen to src/ui, or starting a new domain from this template.
---

# decider-core

The core is checked by machines, not by reading. Keep every change in this shape so the checks keep
working. The why is in `docs/functional-patterns.md`; the worked example is the ledger in
`src/domain`, `src/app` and `src/ui`.

## 0. Model before code

For a new domain or workflow, follow `docs/domain-modeling.md`: write the domain as text (AND =
object type, OR = discriminated union), cut it into slices (command, view, automation,
translation), and check every field has an origin and a destination. A view slice is a projection
the screen renders from replayed state. Make illegal states unrepresentable, but keep *unwanted*
states that the outside world can produce representable and resolve them in rules. Brands are made
only by their smart constructor. No effect library, Reader-style threading or typestate for
aggregate state.

## 1. Spec first (a human approves this part)

New behavior starts as a spec change, not code.

1. Add or change rows in `specs/<domain>.md`: the contract table, one invariant row per law with an
   `Evidence` column naming the test titles (or paths) that will check it, in backticks. Screens
   and workflows get rows too (what the user must be able to do, what must never happen).
   Give each test a title of its own (a title another spec cites fails). Keep `Status: draft`
   while the tests don't exist: `pnpm spec-evidence` lists them as pending; the implementation PR
   sets `Status: approved`, after which a missing test fails.
2. Add or change scenarios in `contracts/<domain>/*.scenario`.
3. These edits need the owner's approval (the session asks; CODEOWNERS enforces it on the PR). Mark
   the PR **new behavior**.

Every domain here is **event-sourced** (required; this template is not for CRUD). The spec must
include a `replay-matches` invariant or `pnpm spec-evidence` fails.

## 2. Types (`src/domain`)

- **Status:** one discriminated union on `kind`; data lives only in the variants where it is valid
  (`{ kind: "open"; balance }`, never `isClosed: boolean` next to a balance).
- **Values:** a branded type for every id and quantity, built only by a smart constructor that
  returns `T | undefined` (see `money.ts`, `command.ts`). Use a type guard (`x is Amount`), not
  `as`; type assertions are banned.
- **Numbers:** money and counters that can exceed 2^53 − 1 are `bigint`. Never `number`.
- **Commands and events:** discriminated unions on `kind`. Every event carries the id of the command
  that caused it.
- **Errors:** a union on a stable `code` string. Add codes; never rename or reuse one.
- Everything `readonly`. No classes, enums or namespaces (`erasableSyntaxOnly`).

## 3. Functions (`src/domain`)

- `decide(state, command): Result<readonly Event[], Error>`: total; an already-applied command id
  returns `ok([])`.
- `evolve(state, event): Result<State, ReplayError>`: an impossible event is an error, never
  ignored.
- `replay(events)`: a loop over `evolve` that stops at the first error.
- Every `switch` over a union lists every case and ends with
  `default: { const unhandled: never = x; return unhandled; }`.
- Time, randomness, ids and permissions come in as arguments. The core can't read them: its own
  tsconfig has no DOM or Node types, and lint bans `Date`, `Math.random`, `throw` and browser
  globals there. Don't work around that; pass the value in from `src/app`.
- Effects other than storing events: return them as data for `src/app` to perform.

## 4. Shell and screens

- `src/app`: the store (optimistic `append(expectedLength, events)`), `handle`/`submit`, and the
  **only** place untyped data becomes domain values: Zod schemas in `codec.ts`, `safeParse`, never
  `parse` with a thrown error, and a rejection test per malformed shape.
- `src/ui`: read the history with `useSyncExternalStore(store.subscribe, store.load)` and derive
  state during render with `replay`. Never copy derived state into `useState`. Commands go out from
  event handlers. A `useEffect` is only for syncing with something outside React (a subscription,
  a non-React widget); "You Might Not Need an Effect" (react.dev) is the rule.
- A consequential workflow (destructive, money, irreversible) gets an XState model like
  `src/ui/close-dialog.ts`, with its generated paths replayed against the component and an
  assertion that forbidden events have no reachable control.

## 5. Evidence (what `spec-evidence` will look for)

- **Unit tests** next to the code for each rejection path.
- **Properties** in `src/domain/properties.test.ts` (fast-check), always including:
  - replay of the produced log equals the live state;
  - re-sending applied commands changes nothing;
  - each conservation or bound law from the spec, over the full value range.
- **A spec-table check** like `src/domain/spec-table.test.ts`: every status × command at the
  boundary values (0, 1, balance − 1, balance, balance + 1, the maximum). Random values almost
  never hit "exactly the balance"; this does.
- **Contract scenarios** exercising each error code.
- **Component tests** with Testing Library by role and accessible name, not by test id or class.
- **The concurrency simulation** in `src/app/simulation.test.ts` when ids, retries or the store
  change.

## 6. Check

```bash
pnpm test                 # all Vitest projects, about a second
pnpm gate                 # every gate, about 10 seconds
pnpm e2e                  # the browser journey, if a screen changed
pnpm mutants --mutate src/domain/<file>.ts   # do the tests notice breakage?
```

Never weaken a spec row, scenario, property, model or gate to make a change pass. If a law is
wrong, that is a spec change for a human.
