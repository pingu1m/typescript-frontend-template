# Functional patterns that make agent changes trustworthy

This template uses eight functional programming techniques. Each one turns a kind of agent mistake
into something a machine catches: the compiler, a lint, a property test, a contract scenario, a
state model or a browser journey. Keep them when you replace the example ledger with your own
domain; [domain-modeling.md](domain-modeling.md) is how to model that domain.

## 1. Pure functional core, imperative shell

All business decisions live in [`src/domain`](../src/domain) as pure functions:

- `decide(account, command): Result<readonly LedgerEvent[], DomainError>` decides what should happen.
- `evolve(account, event): Result<Account, ReplayError>` applies one event to the state.
- `replay(events)` folds a whole history into a state.

They do no I/O and read no clock or random numbers, so the same input always gives the same output.
[`src/app`](../src/app) handles storage, parsing, ids and retries. Three independent checks keep
the core pure:

- `tsconfig.domain.json` compiles `src/domain` with only the ES2023 library: `window`, `document`,
  `localStorage`, `fetch`, `console` and Node's `process` are compile errors there.
- dependency-cruiser's `domain-is-pure` rule refuses any import from outside `src/domain`,
  including npm packages and Node builtins.
- ESLint's `domain/purity` block bans `Date.now`, `new Date()`, `Math.random`, `throw` and the
  browser globals, which the ES library alone still allows.

**Why it helps:** an agent's change to the core can be checked by calling the function, with no
mocks, timers or network to fake. Mistakes stay local.

## 2. Event sourcing, with state as a replay

The event log is the source of truth, and state is computed by replaying it. The screen never keeps
its own copy: it reads the history with `useSyncExternalStore` and replays it during render, so a
reload, another tab and a retry all show the same truth. The `replaying the log reproduces the
state` property checks replay on generated histories; the browser journey reloads the page and
checks the history again.

**Why it helps:** every change is an auditable fact, a bug that corrupts state shows up as a replay
error, and there is no second copy of the state for the UI to get out of sync with.

**Required.** Every domain in a project built from this template is event-sourced, and every spec
package must include a `replay-matches` invariant (`pnpm spec-evidence` fails without one). This
template is for domains with real business rules, not CRUD forms; a plain CRUD frontend should not
start from it.

## 3. Making illegal states unrepresentable, with discriminated unions

- `Status` is a union: `{ kind: "unopened" }`, `{ kind: "open"; balance }` or `{ kind: "closed" }`.
  A balance exists only while the account is open, so "a closed account with money" can't be written.
- `Request`, `LedgerEvent`, `DomainError` and the store's errors are unions too.
- Every `switch` over a union lists every case and ends in a `never` check:
  `default: { const unhandled: never = status; return unhandled; }`. Adding a variant makes every
  place that handles it fail to compile, and `switch-exhaustiveness-check` refuses a `default` that
  stands in for missing cases.

**Why it helps:** a whole class of agent bugs becomes a compile error rather than something a test
might miss.

## 4. Branded types and smart constructors

- `Amount` is a `bigint` with a brand. Only `amount(units)`, `checkedAdd` and `checkedSub` make
  one, and they return `undefined` outside 0 to 2^64 − 1. Raw `balance - amount` type-checks but
  yields a plain `bigint`, which the compiler refuses where an `Amount` is expected.
- `bigint`, not `number`: JavaScript numbers are exact only up to 2^53 − 1, so the Rust core's
  `u64` range would silently round. The test `a JavaScript number can't hold the largest amount`
  shows it, and amounts are stored as decimal strings because JSON numbers lose the same precision.
- `CommandId` is a branded string, so it can't be mixed up with any other string.
- Brands are made with type guards (`units is Amount`), not `as`: type assertions are banned by
  lint, so an agent can't cast its way past a check. A brand is erased at runtime, so a guard that
  checks nothing or a `z.custom<Amount>()` would make one too; `scripts/brands.test.ts` allows
  `as`, `is` and `custom<` with a brand's name only in the file that declares it.

**Why it helps:** the compiler rejects the quick shortcut; a value that exists is a valid value.

## 5. Errors as values, with a closed vocabulary

- Nothing in the core throws. Errors are `Result` values, and `throw` is banned there by lint.
- `DomainError` is discriminated by a stable `code` such as `insufficient-funds`, which the contract
  scenarios check, so an agent can't quietly rename or merge error cases. The screen maps each code
  to wording through an exhaustive `switch`; `src/ui/messages.test.ts` pins the approved copy.

## 6. Total, deterministic functions with idempotency built in

`decide` handles every combination of status and command. A command whose id already produced
events returns no events, so retries are safe by construction; `submit` in the shell relies on that
to retry a write conflict with the same id. `evolve` returns an error on an impossible event or a
duplicate command instead of ignoring it.

