# Deeper verification

**Status:** every technique in [Running examples](#running-examples) is wired and runs in CI on the
example ledger. The ones in [Not wired yet](#not-wired-yet) are described with the reason they are
not in the template. Concentrate the expensive checks on small, stable, consequential parts; never
on fast-moving glue.

## Choose by risk

| Tier | Obligations | Tools | Human authority |
|---|---|---|---|
| Routine UI | Existing contracts, models and journeys kept | The template's gates, component tests, the journey | Auto-merge inside approved envelopes |
| Rules and parsing | Functional correctness of reducers, parsers, formatting, money | fast-check properties, spec-table checks, rejection fixtures, Stryker | Review new or weakened specs |
| Consequential workflows | Destructive, irreversible, money or permission steps | XState models with generated paths and forbidden-transition assertions; a journey per workflow | Review new or changed models |
| Concurrency and sync | Retries, optimistic updates, multi-tab and multi-device | Seeded simulation with a broken-implementation check; server-side atomic checks | Escalate outside validated envelopes |
| Formally critical rules | Rules shared with a backend that must agree exactly | A Lean or Rust reference with a differential test (the Cedar pattern) | Review the model |

## Running examples

| Technique | Where | CI job | What it establishes |
|---|---|---|---|
| Strict types and brands | `tsconfig*.json`, `src/domain/money.ts` | `gate` | Raw arithmetic on amounts, unhandled variants and DOM use in the core don't compile |
| Properties | `src/domain/properties.test.ts` (7 laws, fast-check) | `gate` | No counterexample in the samples; failures print a replayable seed |
| Spec-table check | `src/domain/spec-table.test.ts` | `gate` | Every status × command at the boundary amounts matches the contract table |
| Shared contract | `src/domain/contracts.test.ts` over `contracts/ledger/basic.scenario` | `gate` | The TypeScript core agrees with the same scenario file the Rust core passes |
| Boundary parsing | `src/app/codec.ts`, `src/app/codec.test.ts` (11 rejection cases, round-trip property) | `gate` | Malformed stored data is refused, never replayed or overwritten |
| Concurrency simulation | `src/app/simulation.test.ts` | `gate` | Under any interleaving of two clients the history replays, nothing reported applied is lost, nothing is stored twice; and the same property **fails** against a store without the version check and against spec version 1's id-order retry rule |
| State model with generated paths | `src/ui/close-dialog.ts`, `src/ui/CloseAccount.test.tsx` (`xstate/graph`) | `gate` | Every transition of the model replayed against the rendered component; forbidden events have no reachable control; a double click closes once |
| Component tests | `src/ui/*.test.tsx` (Testing Library, roles and names) | `gate` | The screens send the right commands and show the replayed state |
| Browser journey with axe-core | `e2e/journey.spec.ts` (Playwright, Chromium) | `e2e` | The production build completes the lifecycle, survives a reload, and has no axe violations at any impact level on the main screen and the dialog; a second test drives the close dialog by keyboard (focus lands inside, Tab and Shift+Tab move between its buttons, Enter activates) |
| Accessibility lint | `eslint-plugin-jsx-a11y` strict preset on `src/ui` | `gate` | Static JSX mistakes (missing labels, bad roles, autofocus) fail. It says nothing about whether a label is meaningful |
| Bundle budget | `scripts/bundle-budget.ts` | `gate` | The gzip size of the production build stays under 128 KiB (about 107 KiB on 2026-12-05, Web Vitals included); byte counts are deterministic, so no flake |
| Generated API types and an HTTP adapter | `contracts/api/` (copy plus lock), `scripts/api-types.ts`, `src/api/` | `gate` | The copy is byte-identical to a recorded upstream commit, the types match it, and `HttpStore` behaves like the local adapter over an in-process stand-in for the backend, keeping integers above 2^53 exact and refusing bodies that break the contract ([persistence.md](persistence.md#the-api-contract)) |
| Golden corpus | `contracts/events/`, `src/app/corpus.test.ts`, `scripts/append-only.ts` | `gate` | Every old stored history still decodes and replays to its recorded state, and no corpus JSON file is changed, or deleted unless the owner's bootstrap list names it |
| Mutation testing | `stryker.config.json`, `pnpm mutants --mutate …` | `mutants` (PRs), `mutants-full` (after each merge, weekly, by hand) | The tests notice deliberate breakage in the changed files, and after each merge in every file with `--force` (break threshold 100%) |

## Not wired yet

| Technique | Why not yet | Add it when |
|---|---|---|
| **Visual regression** (`toHaveScreenshot()` in a pinned container, or Chromatic, Percy, Lost Pixel) | It needs a pinned container (fonts, clock, locale, animations off) and a human-owned baseline workflow, or it produces noise. An observational study found visual-regression PRs drew 10 versus 1 median review comments and took 4.5 versus 1.2 days to resolve. Screenshots are a regression sensor, not an intent oracle, and this template has no design system to protect yet. | The app has stable screens whose look is approved. Run it in the Playwright container image, keep baselines in `e2e/**/*-snapshots/` (already deny-listed for agents and owned in CODEOWNERS), and route every new baseline to a human. Bump the container tag in the same commit as `@playwright/test`. No neutral comparison of hosted services against pinned containers was found. |
| **Lighthouse CI** | A single run is too noisy to gate on: the Lighthouse team says the median of 5 runs is twice as stable as one, DebugBear says at least 3, and shared CI runners add variance. Lab numbers also cannot stand in for field p75 Core Web Vitals (INP in particular). A one-screen app has nothing meaningful to time. | There are real routes and a dedicated runner. Median of 5 per route, as a warning first. Pair it with field data (CrUX or real-user monitoring) once there are users. |
| **Storybook stories and Vitest browser mode** | jsdom covers this app's components; a real browser per component test adds a Playwright install to the `gate` job (about 57 s in CI). Browser Mode is stable since Vitest 4 and `@storybook/addon-vitest` runs stories on it, so the reason is cost, not maturity. No evidence found on Storybook's maintenance cost. | Components need real layout, focus or CSS behavior that jsdom can't model, or there is a design system whose states people review. See [test-quality.md](test-quality.md). |
| **Proofs** | TypeScript has no production-ready prover for application code. | A rule passes [Should this be proved?](#should-this-be-proved): keep it in a Rust core (proved with Kani) or a Lean model, and run a differential test from TypeScript. |
| **Effect (the library)** | The store is synchronous; there are no requests, cancellation or retries over time to manage. | Real async workflows appear; costs and conditions are in [functional-patterns.md](functional-patterns.md#not-in-the-template-yet). |

## Proving the right thing

A proof says "no bug that breaks this statement, under this model of the world", never "no bugs".
The statement and the model are the hard part: Anthropic names a complete, unambiguous spec as the
main obstacle (vendor), and Akita's review of that post argues most of the work lives in the gap
(opinion). Both are in [sources.md](sources.md#proofs-specifications-and-evidence). This template
has no proofs ([Not wired yet](#not-wired-yet)); the rules below decide when a rule moves into a
Rust or Lean core, and they apply to the exhaustive checks it already has.

### Should this be proved?

Prove a rule only when every answer is yes:

| Question | Yes looks like |
|---|---|
| Is the spec objective? | A table, an RFC, a law or a file format: two readers agree on every case |
| Is it slow to change? | It holds for years, not until the next pricing or product change |
| Is an error costly? | Money, permissions, stored data, irreversible actions |
| Is the core small and isolated? | A pure function with no I/O, small enough to read in one sitting |

If any answer is no, use tests, observability, feature flags and fast rollback instead. Formal
proof is a scoping tool, not a coverage tool (Akita, opinion).

### Design for verifiability

- **Guard and proposer.** An unchecked stage proposes a value; a small proven guard clips it, so
  the law holds even when the proposal is garbage. In the article's Bend 2 experiment, proving two
  facts about a 30-line guard took 93 lines. Here `decide` is the guard: screens propose commands
  and the core refuses whatever the spec table forbids.
- **Budget the size.** The article reports seL4 at about 200,000 lines of proof for 8,700 lines of
  C (about 23x) and Anthropic at about 600,000 lines of Rocq per 18,000-instruction binary (about
  33x). These are the article's claims, not re-checked. Keep the proven core small enough that
  20 to 30 times its size is affordable.

### Proof maintenance

- A proof or exhaustive check that breaks on most business-rule changes is in the wrong place.
  Move that rule to tests and record the move in an ADR (`docs/adr/0000-template.md`).
- Proof repair is a budgeted loop, as in the Rust sibling: a proof that can't be repaired inside
  the budget defers the PR.

### Reward hacking

- Never change shipped code, a reference rule (`expected` in `src/domain/spec-table.test.ts`, the
  laws in `src/domain/properties.test.ts`) or an assumption only to make a proof or check pass.
  Anthropic penalised such patches and asked for evidence of which inputs a patch changes.
- When `src/domain` and its reference checks change in one PR, the PR says which inputs now behave
  differently (the PR template asks). The contract scenarios (`contracts/ledger/`) and the golden
  corpus (`contracts/events/`) must pass unchanged.

### What proofs cannot stop

Most of the incidents in the article's week were not proof-shaped: a fix left unreleased upstream
for eight months (Brotli), credential custody (Railway), a patch applied to the wrong entry point
first (GitLab). Credentials and entry points are in [security.md](security.md); how fast upstream
fixes reach this repository is in [upgrade-cadence.md](upgrade-cadence.md).

### What is checked against what

The frontend's trusted base: each result reads "checked X against Y, trusting Z".

| Check | Checks | Against | Trusts | Does not cover |
|---|---|---|---|---|
| Spec-table test | `decide` for every status and command at the boundary amounts | `expected` in `src/domain/spec-table.test.ts`, written from the table in `specs/ledger.md` (owned) | That `expected` says what the table says (owner review); the chosen balances and amounts | Values outside the set; replay, storage, screens |
| Contract scenarios | The core on approved command sequences | `contracts/ledger/*.scenario` (owned, shared with the Rust core) | The scenario parser in `src/domain/contracts.test.ts` | Inputs no scenario names |
| Golden corpus | The codec and replay on histories older builds stored | `contracts/events/` and each `expected-state.json` (owned, append-only) | The recorded states; `scripts/append-only.ts` | Histories no build has written yet |
| Browser journey | The production build in Chromium: lifecycle, reload, keyboard dialog | `e2e/journey.spec.ts` (owned) and axe-core's rules | Chromium, Playwright, axe's rule set | Other browsers, a real backend, manual accessibility review |
| Mutation testing | The tests themselves | Stryker's mutators on every source file | The mutator set; each `Stryker disable` reason | Whether a test checks the right rule |

## Accessibility and performance gates: what is evidence and what is opinion

Sources: [sources.md](sources.md). Evidence, with its limits:

- Deque's audit data (vendor, about 2021, WCAG 2.0/2.1, not 2.2) has axe-core finding 57% of issues
  by volume but touching only 16 of 50 AA criteria. Contrast is 83% automated; name/role/value 54%;
  keyboard access 2.5%; focus order and focus visible 0%. About 43% of issues needed manual testing.
  The "20-30%" folklore and the 57% measure different things.
- No independent figure exists for WCAG 2.2-specific criteria, or for `eslint-plugin-jsx-a11y`.
- Studies of AI-generated UIs (small, 2024-2025 models, partly judged by LLMs) report generic button
  and link labels, weak ARIA and missing keyboard support. Those pass attribute checks, which is
  why the journey drives the dialog by keyboard and tests query by role and accessible name. In one
  small W4A 2025 study (two experts, two 2024 models, one task; low confidence), an explicit
  accessibility prompt cut keyboard violations from 80% to none.
- A single Lighthouse run is too noisy to gate on (median of 3 to 5). Lab numbers do not replace
  field p75 Core Web Vitals.

Opinion, not evidence: the choice of gates below, accessible-name queries as design pressure, and
the claim that Playwright keyboard tests fill the keyboard gap (the sources show the gap, not the fix).

| Gate | Small app | Large app |
|---|---|---|
| jsx-a11y lint, axe in the journey, keyboard test, byte budget | yes: seconds each | yes, per route and state |
| Lighthouse CI | no | key routes, median of 5, dedicated runner, warn first |
| Field Core Web Vitals | no users yet | yes: ground truth for INP and CLS |
| Manual screen-reader and zoom review | before release | standing practice |

**Known gaps in the example app** (found by probing, left as is because the dialog's behavior is
owner-approved): Escape does not close the non-modal dialog, and after "Keep it open" focus falls to
`body` instead of returning to "Close account". Changing either is new behavior and needs approval.

**Peer dependency:** `eslint-plugin-jsx-a11y` 6.10.2 declares ESLint up to 9; it installs with a
warning on ESLint 10 and the rules run. Re-check on each ESLint bump.

## What building these taught us

1. **Properties missed the classic boundary bug again.** A deliberately injected bug (rejecting a
   withdrawal of exactly the balance) was caught by the contract scenario, the spec-table check, a
   component test and the browser journey, but by none of the seven fast-check properties, in
   repeated runs. fast-check biases toward small values and the bounds, yet two independent random
   amounts are still almost never equal. The Rust template found the same with proptest. **Enumerate
   the boundaries in a table; don't hope sampling finds them.**
2. **The simulation needs to prove it can fail.** It runs the same property against a store without
   the version check and against the version-1 retry rule, and asserts fast-check finds a
   counterexample for both. A simulation that can't fail is decoration.
3. **Generated paths can skip the transitions that matter.** `getSimplePaths` and
   `getShortestPaths` never revisit a state, so in a two-state dialog they never take `confirm` or
   `cancel` (both return to `idle`). Serializing each state together with the event that reached it
   makes every transition its own vertex and the paths cover them all.
4. **TypeScript 7 can't be used yet.** It is the latest release, but its native compiler doesn't
   expose the JavaScript API typescript-eslint's type-aware rules need (typescript-eslint supports
   TypeScript below 6.1). The template pins 6.0.
5. **The release-age cooldown can split a package from its own dependency.** pnpm accepted a
   `@playwright/test` older than a day whose exact dependency `playwright-core` was not, and the
   install failed. Pin the previous patch.
6. **A lint rule can call a needed assertion unnecessary.** XState 5 reads its event types from
   `types: {} as {...}`; `no-unnecessary-type-assertion` reports the cast as redundant because the
   field accepts `{}`, but removing it untypes every event. The one suppression in `close-dialog.ts`
   names both rules and the reason.
7. **Mutation testing found what the tests didn't check.** The first Stryker run on the core left
   surviving mutants in `evolve`'s rejection of impossible events and `replay`'s early stop; nothing
   tested corrupt histories. Two tests later, no mutant in the core survives. The first full run
   over every file scored 90.75% (24 survived, 24 uncovered); tests now kill every killable one,
   and the break threshold is 100%. The rest carry a `// Stryker disable next-line <mutator>:
   <reason>` comment: the `never` branches, which can't be reached while the types hold, and a few
   equivalent mutants (a dead initial value, a redundant kind check, a cleanup the actor's own
   stop already does, a fallback string no digit test can tell apart). The HTTP adapter
   (`src/api`) is mutated too; only the generated `schema.d.ts` and tests are left out.
8. **Stryker skips the state model.** With `ignoreStatic`, the machine definition (module-level,
   evaluated once) produces no mutants; the model is the oracle anyway, protected by ownership and
   the path tests rather than by mutation.
9. **Web Storage can't do compare-and-set.** The version check is exact inside one tab, but two
   tabs can still race between read and write. That is written into the spec's assumptions rather
   than papered over; a server-side store must make the check atomic.
10. **JSON is a precision trap.** A balance near 2^64 − 1 written as a JSON number is already wrong
    when `JSON.parse` returns, before any schema runs. Amounts are stored as decimal strings, and
    the codec has a rejection test for numeric amounts.
11. **Cost.** Gate about 6 s locally, the journey about 3 s, Stryker about 7 s on two changed files
    and 20 s on everything; see [ci-budget.md](ci-budget.md) for the CI numbers.
