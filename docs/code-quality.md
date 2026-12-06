# Code quality

**Status:** every rule marked *enforced* below fails `pnpm gate`. The rest is review guidance.

The best-supported practice is the same in every language: an explicit lint set gated in CI; strict
typing with the escape hatches banned; meaning carried in types rather than primitives and flags;
suppressions that state a reason and fail when stale; and stale or obvious comments treated as
defects. Studies of AI-written code agree that agents mostly add **maintainability debt** (about 89%
of the issues they introduce are code smells, not bugs), and that about a fifth of it survives. The
gates below are aimed at exactly that debt. Size and complexity limits are conventions, not
evidence: they are prompts to look, not laws.

## Naming

| Thing | Rule | Example | Enforced |
|---|---|---|---|
| Components | PascalCase functions, one exported component per file, file named after it | `CloseAccount.tsx` | naming-convention (functions may be PascalCase) |
| Other functions, variables, parameters | camelCase | `balanceOf`, `parseAmountInput` | naming-convention |
| Types | PascalCase, no `I` or `T` prefixes | `LedgerEvent`, `StoreError` | naming-convention (a custom `^[IT][A-Z]` regex on interfaces and type aliases) |
| String unions, not `enum` | `"open" \| "closed"` | `AccountStatus` | `erasableSyntaxOnly` (an `enum` does not compile) |
| Module constants | UPPER_CASE with a doc comment | `MAX_AMOUNT_UNITS` | naming-convention + tidy |
| Booleans | a verb prefix: `is`, `has`, `can`, `should`, `did`, `will`, `was` | `isConfirming`, `isFirstAttempt` | naming-convention (type-aware `types: ["boolean"]`) |
| Event handler props | `on` + what happened | `onConfirm`, `onMove` | review |
| Hooks | `use` + noun | `useSelector` | react-hooks rules-of-hooks |
| Discriminants | `kind` for variants, `code` for errors, lower-case kebab or camel strings | `{ kind: "open" }`, `"insufficient-funds"` | review |
| Non-component files | kebab-case | `close-dialog.ts` | review |
| Object keys | camelCase, UPPER_CASE or snake_case; any format when the key needs quotes | `{ commandId }`, `{ "Bin id": "B-1" }` | naming-convention |

**On-screen labels as keys (tests too).** The object-key rule applies in tests and `e2e/`, so a
table of form fields keyed by their labels fails when a label is one capitalised word:
`{ Order: "o-1" }` is refused, while `{ "Bin id": "B-1" }` passes because it needs quotes. Don't
loosen the rule for tests; write such a table as tuples, which also keeps the order the form shows:
`const fields: [label: string, value: string][] = [["Order", "o-1"], ["Bin id", "B-1"]]`, then
`for (const [label, value] of fields)`.

**What the lint can and cannot do.** Verified against the tool docs (2026-12-02):

- `@typescript-eslint/naming-convention` is feature frozen (bug fixes and new TypeScript versions
  only), so a policy it can't express needs another plugin, not a new option.
- Its defaults apply only when no options are given. This repo sets its own options, so
  `typeLike: PascalCase` and the rest are restated in `eslint.config.js`.
- Boolean prefixes need `types: ["boolean"]`, which needs type-aware linting. That is why the rule is
  limited to variables and parameters here: a boolean property (`isOpen` on an object type) is a
  review item. A prefix is trimmed before the format check, which is
  why the boolean entry allows `PascalCase`.
- `eslint-plugin-unicorn`'s `consistent-boolean-name` is a name-only alternative (its prefix list
  adds `are`, `have`, `does`, `were`, `requires`). Not adopted: a new dependency, and the typed rule
  already covers the same names.

**Opinion, not evidence.** No study compares these conventions; they are style choices that keep
agent-written code consistent. `onX` for props and `handleX` for the function that implements them
is the usual React convention (the repo inlines handlers, so it rarely arises). Union literals
(`"open" | "closed"`) over `enum` follow the TypeScript handbook's "you may not need an enum"; Google's
style guide keeps plain enums, so the sources disagree. `interface` vs `type` is a coin flip (Google
picks interface for object shapes); the repo uses `type` everywhere and has no `enum` or
`interface`. Component and hook file names, `eslint-plugin-react`'s `jsx-handler-names` and
`unicorn/filename-case` were **not verified**: the file rows above stay review items.

