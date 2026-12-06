# Test quality

How this template tests agent-written React, what each tool is for, and what the evidence behind
each choice is worth. Evidence grades: **verified** (confirmed against the source by a 3-vote
check), **search** (read once, not cross-checked), **opinion** (our judgement). Almost all verified
claims are vendor documentation: they show what a tool does, not that it is the best choice.

## Which test goes where

| Question | Test | Runs in |
|---|---|---|
| Does a rule hold? | unit, spec table, properties (`src/domain`) | Vitest `core`, Node, no DOM |
| Does the screen send the right command and show replayed state? | Testing Library (`src/ui/*.test.tsx`) | Vitest `ui`, jsdom |
| Does the workflow model match the screen? | XState generated paths (`CloseAccount.test.tsx`) | Vitest `ui` |
| Does a user journey work in a real browser, accessibly? | Playwright + axe (`e2e/`) | CI `e2e` |
| Do the tests notice broken code? | Stryker on changed files; every file after each merge and weekly | CI `mutants`, `mutants-full` |

## DOM environment: jsdom now, real browser when needed

- Vitest's docs say jsdom and happy-dom only simulate a browser, so a test can pass or fail where a
  real browser would not (**verified**, vendor).
- The template keeps **jsdom**: component tests take about a second and need no layout. Moving to
  happy-dom has no verified speed or fidelity benefit (**opinion**).
- **Vitest Browser Mode** has been stable since Vitest 4 (**search**). It stays out because of cost:
  a Playwright install is about 57 s per CI job (see [ci-budget.md](ci-budget.md)), and the only
  verified speed claim is that `--no-isolate` can be several times faster, with no comparison
  against jsdom.
- Move one test to a real browser (a Playwright test in `e2e/`, or Browser Mode if many tests need
  it) when it depends on layout, focus order, scrolling, CSS or `:focus-visible`. Do not move
  logic tests.

## Queries (Testing Library)

Official priority (**verified**): `getByRole` with `name` → `ByLabelText` → `ByPlaceholderText`,
`ByText`, `ByDisplayValue` → `ByAltText`, `ByTitle` → `getByTestId` last, only when role or text
can't work. This repo uses `getByRole` (32 calls: 15 in component tests, 17 in the journey),
`queryByRole` (4) and `getByText` (8, for status lines), and no `getByTestId`.

A role query that fails usually means the screen has an accessibility defect, which is the point.
Playwright says the same for the journey: user-facing locators over CSS or XPath, web-first
assertions that wait (`await expect(locator).toBeVisible()`), never
`expect(await locator.isVisible()).toBe(true)` (**verified**).

## Playwright journeys

- One journey per consequential workflow, run against the production build.
- `e2e/` compiles with the DOM library (`tsconfig.e2e.json`), because callbacks such as
  `locator.evaluate((element) => element.tagName)` run in the page; the scripts' Node config has no
  DOM, so a browser global used in `scripts/` still fails to compile.
- Each test owns its storage and data; mock third parties through the Network API (**verified**).
  Mocking trades away some real-world fidelity, so mock only what you don't own.
- `retries: 0` and one worker are deliberate here: with one journey, a retry hides a flaky test
  instead of showing it. Add retries and sharding only with a measured flake or a run longer than a
  few minutes (**opinion**; no verified flakiness-rate data).
- Sharding: read Playwright's sharding and `merge-reports` docs before adding it, especially how
  snapshots behave across shards. Not verified here.

## Properties and model-based tests (fast-check)

- fast-check's model-based API runs commands against a model and the real system, with a `check`
  precondition and throwing assertions (**verified**).
- For reducers, `decide`/`evolve` plus `replay` is already a small state machine; properties on
  replay laws are cheaper than a full command model. Add a command model when state depends on
  long command sequences (like the simulation does for two clients).
- Properties missed a classic boundary bug in this repo; the spec table caught it. Enumerate
  boundaries, don't hope sampling finds them ([deeper-verification.md](deeper-verification.md)).