**Why it helps:** there's no hidden partial behavior for an agent to trip over; the
`retrying an applied command is a no-op` property and the concurrency simulation check it.

## 7. Algebraic laws as properties

The invariants in [`specs/ledger.md`](../specs/ledger.md) are written as laws and checked by
fast-check over generated command histories: conservation, replay equivalence, idempotent retry,
nothing after close, the per-command conservation laws over the whole amount range, and "every
accepted event replays".

Properties sample; they don't prove. A deliberately injected bug (rejecting a withdrawal of exactly
the balance) passed every property, because random amounts almost never equal the balance. So the
template adds an exhaustive **spec-table check** (`decide matches the spec`): every status and
command at the boundary amounts (0, 1, balance − 1, balance, balance + 1, the maximum), compared
with a second, plain reading of the contract table. It caught the bug, as did the contract scenario.

**Why it helps:** this is the "treat it like a math problem" part, and pure functions are what make
these laws cheap to state.

## 8. Effects behind interfaces, as substitutable interpreters

Storage is the `EventStore` type: `load`, `append(expectedLength, events)` with an optimistic length
check, and `subscribe`. `createEventStore` works over any Web Storage, so tests and the simulation
run the real store over an in-memory map. `handle` only loads, replays, decides and appends.

## Effects in React: the rules