**Weasel words.** Avoid names that say nothing: `Manager`, `Service`, `Helper`, `Util`, `Data`,
`Info`, `handleStuff`. Name the job: `createEventStore`, not `StorageManager`. At most two or three
short words.

## Lint presets and why

| Preset or rule | Why |
|---|---|
| `typescript-eslint` **`strictTypeChecked`**, version pinned exactly | The maintainers' most complete preset; it includes the type-aware `no-unsafe-*` rules. `noImplicitAny` alone lets `any` in through `JSON.parse`, `Response.json()` and `Function`, and `any` spreads to everything derived from it. The strict presets change in minor releases, so a bump is a reviewed PR. |
| `consistent-type-assertions: never` | `as` is how an agent silences a type error. Brands use type guards instead. `as const` is still allowed. |
| `switch-exhaustiveness-check` with `considerDefaultExhaustiveForUnions: false` | A `default` must not stand in for a missing case. |
| `explicit-module-boundary-types` | Exported functions state their types, so a change in the body can't change the interface silently. |
| `eslint-plugin-react-hooks` **v7 recommended** | rules-of-hooks and exhaustive-deps, plus the compiler-derived rules such as `set-state-in-effect` (synchronous setState in an Effect body, which forces a second render); the full list is [under the smells table](#the-react-hooks-preset). react.dev says they work without React Compiler installed. No study or issue data shows which of these mistakes agents make most (two research passes found only anecdotes), and no source maps agent mistakes to specific rules, so the table below is this template's reading of the rules, ordered by cost, not frequency. |
| `linterOptions.reportUnusedDisableDirectives: "error"` | A suppression that no longer suppresses anything fails. |
| `max-lines-per-function` 70, `max-params` 4, `max-depth` 3, `complexity` 12 | Prompts to split, not evidence-backed numbers (see [Size limits](#size-limits)). ESLint's own defaults, used only once a rule is enabled, are `complexity` 20 and `max-lines-per-function` 50: complexity 12 is stricter, 70 lines is looser. Tests are exempt from the length limit. |
| `no-console`, `eqeqeq`, `no-param-reassign` | Cheap, uncontroversial. |
| dependency-cruiser, knip, typos, prettier | Layers, dead code and unused dependencies, spelling, formatting. |

ESLint over Biome or oxlint, checked 2026-12-02 against their docs ([report](https://ok.home.velaai.app/#/research/2026-12-02-ts-01-smells-to-rules)):

| | ESLint | Biome | Oxlint |
|---|---|---|---|
| Function length and complexity | opt-in rules (defaults 50 and 20) | `noExcessiveLinesPerFunction` opt-in, default 50; counts lines differently from ESLint | off by default (about 111 of 886 rules on) |
| Compiler-derived react-hooks rules | all of v7 | none | a port of Rules of Hooks only, no parity claim |
| Type-aware `no-unsafe-*` | yes | not verified | not verified |
| Speed | the slow one | not verified | vendor claim: 50 to 100 times faster; no method published |
| Hybrid | n/a | not verified | Oxlint first, then ESLint with `eslint-plugin-oxlint` turning off the overlap; ESLint still runs for the rest |

The two rules that matter most here (compiler-derived hooks rules and the full `no-unsafe-*` set)
only run in ESLint, so ESLint stays the one linter. The whole lint takes a few seconds on this
template, so speed is not the constraint. Revisit a hybrid when lint time starts to matter and
Oxlint's JS plugin support leaves alpha.

## The typing policy

- **No `any`.** Not written, not inferred, not flowing through. Untyped data enters as `unknown`.
- **Parse at boundaries.** Stored history, user input, URL parameters, messages and API responses
  are parsed with Zod (`safeParse`) into domain types in `src/app/codec.ts`. Every malformed shape
  has a rejection test. Generated or declared types alone never validate data.
- **Branded types** for ids, money and anything with a range or format, made only by smart
  constructors. A brand costs nothing at runtime (the type is erased; only the validating
  constructor runs) and validates nothing: it prevents mix-ups, not malicious casts, since `as`
  would mint one for free. That is why `as` is banned. Zod, Valibot, Effect Schema and ArkType have
  brand operators; the template's hand-written guards keep the domain free of imports.
- **Discriminated unions** for states, commands, events, outcomes and errors, with exhaustive
  `switch` and a `never` check.
- **Schemas speak Standard Schema.** Zod 3.24+, Valibot 1.0+ and ArkType 2.0+ all implement it, so
  code that consumes a schema should accept the `~standard` interface rather than Zod types; the
  validator can then change without touching callers. Standard Schema leaves out error formatting
  and JSON Schema (a separate Standard JSON Schema spec covers that; Zod 4 and ArkType implement it
  natively, Valibot needs an adapter). Zod 4 stays: no verified evidence ranks the libraries on
  speed, and size (Valibot ~2 kB, Zod 4 ~14 kB gzipped) is secondary for small payloads.
- **`as` and `!` are both banned.** `consistent-type-assertions: never` bans `as` (not `as const`);
  `no-non-null-assertion` is in `strictTypeChecked`. `no-unsafe-type-assertion` would add nothing
  on top.
- **`expect.any(String)` inside `toEqual` fails lint:** the matcher's type is `any`, so
  `no-unsafe-assignment` flags it as a property value, and `as` is banned. Check the field on its
  own and replace it before comparing: `expect(event.id).toMatch(/^\d+$/)`, then
  `expect({ ...event, id: "id" }).toEqual({ id: "id", ... })`.
- **A submit handler takes `SubmitEvent`, not `FormEvent`.** React 19's types mark `FormEvent` and
  `FormEventHandler` `@deprecated` (the event doesn't exist), so `no-deprecated` fails a handler
  pulled out of the JSX; type it `(event: SubmitEvent<HTMLFormElement>)` with `SubmitEvent`
  imported from `react`, or keep it inline, where the type is inferred.
- **Do not set `allowDefaultCaseForExhaustiveSwitch: false`.** It would flag the `default:` that
  holds the `never` check.
- **`bigint` for amounts and counters** that may exceed 2^53 − 1; decimal strings on the wire.
- **`readonly`** on every domain type and array. No rule enforces this well:
  `prefer-readonly-parameter-types` is the strict one for parameters, but tried on `src/domain` it
  flagged every parameter of branded or union type (13 errors on code that is already readonly), so
  it is not enabled. `prefer-readonly` only covers private class members. Review item.
- **Generated clients carry types, not proof.** openapi-typescript emits types only; Hey API and
  Orval can also generate Zod schemas. Parse every response through a schema anyway (opinion,
  based on the "types alone never validate" rule above). Orval's default fetch client returns 4xx
  and 5xx bodies instead of throwing, so check the status before trusting a body.
- **`JSON.parse` rounds integers above 2^53 − 1 silently** (11344663589394136015 becomes
  11344663589394135000). `lossless-json` keeps the digits (`parseNumberAndBigInt`); this template
  avoids the problem by sending amounts as decimal strings.
- **Stricter than strict:** `noUncheckedIndexedAccess` (index reads may be `undefined`),
  `exactOptionalPropertyTypes` (optional is not the same as `undefined`), `noImplicitOverride`,
  `noFallthroughCasesInSwitch`, `noImplicitReturns`, `noPropertyAccessFromIndexSignature`.
- **`@ts-expect-error` with a description**, never `@ts-ignore` or `@ts-nocheck` (tidy refuses
  them). It fails as soon as the error it expects goes away.

## React smells and the rule that catches each

| Smell | What to do instead | Caught by |
|---|---|---|
| Derived state stored in state and synced by an Effect | compute it during render | react-hooks `set-state-in-effect` |
| setState during render | move it to an event handler | react-hooks `set-state-in-render` |
| Reading or writing a ref during render | read refs in handlers and Effects | react-hooks `refs` |
| Mutating props or state | create new values | react-hooks `immutability` |
| Impure render (randomness, time) | pass values in, or compute in handlers | react-hooks `purity`, `globals` |
| Component defined inside a component | define it at module level | react-hooks `static-components` |
| Missing or extra Effect dependencies | fix the dependencies, or remove the Effect | react-hooks `exhaustive-deps` |
| Sending a command from an Effect watching a flag | send it in the event handler | review + "You Might Not Need an Effect" |
| Fetching in an Effect with no cancellation (a race when the input changes; a LogRocket case shows an agent writing it) | a cache library, `use()` with a Promise, or an `AbortController` in the cleanup | `no-floating-promises` catches only the unawaited call; the race is review |
| An Effect that only tells a parent something happened | call the parent's callback in the handler | review |
| Resetting state with an Effect when the identity changes | give the component a `key` | review |
| A callback prop in an Effect's dependencies that restarts a subscription | `useEffectEvent` (see `CloseAccount.tsx`) | react-hooks `exhaustive-deps` (it checks Effect Event use) |
| `useMemo`, `useCallback` or `React.memo` added by habit | leave them out until measured; with React Compiler installed, leave manual memoization as is | react-hooks `preserve-manual-memoization`, `use-memo` (compiler installed or not) |
| Calling `useOptimistic`'s setter outside an Action or during render | call it inside the Action or Transition | runtime error; test it |
| Two copies of the same state kept in sync | lift it up, or derive one from the other | review |
| Boolean prop explosion (`isOpen`, `isClosing`, `isClosed`) | one union or a state machine | review; `close-dialog.ts` is the example |
| God component | split by responsibility; the 70-line function limit is the prompt | `max-lines-per-function` |
| Querying by test id or class in tests | query by role and accessible name | review; the example tests show it |
| Floating promises in handlers | `await` or `void` deliberately | `no-floating-promises`, `no-misused-promises` |

### The react-hooks preset

The react-hooks `recommended` preset (7.1.1) sets `rules-of-hooks`, `static-components`, `use-memo`,
`preserve-manual-memoization`, `immutability`, `globals`, `refs`, `set-state-in-effect`,
`error-boundaries`, `purity`, `set-state-in-render`, `config` and `gating` to error, and
`exhaustive-deps`, `incompatible-library` and `unsupported-syntax` to warn. The gate runs with
`--max-warnings 0`, so the warnings fail too.

**No verified rule** for prop drilling, boolean prop explosion, context overuse, or a god component
that is large but not long. Those stay review items. No source measured a false-positive rate for
any rule above; the react-hooks rules come from the React team's compiler analysis and are
documented as errors, but how often they misfire is unknown.

## Agent smells

What agents add most often, and which check sees it. **Evidence is thin**: the one measured
TypeScript result is that agents added `any` about 9 times as often as humans (545 agent vs 269
human PRs, one preprint, arXiv 2602.17955; Cursor and Codex worst, Copilot net-removed it).
Duplication and churn studies are Python-only or measure no TS or React smell: agent PRs showed
lower retention and higher churn (arXiv 2604.00917), and 1,210 merged agent bug-fix PRs in 206
Python repositories had no human baseline and tested no linter or rules file (arXiv 2601.20109). The
React smells below are documented only as anecdotes. **No study shows that any gate here reduces
agent defects**; the gates are aimed at the debt agents are known to add. Full run:
`research/2026-12-02-ts-09-agent-smells` in the docs stack.

| Smell | Why it hurts | Caught by | Lint misses it? |
|---|---|---|---|
| `any`, unsafe casts, non-null `!` | the measured one; silences the type checker | `strictTypeChecked`, `consistent-type-assertions: never` | no |
| Commented-out code | AI tools copy defective commented-out code into new code (FSE 2026, "Comment Traps") | tidy | no |
| Comments that narrate the change ("added", "now uses", "previously") | history rots; it belongs in the commit | tidy (openings), review | partly |
| Unexplained suppressions | silence a check instead of fixing the cause | lint + tidy | no |
| Dead exports, files and dependencies | grow the surface agents read and imitate | knip | yes (per-file lint cannot see it) |
| Dead code inside a function | clutter | `noUnusedLocals`, `noUnusedParameters` | no |
| Derived state mirrored by an Effect | extra renders, drift | react-hooks `set-state-in-effect` (narrow: exempts some patterns) | partly |
| Fetch in an Effect with no cleanup | a slow old response overwrites a new one | nothing in the gate; fetch through the store, not in an Effect; review | **yes** |
| No loading, error or empty state | the screen shows a blank or wrong thing | nothing static; a test or journey must render each state | **yes** |
| Duplicated components and rules | the same rule in two places drifts apart; cloned lines rose as assistants spread (vendor data) | review; see [Duplication](#duplication) | **yes** |
| Over-broad props and options objects "for flexibility" | untested combinations | `exactOptionalPropertyTypes` makes each one explicit; review | **yes** |
| Accessibility gaps | not verified for agents; axe finds a subset only | axe in `pnpm e2e`; role and name queries in tests | **yes** |
| Tautological or weak tests | a test that recomputes the expected value with the code's own logic proves nothing; coverage cannot see it (guideline M-TAUTOLOGICAL-TESTS) | tidy refuses assertions that cannot fail (`expect(x).toBe(x)`, `expect(true)…`); Stryker on `src/domain`; tests assert outcomes written from the spec (`spec-table.test.ts` reads the table, not the code) | partly |
| Mocks in tests of the pure core | agents add mocks in 36% of test-changing commits vs 26% for humans (Hora and Robbes, MSR 2026, correlational, no fault detection measured); the core needs none | tidy refuses `vi.mock`, `vi.fn`, `vi.spyOn`, `vi.stubGlobal` in `src/domain` tests | no |
| Docs that narrate the design journey ("first we tried X, then…") | readers need the end state | review | **yes** |
| Weasel-word names (`Manager`, `Helper`, `Data`) | say nothing about the job | review | **yes** |
| "Verified in the browser" in a PR description | not evidence | only the journey's result counts | n/a |

**What lint cannot see** needs a different check: whole-project dead code and dependencies (knip),
test strength (Stryker, with project-wide feedback; per-test feedback did not help in the one
unreviewed thesis found), runtime states and accessibility (journey tests with axe), spec drift (the
spec-evidence gate). Stryker's mutation score is a stronger signal than line coverage in that thesis
(20 npm libraries, one model); it is not peer reviewed.

**Opinion, not evidence:** that these particular gates reduce agent defects; the exact smell list
(only `any` is measured); and rule files. The one controlled test of a rules file (arXiv 2604.11088:
Claude Code, 58 SWE-bench Verified tasks): every rule set beat no rules by 6.9–13.8 points, but no
rule set beat another significantly (p = 0.697), so the study can't rank curated against random
rules; removing "don't refactor unrelated code" cost about 20 points (p = .016). It measured task
success, not quality. Keep AGENTS.md short and put the rule in a gate whenever a gate can hold it.

## Duplication

**Status: not enforced.** No clone detector runs in the gate. The evidence is thin, so this is
review guidance plus a measured option.

- **Evidence.** One study of one Python repository (crewAI, 617 agent and human pull requests, a
  preprint, arXiv 2601.21276) found agent changes carry 1.87 times the semantic redundancy (new
  functions similar to existing ones, by embedding similarity) of human changes, while size and
  cyclomatic complexity looked the same. So size and complexity limits do not catch it. No study
  tests whether lint, boundary, knip or clone detectors reduce it; GitClear's rise in cloned lines
  is vendor data.
- **Measured here (2026-12-02).** `jscpd@5.4.3 src --min-tokens 50 --min-lines 5`, tests excluded:
  0 clones in 5,476 tokens, scan time 41 ms. It would cost a new dev dependency, which needs the
  owner's approval (AGENTS.md).
- **If approved**, add it as a **non-blocking** step first (report only, `--threshold 100`), exclude
  `*.test.ts(x)`, and tighten `--threshold` only after a month of results. Token-based clone
  detectors find copies; the study's authors argue (they did not show) that they miss the same
  logic written differently, which is what the study measured. JSX false-positive rates and
  sensible thresholds are untested: this template has only four `.tsx` files.
- **Until then**, reviewers ask of every new helper: does a function for this already exist?
  Agents should search `src/` before adding one.

## Dead code

knip runs in default mode (`pnpm gate`, about 3 s). Fix configuration hints before anything else;
avoid broad `ignore` patterns (they hide reports, not analysis). Do not switch to `--production`:
it reports exports that only tests use as unused. Any `knip.json` entry needs a narrow pattern and
a reason.

## Comments

**No comment by default.** A comment is for the local, non-obvious reason the code can't express:
a constraint from outside (`Web Storage has no compare-and-set`), a trap (`a JSON number above
2^53 − 1 loses precision before any parser sees it`). Every other kind of "why" has a home that is
checked or versioned:

| Kind of "why" | Its home |
|---|---|
| What the system must do | `specs/`, `contracts/`, workflow models |
| Why the architecture is this shape | `docs/adr/` |
| Why this change was made | the commit message and the PR |
| What a value means | its name and its type |
| What a function promises | its type, and a one-line `/** */` on exported functions when the name isn't enough |
| That it works | the tests |

Rules:

- Describe the end state, never the history.
- Never keep two values in sync with a comment ("same as X"); give the value one home and import it.
- A comment that contradicts the code is worse than none. GPT-4 wrote an inaccurate statement in
  about one in five generated comments in one study, so treat agent-written comments as suspect.
- Use `/** */` for what users of the code need, and `//` for implementation notes. TypeScript types
  make JSDoc `{type}` annotations redundant; `@param` and `@returns` only when they add something.
- TSDoc is a Microsoft proposal, not a ratified standard. Its linting (`eslint-plugin-tsdoc`) and
  API Extractor matter for a published library. This template publishes no API, so neither is
  installed. Add them if a package is ever published.
- Evidence is thin. The studies found are Java and Python: a stale-comment detector (CoCC) reached
  about 92% precision and 79% recall on 22 Java projects; 28.9% of the 1,000 most-starred GitHub
  projects had an outdated code reference in README or wiki docs. Nothing verified covers JS/TS,
  AI-written comments there, or whether docs on internal code pay off. Google's guide says to
  document everything; this repo says no comment by default. That is a chosen position, not a
  measured one.
- Every module-level UPPER_CASE constant gets a `/** */` saying what it is and why it has that value
  (tidy enforces this).

## Size limits

Files at most 400 lines (tidy), functions at most 70 lines (ESLint), at most 4 parameters, nesting
at most 3, complexity at most 12.

**None of these numbers has evidence behind it:** they are conventions, and no study supports a
particular number. ESLint's own defaults (`complexity` 20,
`max-lines-per-function` 50) are justified by style-guide convention, and its docs say to turn
`complexity` off if you cannot justify a limit. Sonar's 15 and McCabe's 10 are conventions too. The
one empirical result found (a mostly Java replication) says larger, more complex files are *more
likely to contain a defect*, strongest for size. That supports "flag size and complexity as prompts
to look". It does not support any particular number, and no study covers JavaScript or React.

Cognitive complexity (`eslint-plugin-sonarjs`'s `cognitive-complexity`, S3776, in its recommended
config) is another option; its docs give no threshold evidence or false-positive data, and it would
be a new dependency, so it is not installed.

So keep the limits configurable, treat a hit as a reason to look, and when one is exceeded for a
good reason, the suppression says the reason. Do not tighten or loosen them without data from this
repository, such as how often agents have to suppress each one.

## Component design and refactoring

**Evidence level.** Verified by a 3-vote check: what Ousterhout and Martin each say, that
`ts-morph` is type-aware and `jscodeshift` is not, and that codemods break on real-world variation.
Everything else here is practitioner opinion (blogs, agent-skill rule sets) and is marked so.
Nothing verified covers Stryker on changed code, characterization tests, Server Components,
container/presentational after hooks, module size, or what agents get wrong when refactoring React.
A claim that agents break prop APIs or produce god components was *refuted*, not confirmed, in the
checks: do not cite it as fact.

**Size: judge the interface, not the line count.** Ousterhout (*A Philosophy of Software Design*)
calls 2 to 4 line methods shallow and entangled, and wants a lot of function behind a simple
interface. Martin says *Clean Code* sets no absolute limits and would still err toward splitting.
The dispute is partly whether the numbers are rules or illustrations. So the 70-line and 400-line
limits stay prompts to look. A split is good when each part has a name and a small interface; it is
bad when the parts only pass state to each other. (Mapping this to components and hooks is our
inference.)

**Composition over configuration (opinion).** Several independent rule sets agree: a boolean prop
that changes behavior doubles the states; past 3 or 4 of them, use a union, explicit variant
components, `children` or a compound component. Use a render prop only when the parent must pass
runtime data into the slot. The numbers are heuristics.

**Hooks (opinion).** A custom hook carries a domain job with a purpose name (`useCloseDialog`).
A hook extracted only to move lines out of a component is a shallow wrapper: leave it inline.
A claim that extraction always hides detail was refuted.

**Safe refactoring (verified where marked).**

- Type-aware tools beat syntax-only ones. `ts-morph` wraps the TypeScript type checker and can
  rename a symbol across the project; `jscodeshift` and `recast` see syntax only (verified).
- A codemod fails on styles, import aliases and unexpected shapes. Where it is unsure, it leaves a
  `TODO` at the call site and a human or the gate decides (verified).
- A split component plus extracted hook still shipped type mismatches in one case study (a prop
  named `videos` read as `comments`, number ids against string ids). Type-check and test after
  every step (verified, single study).
- Test-first codemods and characterization tests are sound practice, but the "test-first" claim
  split 1-2 and is opinion here. This template's way: the existing tests and `pnpm mutants` on the
  changed files are the safety net, and the PR says **equivalence** (see AGENTS.md).