- Keep the model simpler than the implementation, not a copy of it (**opinion**; the claim that
  fast-check's docs say so was refuted 0-3).

## Mutation testing (Stryker)

- Incremental mode reuses results when the killing test and the mutated code are unchanged, and
  still writes a full report (**verified**). One example reused 94% of results; no timing was given.
- It does **not** notice changes to dev dependencies, environment variables, snapshots or other
  files outside the mutated and test files, nor test changes for static mutants (**verified**). So a
  cached result can be stale: CI's `mutants-full` job runs `pnpm mutants --force` after each
  merge and weekly; start it by hand (`workflow_dispatch`) after changing the toolchain.
- A changed test helper is a common way to get a stale result: when a helper the killing test calls
  changes (a builder in `src/testing/`, or a shared function such as a `submitForm` that starts
  clearing fields), the cached "killed" is reused locally while CI's per-PR `mutants` run, which
  starts without the cache, finds the survivor. In a test drive that turned a local 100% into a
  red PR at 99.84%. After changing a helper, run `pnpm mutants --force` before opening the PR. The break
  threshold is 100%: a mutant that can't be killed gets a `// Stryker disable next-line
  <mutator>: <reason>` comment, never a lower threshold.
- Equivalent mutants (changes that don't alter behavior) can't be killed. No verified rate for
  TypeScript; treat a survivor as "read it", not "write a test" (**opinion**).

### Equivalent mutants: the common shapes and the accepted wording

Before disabling, try once to kill it: a boundary value, the other branch's input, or a test that
observes the result instead of the call. Don't restructure working code only to satisfy Stryker;
if the mutant really can't change behavior, disable that one line and say why. The comment names
the mutator and the reason a reader can check, in this form:

```ts
// Stryker disable next-line ConditionalExpression: <why no input can tell the two versions apart>
```

Put the comment on its own line directly above the line that holds the mutant. Placed between two
calls of a method chain (after `.filter(...)`, before `.sort(...)`), it did not apply in a test
drive; extract the callback into a named function and put the comment above the line in it.

Shapes that come up again and again in this code (examples are in `src/`, search for
`Stryker disable`):

| Shape | Why the mutant survives | Usual reason text |
|---|---|---|
| A guard made redundant by a later comparison: `state.kind === "held" && state.until <= now` where only `held` has `until` | on any other variant `undefined <= now` is already `false`, so dropping the kind check changes nothing | "only `held` has `until`, so the comparison alone already excludes the other states" |
| The default branch of an exhaustive `switch` | the compiler proves it unreachable; a test would need an `as` assertion | "unreachable while the types hold; the compiler proves the switch exhaustive" |
| An initial value that is always replaced before it is read | no observable state ever holds it | "never read; the first load always replaces it" |
| A stand-in literal that only has to differ from valid input | any other literal fails the same check | "any non-digit stand-in fails the digits test the same way" |
| React cleanup or dependency arrays where the library already guarantees the effect | the hook stops or keeps the actor itself | "`useActorRef` keeps one actor for the component's life" |
| Optional chaining on a ref that is always attached when the code runs: `buttonRef.current?.focus()` in an event handler | the `OptionalChaining` mutant (`?.` to `.`) behaves the same, because React attaches the ref on mount, before any handler can fire | "the ref is attached on mount, before any handler can run" |

Tighten the code rather than disable when a shape hides a real gap: if two checks are both needed
for the reader, prefer a type that makes the redundant one unnecessary (a union narrowed once)
over a comment. Prefer `disable next-line`; a block disable ends with `// Stryker restore` right
after the lines it covers.
- The TypeScript checker groups mutants since Stryker 6.4, up to 50% faster with 99.1% accuracy on
  Stryker's own code (**verified**, self-reported).

## Visual regression and Storybook: deferred, with rules

Left out on purpose (see [deeper-verification.md](deeper-verification.md)). When they come in:

- **Pinned environment.** Generate and compare baselines in one pinned container
  (`mcr.microsoft.com/playwright`, same version as `@playwright/test`); a macOS baseline fails on
  Linux. Vitest's own guide says the same about screenshot tests across environments (**search**).
- **Baselines are human-approved.** An agent never approves its own new baseline
  (`e2e/**/*-snapshots/` is deny-listed and owned in CODEOWNERS).
- **Noise.** One observational study found visual-regression PRs drew 10 versus 1 median review
  comments (4.5 versus 1.2 days to resolve); screenshots are a regression sensor, not an intent
  oracle. Screenshot only stable, high-value screens.
- **Hosted services vs containers:** no neutral comparison found. Choose on cost and who owns the
  baselines, not on evidence.
- **Storybook** via `@storybook/addon-vitest` turns stories into Vitest tests in Browser Mode
  (**search**). There is no evidence on its maintenance cost. Revisit when there is a design system
  whose states people need to see; stories are a second copy of component setup until then.

## What LLM-written tests get wrong

Evidence is thin: no study covers frontend tests. These are the failure modes with some support, and
the review checklist they imply.

| Failure | Evidence | Check |
|---|---|---|
| Current behavior becomes the oracle; failing tests are discarded, so bugs get locked in | One Python preprint: generators discarded 470 and 400 bug-revealing tests on 287 buggy submissions (**verified**, single study) | A failing test is information. Never delete or weaken one to pass; a bug fix starts with a failing test |
| Tests recompute the expected value with the code's own logic | Microsoft agent guideline; practitioner observation (**opinion**) | Expected values come from the spec, the contract or a literal |
| Many asserts in one test (Assertion Roulette), weak or wrong assertions | Java studies: 23.8–61.3% of LLM tests; incorrect assertions over 85% of failures in some benchmarks (**search**) | One behavior per test; assert outcomes, not that an element exists |
| Coverage doesn't predict fault detection | 2026 Python study: LLM tests given retrieval context caught faults in 69% of cases vs 17.2% for general human-written tests, at near-equal coverage (arXiv 2606.08588; **search**) | Use Stryker, not coverage, to judge test strength |
| Assertions that cannot fail (`expect(x).toBe(x)`) | Microsoft agent guideline M-TAUTOLOGICAL-TESTS (**opinion**, guideline) | tidy refuses them in every test file |
| Mocks where none are needed | Agents add mocks in 36% of test-changing commits vs 26% for humans (Hora and Robbes, MSR 2026, correlational) | tidy refuses test doubles in `src/domain` tests |
| Flaky waits and sleeps | No LLM-specific study; Playwright guidance (**verified**) | Web-first assertions; no fixed timeouts |

## Sources

See [sources.md](sources.md#testing). The full research report is
`research/2026-12-02-ts-07-testing` in the homelab docs.
