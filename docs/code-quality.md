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
| Types | PascalCase, no `I` or `T` prefixes | `LedgerEvent`, `StoreError` | naming-convention |
| Module constants | UPPER_CASE with a doc comment | `MAX_AMOUNT_UNITS` | naming-convention + tidy |
| Booleans | a verb prefix: `is`, `has`, `can`, `should`, `did`, `will`, `was` | `isConfirming`, `isFirstAttempt` | naming-convention (type-aware `types: ["boolean"]`) |
| Event handler props | `on` + what happened | `onConfirm`, `onMove` | review |
| Hooks | `use` + noun | `useSelector` | react-hooks rules-of-hooks |
| Discriminants | `kind` for variants, `code` for errors, lower-case kebab or camel strings | `{ kind: "open" }`, `"insufficient-funds"` | review |
| Non-component files | kebab-case | `close-dialog.ts` | review |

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
| `eslint-plugin-react-hooks` **v7 recommended** | rules-of-hooks and exhaustive-deps, plus the compiler-derived rules: `set-state-in-effect` (derived state via an Effect), `set-state-in-render`, `refs`, `purity`, `immutability`, `globals`, `static-components`. They work without React Compiler installed. |
| `linterOptions.reportUnusedDisableDirectives: "error"` | A suppression that no longer suppresses anything fails. |
| `max-lines-per-function` 70, `max-params` 4, `max-depth` 3, `complexity` 12 | Prompts to split, not evidence-backed numbers. Tests are exempt from the length limit. |
| `no-console`, `eqeqeq`, `no-param-reassign` | Cheap, uncontroversial. |
| dependency-cruiser, knip, typos, prettier | Layers, dead code and unused dependencies, spelling, formatting. |

ESLint over Biome or oxlint: they are faster, but at the time of writing they do not carry the
compiler-derived React hooks rules or the full type-aware `no-unsafe-*` set, which are the two most
valuable checks here. The whole lint runs in about 2 seconds on this template.

## The typing policy

- **No `any`.** Not written, not inferred, not flowing through. Untyped data enters as `unknown`.
- **Parse at boundaries.** Stored history, user input, URL parameters, messages and API responses
  are parsed with Zod (`safeParse`) into domain types in `src/app/codec.ts`. Every malformed shape
  has a rejection test. Generated or declared types alone never validate data.
- **Branded types** for ids, money and anything with a range or format, made only by smart
  constructors. Brands prevent mix-ups, not malicious casts; that is why `as` is banned.
- **Discriminated unions** for states, commands, events, outcomes and errors, with exhaustive
  `switch` and a `never` check.
- **`bigint` for amounts and counters** that may exceed 2^53 − 1; decimal strings on the wire.
- **`readonly`** on every domain type and array.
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
| Two copies of the same state kept in sync | lift it up, or derive one from the other | review |
| Boolean prop explosion (`isOpen`, `isClosing`, `isClosed`) | one union or a state machine | review; `close-dialog.ts` is the example |
| God component | split by responsibility; the 70-line function limit is the prompt | `max-lines-per-function` |
| Querying by test id or class in tests | query by role and accessible name | review; the example tests show it |
| Floating promises in handlers | `await` or `void` deliberately | `no-floating-promises`, `no-misused-promises` |

## Agent smells

What agents add most often, and which check sees it. **Evidence is thin**: the one measured TypeScript
result is that agents added `any` about 9 times as often as humans (545 agent vs 269 human PRs, one
preprint, arXiv 2602.17955; Cursor and Codex worst, Copilot net-removed it). Duplication and churn
studies are Python-only or measure no TS or React smell. The React smells below are documented only as
anecdotes. **No study shows that any gate here reduces agent defects**; the gates are aimed at the
debt agents are known to add. Full run: `research/2026-12-02-ts-09-agent-smells` in the docs stack.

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
| Duplicated components and rules | the same rule in two places drifts apart; cloned lines rose as assistants spread (vendor data) | review; add jscpd if it becomes a pattern | **yes** |
| Over-broad props and options objects "for flexibility" | untested combinations | `exactOptionalPropertyTypes` makes each one explicit; review | **yes** |
| Accessibility gaps | not verified for agents; axe finds a subset only | axe in `pnpm e2e`; role and name queries in tests | **yes** |
| Tautological or weak tests | a test that recomputes the expected value with the code's own logic proves nothing; coverage cannot see it | Stryker on `src/domain`; tests assert outcomes written from the spec (`spec-table.test.ts` reads the table, not the code) | **yes** |
| Docs that narrate the design journey ("first we tried X, then…") | readers need the end state | review | **yes** |
| Weasel-word names (`Manager`, `Helper`, `Data`) | say nothing about the job | review | **yes** |
| "Verified in the browser" in a PR description | not evidence | only the journey's result counts | n/a |

**What lint cannot see** needs a different check: whole-project dead code and dependencies (knip),
test strength (Stryker, with project-wide feedback; per-test feedback did not help in the one
unreviewed thesis found), runtime states and accessibility (journey tests with axe), spec drift (the
spec-evidence gate). Stryker's mutation score is a stronger signal than line coverage in that thesis
(20 npm libraries, one model); it is not peer reviewed.

**Opinion, not evidence:** that these particular gates reduce agent defects; the exact smell list
(only `any` is measured); and rule files. The one controlled test of a rules file (Claude Code,
58 SWE-bench tasks) found gains that were not significant, and it measured task success, not quality.
Keep AGENTS.md short and put the rule in a gate whenever a gate can hold it.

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
- Every module-level UPPER_CASE constant gets a `/** */` saying what it is and why it has that value
  (tidy enforces this).

## Size limits

Files at most 400 lines (tidy), functions at most 70 lines (ESLint), at most 4 parameters, nesting
at most 3, complexity at most 12. No source justified a particular number; they are prompts to look.
When one is exceeded for a good reason, the suppression says the reason.
