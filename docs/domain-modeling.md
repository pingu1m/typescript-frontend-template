# Modeling a domain

How to turn a business problem into the decider shape this template checks, and the screens that
render it. Read [functional-patterns.md](functional-patterns.md) for *why* the shape works; this
page is *how to get there* and *where to stop*. The ledger in `src/domain`, `src/app` and `src/ui`
is the worked example.

Most of this is practitioner guidance (Wlaschin, Chassaing, King, Wayne, Seemann, Dudycz, Young),
not measured evidence: no study measures defect or change-cost outcomes for this style. What the
template relies on is mechanical: exhaustive switches, pure functions that can be tested and
property-checked, and replay.

## 1. Before code: write the domain down

1. **Listen to the domain, not the database, the API payload or the component tree.** Tables,
   JSON shapes and screens bend the model (Wlaschin's example: an invented `OrderBase` superclass.
   "Try asking the domain expert what an OrderBase is!").
2. **Write it as text a domain expert can read**, in the spec (`specs/ledger.md` is the example):
   ```text
   workflow "Withdraw"
     input:  Withdraw command (account, amount, command id)
     output: Withdrew event, or a rejection (insufficient-funds, account-closed, ...)
   data Status = Unopened OR Open(balance) OR Closed
   data Withdraw = CommandId AND Amount
   ```
   AND is an object type, OR is a discriminated union, `???` marks what nobody knows yet.
3. **Cut it into Event Modeling slices.** Each workflow step is exactly one of:
   | Slice | In code | Specified as |
   |---|---|---|
   | Command: intention → event | a `decide` case in `src/domain/account.ts` | given events / when command / then events or error (a line in `contracts/ledger/basic.scenario`) |
   | View: events → read model | a projection the screen renders: `replay` and `balanceOf`, called during render in `src/ui/App.tsx` | given events / then view (a component test) |
   | Automation: a to-do view → command | a process manager (see section 6) | given view / when triggered / then commands |
   | Translation: external data → our types | a parser at the boundary (`src/app/codec.ts`, `src/api/http-store.ts`) | given raw input / then our values or a rejection (a codec test) |

   A view is passive: it can't reject an event. A screen that refuses to show a valid history has
   a bug, not a rule.
4. **Check information completeness:** every field has an origin and a destination. If the next
   step or a screen needs a value, the event that leads to it must carry it; the screen must not
   fetch it from somewhere else.
5. **Keep apart what the experts keep apart**, even when the structure is identical (shipping vs
   billing address): they evolve separately.

## 2. Choosing types

**Alternatives and lifecycles are discriminated unions.** Replace a flag plus optional fields with
one variant per real possibility; data lives only in the variant where it's valid
(`{ kind: "open"; balance }` in `Status`). Every `switch` over a union ends in a `never` check, so a
new variant is a compile error at each place that must handle it. When the combinations explode,
look for the missing concept instead of listing them (Wlaschin's 15 contact combinations became one
`ContactMethod` union).

**Model a lifecycle as states only when it earns it.** It does when the states are mutually
exclusive, transitions come from commands or events, each state has data the others must not see,
and fixed business rules depend on the state. It doesn't when the states don't matter to any rule
(a draft/published flag nobody checks), when transitions happen outside this app, or when the rules
change often enough to belong in data (Wlaschin, *Making state explicit*). A UI-only sequence
(confirm before closing) is not domain state: it is an XState model like `src/ui/close-dialog.ts`.

**Prefer constructive types; a brand is a name, not a proof** (King, *Names are not type safety*).
A union of literals can't hold an invalid value anywhere. A brand like `Amount` (a `bigint` with a
phantom property) is erased at runtime and only as strong as the ways to make one:
- an `as Amount` assertion makes one from anything. The lint bans assertions everywhere
  (`consistent-type-assertions: never`); the one in `src/domain/money.ts` (`ZERO`) is a
  suppressed, reviewed exception;
- a type guard that says `x is Amount` without checking, or a `z.custom<Amount>()` schema, also
  makes one, and no lint rule sees it. So a test in the gate (`scripts/brands.test.ts`) refuses
  `as`, `is` and `custom<` with a brand's name anywhere in `src` but the file that declares the
  brand. The smart constructor (`amount`, `commandId`) is the only way in, and it returns
  `undefined` when the value is out of range;
- test the constructors at their bounds (`src/domain/money.test.ts`) and the checked operations
  over the whole range (`src/domain/properties.test.ts`).

**Parse, don't validate** (King). Untyped data (stored JSON, a typed-in field, an HTTP body) becomes
domain values in one place: the Zod schemas in `src/app/codec.ts` and `src/api/http-store.ts`, which
call the smart constructors and use `safeParse`. Zod stays out of the core (dependency-cruiser's
`domain-is-pure` refuses any npm import there), and the core never re-checks what the boundary
proved. A check that returns `boolean` throws the proof away; a parser returns the refined type.

**Illegal states vs unwanted states** (Wayne, 2026). An *illegal* state must never exist
(a negative balance): make it unrepresentable. An *unwanted* state must not last, but the system
has to be able to hold it, because the outside world can produce it (a payment that arrives for a
closed account, an overbooking, two tabs that both appended). Don't make those unrepresentable:
record them as facts and resolve them with a rule or a process manager. Rejecting a command is
fine; refusing to show something that already happened is not.