From react.dev, ["You Might Not Need an Effect"](https://react.dev/learn/you-might-not-need-an-effect):
an Effect is an escape hatch for syncing with a system outside React. In this template:

- **Derive, don't store.** Anything computable from props or other state is computed during render
  (`replay(history)` in `App.tsx`). Never `useEffect(() => setX(f(y)), [y])`.
- **Respond in event handlers.** Commands are sent from the click or submit handler, never from an
  Effect watching a flag.
- **Subscribe with `useSyncExternalStore`.** The store is an external system; its `load` returns
  the same object until the history changes, which is what the hook needs.
- **Lift state instead of syncing two copies.** The feedback message is the only piece of UI state
  in `App`, and it is set once, in the handler.
- **The one Effect** is in `CloseAccount.tsx`: a subscription to the XState actor's emitted
  `closeRequested` event, with a cleanup. That is the legitimate kind. It reads the parent's
  `onConfirm` through `useEffectEvent`, so a new callback each render doesn't restart the
  subscription (react.dev, "Separating Events from Effects").
- eslint-plugin-react-hooks v7's recommended preset machine-checks much of this without React
  Compiler installed ([the rule list](code-quality.md#the-react-hooks-preset)). It does **not**
  catch an Effect that fetches without cancelling (a race when the input changes), an Effect that
  sends a command because a flag changed, or an Effect that only tells a parent something happened.
  Those stay review items.
- **No memoization by default.** Don't add `useMemo`, `useCallback` or `React.memo` without a measured
  reason. React Compiler 1.0 has been stable since October 2025 and the React team's guidance is to
  leave memoization to it in new code, keeping `useMemo`/`useCallback` only for precise control (a
  value used as an Effect dependency, say). This template doesn't install the compiler, so the rule
  here is "measure first", not "the compiler does it". If you add it, leave existing manual
  memoization in place or test carefully before removing it; `preserve-manual-memoization` checks
  that the compiler keeps it working, and pin the exact compiler version while test coverage is
  weak (react.dev's advice). Meta's reported speedups (up to 12% faster loads) are
  vendor figures from one app, with no independent replication.

## Where each kind of state lives

Split state by what it is, not by which library is fashionable. Evidence level is in brackets;
see [the research report](sources.md#frontend-state-and-effects).

| Kind | Where | Why |
|---|---|---|
| Domain facts (the ledger) | The event log in `EventStore`; the screen replays it during render | One source of truth; no second copy to drift. [This template's design] |
| Short-lived UI state (feedback text, an open field) | `useState` in the component that owns it; `useReducer` if one value's update depends on another | Local first. [react.dev, Dodds; opinion-level] |
| Ordered workflows (confirm before a final action) | An XState machine, as in `close-dialog.ts` | The order is the requirement and paths can be enumerated by `xstate/graph`. Two research passes found no size threshold or case study; "three or more boolean flags for one flow" is this template's rule of thumb. [opinion] |
| Shareable view state (filters, search, page) | The URL, parsed with Zod like any other input | Bookmarkable, back-button aware. [mainstream practice, blog-level] |
| Server data that other code owns (when the app gets a backend) | A cache library (TanStack Query or SWR); `use()` with a server-passed Promise for a read-once value | React 19's `use`, Actions and `useOptimistic` are not a shared client cache: no focus revalidation, polling or dedup. [Next.js docs, verified] |
| Shared client state that is not domain data | Add Zustand or Jotai only when two distant components need it and lifting state gets awkward | Library rankings are blog opinion; none was verified against evidence. |

Don't mirror the event log or a server response into a client store: that is the "two copies of the
same state" smell with extra steps. `useOptimistic` must be called inside an Action or Transition,
and its value reverts when the Action ends; here the log already updates synchronously, so it is
not needed.

## Dialogs and focus

The example's confirm dialog (`src/ui/CloseAccount.tsx`) is a **non-modal** `<dialog open>`,
because jsdom, where the component tests run, has no `showModal()`. It moves focus into itself
(`autoFocus` on the safe button) and nothing more: Tab can leave it, Escape does not close it, and
focus is not returned to the trigger when it closes. That is enough for this example's journey; it
is not a modal dialog in the WAI-ARIA sense. If your spec promises a modal (focus trapped,
Escape closes, focus returns):

- **Open it with `showModal()`** from a ref in the component that owns the `<dialog>`: the browser
  then makes the rest of the page inert (no element behind the dialog can take focus) and turns
  Escape into a `cancel` event (official: HTML standard, MDN). Send the workflow's cancel event from
  `onCancel`, so the XState model stays the only place that decides what closing means.
- **Keep it mounted, and style only the open state.** The `<dialog>` stays in the DOM while closed
  so the ref keeps working; the browser hides it with `display: none`. A rule that sets `display` on
  `dialog` itself overrides that and shows every closed dialog, in the accessibility tree too, so
  style `dialog[open]` (as `src/ui/app.css` does). jsdom ignores the stylesheet, so only the
  Playwright journey sees this (a test drive's journey found one closed dialog per row).
- **Close it before anything else, then return focus.** Every handler that ends the dialog (each
  button and `onCancel`) first calls `close()` on the `<dialog>` (kept in a ref), then sends the
  workflow event, then calls `focus()` on the button that opened it (kept in a ref too). While the
  modal is open the trigger is inert, so `focus()` does nothing; if React removes the still-open
  dialog, focus falls to `body`. Seen in Chromium in a test drive.
- **The trigger must be focusable when `focus()` runs.** The modal already makes the trigger
  inert, so don't also disable it while confirming. If it is disabled (the example's non-modal
  `CloseAccount.tsx` does, with `disabled={isConfirming}`), the workflow event has not re-rendered
  it yet when `focus()` runs and the call does nothing; send that event inside
  `flushSync(() => actor.send(...))` (from `react-dom`) so React commits before `focus()`.
- **When the confirmed action removes the trigger** (the row leaves the list), focus a stable
  element that stays: the list's heading or container, given `tabIndex={-1}` and kept in a ref.
  Otherwise focus falls to `body`. Check it in the journey with `toBeFocused()`.
- **Test it in two places.** In Vitest, assert that Escape sends `cancel` and that every way out
  leaves the dialog closed (`open` is false). jsdom has neither `showModal()` nor `close()`, so stub
  both, and make the stubs set `open`, so a handler that forgets `close()` fails:

  ```ts
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false; };
  ```

  jsdom has no inertness, so a Vitest pass on focus return proves nothing: check focus return and
  Tab in the Playwright journey (`e2e/journey.spec.ts`). In Chromium, Tab from the dialog's last
  control moves to the browser's own UI (`document.activeElement` is `body`) and the next Tab comes
  back to the first control. So the Tab check is "after each Tab, focus is inside the dialog or on
  `body`, never on the page behind it":

  ```ts
  const focusIsInDialogOrBody = () =>
    page.evaluate(() => {
      const active = document.activeElement;
      return active === document.body || active?.closest("dialog") !== null;
    });
  for (let press = 0; press < 4; press += 1) {
    await page.keyboard.press("Tab");
    expect(await focusIsInDialogOrBody()).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Book" })).toBeFocused();
  ```

  The example's own journey drives its non-modal dialog and checks only that Tab moves between the
  two buttons.

## How each technique is enforced

Guidance (this page, `AGENTS.md`, the `decider-core` skill, the example code) tells agents what to
do. The gates below make the important parts fail when they're ignored; they run after every edit
and before an agent stops (`.claude/hooks/`), and in CI.

| Technique | Enforced by |
|---|---|
| 1. Pure core | `tsconfig.domain.json` (no DOM or Node types: compile error); dependency-cruiser `domain-is-pure`; ESLint `domain/purity` (no `Date`, `Math.random`, `throw`, browser globals) |
| 2. Event sourcing | `pnpm spec-evidence` requires a `replay-matches` invariant backed by a real test in every spec; the screen reads only the store (no copy to check, by construction) |
| 3. Illegal states unrepresentable | `never` checks plus `switch-exhaustiveness-check` (missing case fails, `default` doesn't count); whether the types are well designed is judged when the spec is approved |
| 4. Branded types | the brand makes raw arithmetic a type error; `consistent-type-assertions: never` bans `as`; `scripts/brands.test.ts` refuses `as`, `is` and `custom<` with a brand outside its file; `noUncheckedIndexedAccess` makes index reads `T \| undefined` |
| 5. Errors as values | `throw` banned in the core; contract scenarios pin the error codes; `messages.test.ts` pins the copy |
| 6. Total functions | exhaustive switches; `noImplicitReturns`; `evolve` tests for impossible events; the simulation for retries |
| 7. Laws as properties | `pnpm spec-evidence`: every invariant in `specs/` names a test title or path that exists; Stryker shows whether the tests notice broken code |
| 8. Effects behind interfaces | Same as 1: the core can't perform effects, so they can only live in the shell |
| Effects in React | eslint-plugin-react-hooks v7 recommended preset, at error |

---

## Not in the template yet

Add these when a project needs them.

- **Effects as data:** the core returns a closed `Effect` union, such as `SendReceipt`, and the shell
  interprets it. The ledger only returns events.
- **Injected facts:** time, exchange rates and permissions passed in as inputs. The ledger needs
  none yet; the purity rules already force this shape.
- **Effect (the library)** for complex async workflows: requests, cancellation, retries, typed
  errors. Its docs give a minimum cost of about 25 kB gzipped (the vendor's own figure); one 2024
  blog measured about 50 kB net with react-query in the mix (anecdotal, no method). No source covers
  its interop with TanStack Query or Suspense. It also adds a second error model beside `Result`.
  Effect's docs have separate v3 and v4 lines, so pin the major version. Worth it only at a real
  network boundary with retries, cancellation and several concurrent requests; confine it to
  `src/app` and convert its errors to the closed `StoreError` vocabulary at the edge. This app's
  store is synchronous, so it stays out.
- **Process managers and sagas** for workflows that span aggregates or wait on the outside world:
  a saga maps an event to the next command (and a compensation on failure); a process manager is
  another decider whose outputs are commands, idempotent by causation id, with a timeout for a step
  that never completes. In a frontend these usually belong to the backend
  ([domain-modeling.md](domain-modeling.md#6-not-in-the-template-yet-process-managers-and-sagas)).
- **Typestate** (a phantom type parameter per protocol step) for an in-process builder, never for
  aggregate state: that state is rebuilt from stored events at runtime, so it stays a union.
- **Relational checks between old and new code** for refactors that claim to change nothing: run
  both versions on the same generated inputs and compare.
- **A Lean reference model as an oracle** (the Cedar pattern). `rust-template` has one for this
  spec; a frontend can run the same compiled oracle in a differential test when the stakes justify
  it.

## Event-sourcing pitfalls reported from production

The best evidence is a grounded-theory study of 19 event-sourced systems and 25 engineers (Overeem
et al., *Journal of Systems and Software*, 2021; study). None of the 19 is a browser app; the
lessons are about the pattern, not the platform. Its five challenges, and where this template
stands:

| Reported challenge | Here |
|---|---|
| Evolving events (12 engineers use upcasters; loading slows as upcasters stack up, and a store of many schemas is harder to analyse; rewriting events in place breaks immutability) | The stored history carries a version (`HISTORY_VERSION` in `src/app/codec.ts`), and `src/app/codec.test.ts` keeps a version-1 history that must still load. When an event's shape changes: a new version number, an upcaster in the codec that turns the old shape into the new one on read, never a rewrite of stored events, and a property test per upcaster that replays old events |
| Rebuilding projections is slow (10 engineers) | The screens replay the whole history during render, which is fine for one account; when histories grow, give each read model its own position so it can be rebuilt alone |
| Steep learning curve | The `decider-core` skill and this page |
| Lack of mature tooling | The core needs none: the store is the `EventStore` type in `src/app/store.ts` |
| Personal data in an immutable log | Out of scope; the study's systems anonymise and rewrite events, or keep personal data in a separate store. Here the log stays in the user's own browser storage |

Practitioner reports (opinion, not measurement) add: projections must tolerate the same event
twice, and snapshots must be regenerated when the aggregate's shape changes.

## Two things that are not FP techniques but make the FP pay off

- **The spec, contracts and workflow models are owned by a human.** Agents may draft changes, but
  only with the owner's approval in the session (`.claude/settings.json` asks), and
  `.github/CODEOWNERS` requires the owner's review on the PR.
- **Every PR declares its relation** to existing behavior: refactor, same contract, bug fix or new
  behavior (see the PR template). Without that, an agent could "prove" a change correct against a
  spec it weakened itself.