**Stop before type tricks.** Minsky's Jane Street rules include "Make illegal states
unrepresentable" *and* "Avoid complex type hackery". Encoding a rule in types is worth it when the
rule is stable and checked everywhere; dynamic or cross-aggregate rules belong in `decide`, specs
and tests. Typestate (a phantom type parameter per protocol step) can suit an in-process builder.
It does not suit aggregate state: that state is rebuilt from stored events at runtime, so it must
stay a union that `decide` and `evolve` switch on.

## 3. Errors: three kinds

From Wlaschin's *Against Railway-Oriented Programming*:

| Kind | Example | Here |
|---|---|---|
| Domain error: expected, part of the business | insufficient funds, account closed | a `DomainError` variant with a stable `code` (`src/domain/error.ts`), returned as a `Result` |
| Programming error: the code is wrong | a malformed id from `crypto.getRandomValues`, a test builder given a bad value | `throw`, outside the core (`newCommandId` in `src/app/handle.ts`); the core can't throw, so an impossible case there is a `never` check or a `ReplayError` for a corrupt history |
| Infrastructure failure | a write conflict, unreadable storage, a network error | handled in `src/app` and shown by `src/ui`: `StoreError` in `src/app/store.ts`, retried by `submit` or mapped to wording by `storeMessage` in `src/ui/messages.ts`; whether to retry or surface is decided per case |

Don't wrap everything in a `Result` "just because": only what the domain or the screen needs to
talk about. A helper that can only fail through a bug throws.

## 4. Dependencies and effects: the sandwich

Every use case is **gather → decide (pure) → act**: load events (and any facts such as time or
rates), call `decide`, append the result and perform any returned effects. `handle` in
`src/app/handle.ts` is the example. When a decision seems to need more data midway, try in this
order (Seemann):

1. return the decision as a value and let the shell act on it;
2. fetch everything the decision could need up front (measure before worrying about cost);
3. check whether the second lookup really depends on the first;
4. only for genuinely long, interactive flows, use a process manager (section 6) or several
   sandwiches in sequence.

Not in this template, by design: Reader-style dependency threading, free-monad interpreters, tagless
final, and the Effect library. Wlaschin ranks them last ("overkill" by default) and De Goes argues
tagless final rarely pays outside libraries. Pass ports as plain types (`EventStore`,
`LedgerService`) at the edge; the core takes plain data. Effect may earn its place at a real network
boundary with retries, cancellation and several concurrent requests; the conditions and the cost
are in [functional-patterns.md](functional-patterns.md#not-in-the-template-yet).

## 5. The decider and its tests

Shape (Chassaing's decider): `decide(state, command) -> Result<events>`, `evolve(state, event) ->
Result<state>`, an initial state (`NEW_ACCOUNT`), `replay` as the fold. In this template:

- `decide` returns an **empty list** for an already-processed command. A non-empty-list signature
  can't express that no-op (Zalas ran into this).
- **Every command is checked against the current state.** Zalas's Kotlin example let "join" ignore
  the state and start a game twice. Here `decide matches the spec`
  (`src/domain/spec-table.test.ts`) runs every status and command at the boundary amounts against
  the spec table, so a missing guard fails a test.
- Tests read as **given events / when command / then events or error**: the contract scenarios
  (`src/domain/contracts.test.ts` runs them), unit tests and properties. Prefer several small tests
  to several commands in one (Dudycz).
- The screen is tested the same way: given a stored history, render, then assert what a person sees
  by role and accessible name.

## 6. Not in the template yet: process managers and sagas

Add one when a workflow spans aggregates or waits on the outside world. In a frontend this usually
belongs to the backend; build it here only when the browser really owns the flow.

- A **saga** is stateless: it maps an event to the next command and, on failure, to a compensating
  command. Prefer it (Dudycz).
- A **process manager** has state; write it as another decider whose outputs are commands, with its
  own stream. Make it idempotent by causation id (a crash between appending its outputs and saving
  its position can decide the same input twice), and add a timeout that raises an event when a step
  never completes.
- Cross-aggregate rules are not invariants of either aggregate; they are enforced by these flows
  and checked over time (a "liveness" property: the unwanted state is eventually resolved).

## 7. Evolving the model

- **Events are facts and never change.** A new version must be convertible from the old one;
  otherwise it is a new event (Young). The stored history carries `HISTORY_VERSION`; upcast on read
  in `src/app/codec.ts`, add fields with defaults, never rename in place, and keep every file in
  `contracts/events/` replaying. See [persistence.md](persistence.md#event-versioning-and-upcasters).
- **Snapshots** only when a history is long; replaying a few hundred events during render is
  usually fast enough, and a snapshot must be rebuilt when the state's shape changes.
- **A new state or command** is a spec change first (section 1), then the types: the compiler then
  lists every `switch` that must handle it, in the core and in the screens.

## Sources

Wlaschin: *Domain Modeling Made Functional* (Pragmatic, 2018), *Designing with types*, *Against
Railway-Oriented Programming*, *Six approaches to dependency injection* (fsharpforfunandprofit.com).
Chassaing, *Functional Event Sourcing Decider* (2021). Zalas, *Functional domain model* series
(2023). King, *Parse, don't validate* (2019) and *Names are not type safety* (2020). Wayne, *Making
illegal states unrepresentable* (2020) and *Illegal vs unwanted states* (2026). Seemann, *Dependency
rejection* (2017) and *Impureim sandwich* (2020). De Goes, *The False Hope of Managing Effects with
Tagless-Final* (2019). Dudycz, *Testing event sourcing* and *Saga and process manager*
(event-driven.io). Dymitruk, *What is Event Modeling*. Young, *Versioning in an Event Sourced
System*. Minsky, *Effective ML*. Full list and evidence grading: the research library's track 08.
