# Sources

The research behind this template (late 2026). Numbers are as reported by their sources; most
industry figures are self-reported or observational, so treat them as directional.

## Why review must change

- **DORA 2025:** about 90% of developers use AI; adoption correlates with higher throughput but
  lower delivery stability. https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report
- **Faros AI 2026** (vendor, 22,000 developers): under high AI use, median review time +441%,
  incidents per PR +243%. https://www.faros.ai/blog/ai-code-quality-senior-engineer-review-burden
- **CR-Bench-v2** (Nov 2026): the best AI reviewers find about a third of known defects; AI review
  is not a certificate. https://arxiv.org/html/2611.02566

## Teams merging at volume

- **Meta RADAR:** 60.31% of eligible diffs auto-approved (observational). https://arxiv.org/html/2605.30208
- **Lauren Tan, Grok Bot:** 10,926 merges in October 2026, about 0.5% reverted; "turn every
  correction into a deterministic check." https://ai.engineer/talks/O_zcc6Xl12g-all-code-is-slop-except-mine
- **OpenAI harness engineering:** human review optional on one internal codebase; architecture
  enforced by custom linters. https://openai.com/index/harness-engineering
- **Claude Ship:** review, repair, approval and merge are separate roles. https://code.claude.com/docs/en/claude-ship

## Frontend verification

- **Intent mismatch and who supplies the expected result:** the frontend research report behind
  this template (Dec 2026), summarized in [docs/README.md](README.md).
- **XState graph paths** (`xstate/graph`; `@xstate/graph` is deprecated): https://stately.ai/docs/xstate/v5/graph
  · model-based testing, and why path coverage is not rule completeness: https://stately.ai/docs/model-based-testing
- **Testing web applications with state objects** (about 25 state objects, 75 scenarios, bugs in
  caching, back button, permissions): https://cacm.acm.org/practice/testing-web-applications-with-state-objects
- **Visual-regression review load** (10 vs 1 median comments, 4.5 vs 1.2 days; observational):
  https://arxiv.org/html/2608.07020v1
- **fast-check model-based testing:** https://fast-check.dev/docs/advanced/model-based-testing
- **StrykerJS incremental mode:** https://stryker-mutator.io/docs/stryker-js/incremental
- **Playwright visual comparisons:** https://playwright.dev/docs/test-snapshots · **Playwright MCP:**
  https://playwright.dev/docs/getting-started-mcp
- **axe-core:** https://github.com/dequelabs/axe-core · **Lighthouse CI:** https://github.com/GoogleChrome/lighthouse-ci
- **Automated accessibility coverage** (Deque, vendor data, about 2021, WCAG 2.0/2.1):
  https://www.deque.com/automated-accessibility-coverage-report/ · **ACT rule, no keyboard trap:**
  https://www.w3.org/WAI/standards-guidelines/act/rules/80af7b/
- **AI-generated UI accessibility** (small studies, 2024-2025 models):
  https://iris.polito.it/retrieve/handle/11583/3008330/983056 · https://mintviz.usv.ro/publications/2025.W4A.3.pdf
- **Lighthouse variability** (median of 5 is twice as stable as one run):
  https://github.com/GoogleChrome/lighthouse/blob/master/docs/variability.md · **Lab vs field Core Web Vitals:**
  https://web.dev/articles/lab-and-field-data-differences
- **Zod 4** (maintainer benchmarks: string parsing 14.7x faster than Zod 3): https://zod.dev/v4
  · Valibot, the alternative: https://valibot.dev/
- **OpenAPI TypeScript** (types only, no runtime validation): https://openapi-ts.dev/
  · ts-rs serialization caveats: https://github.com/Aleph-Alpha/ts-rs
- **Storybook component tests with Vitest:** https://storybook.js.org/blog/component-test-with-storybook-and-vitest/
  · Vitest browser mode: https://vitest.dev/guide/browser
- **pnpm dependency settings** (`minimumReleaseAge`, build-script policy): https://pnpm.io/settings

## Testing

Used by [testing.md](testing.md); research run of 2026-12-02 (23 of 25 claims confirmed, plus
unverified follow-up searches). Mostly vendor documentation.

- **Vitest:** why Browser Mode https://v3.vitest.dev/guide/browser/why · announcement
  https://github.com/vitest-dev/vitest/discussions/5828 · 4.0 (stable Browser Mode,
  `toMatchScreenshot`) https://vitest.dev/blog/vitest-4 · visual regression guide
  https://vitest.dev/guide/browser/visual-regression-testing
- **Testing Library query priority:** https://testing-library.com/docs/queries/about
- **Storybook Vitest addon:** https://storybook.js.org/docs/writing-tests/integrations/vitest-addon
- **Stryker:** incremental blog https://stryker-mutator.io/blog/announcing-incremental-mode/ ·
  faster TypeScript checking https://stryker-mutator.io/blog/announcing-faster-typescript-checking/
- **Playwright best practices:** https://playwright.dev/docs/best-practices
- **LLM-written tests:** discarded bug-revealing tests (Python) https://arxiv.org/html/2412.14137v1 ·
  test smells https://arxiv.org/abs/2410.10628 · survey https://arxiv.org/html/2511.21382v2 ·
  fault detection vs coverage (Python, 2026) https://arxiv.org/html/2606.08588

## React and TypeScript code quality

- **You Might Not Need an Effect:** https://react.dev/learn/you-might-not-need-an-effect
- **eslint-plugin-react-hooks v7** (compiler-derived rules, no compiler needed): https://react.dev/reference/eslint-plugin-react-hooks
  · `set-state-in-effect`: https://react.dev/reference/eslint-plugin-react-hooks/lints/set-state-in-effect
  · React Compiler 1.0 and memoization: https://react.dev/blog/2025/10/07/react-compiler-1
- **typescript-eslint configs** (`strictTypeChecked`, not semver-stable): https://typescript-eslint.io/users/configs
  · avoiding `any` (why `noImplicitAny` is not enough): https://typescript-eslint.io/blog/avoiding-anys/
  · naming-convention: https://typescript-eslint.io/rules/naming-convention/
- **TSConfig reference:** `noUncheckedIndexedAccess` https://www.typescriptlang.org/tsconfig/noUncheckedIndexedAccess
  · `exactOptionalPropertyTypes` https://www.typescriptlang.org/tsconfig/exactOptionalPropertyTypes.html
- **Parse, don't validate** (Alexis King): https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/
- **dependency-cruiser:** https://github.com/sverweij/dependency-cruiser · **knip:** https://knip.dev
- **ESLint size rules** (defaults 20 and 50, both off until enabled; convention, not a study):
  https://eslint.org/docs/rules/complexity · https://eslint.org/docs/rules/max-lines-per-function
- **Oxlint:** https://oxc.rs/docs/guide/usage/linter · its hooks rule
  https://oxc.rs/docs/guide/usage/linter/rules/react/hooks · **Biome** `noExcessiveLinesPerFunction`:
  https://biomejs.dev/linter/rules/noExcessiveLinesPerFunction
- **eslint-plugin-sonarjs** (cognitive complexity, S3776; no threshold evidence):
  https://github.com/SonarSource/eslint-plugin-sonarjs
- **Size and defects replication** (mostly Java; larger, more complex files are more likely to
  contain a defect): https://arxiv.org/pdf/2103.11442v3
- **Codemods for API refactoring** (one practitioner write-up):
  https://martinfowler.com/articles/codemods-api-refactoring.html
- **Standard Schema** (one `~standard` interface; Zod 3.24+, Valibot 1.0+, ArkType 2.0+):
  https://standardschema.dev · **lossless-json** (keeps integers above 2^53 − 1):
  https://github.com/josdejong/lossless-json
- **Ousterhout vs Martin on comments and function size** (no data settles it):
  https://github.com/johnousterhout/aposd-vs-clean-code

## AI-written code and comments

- **Liu et al.** (302.6k AI commits, 6,299 repos): 89.3% of introduced issues are code smells;
  22.7% survive. https://arxiv.org/abs/2603.28592
- **GitClear** (vendor, correlational): cloned lines rose from 8.3% (2021) to 12.3% (2024).
  https://www.gitclear.com/ai_assistant_code_quality_2025_research
- **Kang et al.:** about one in five LLM-generated comments contained an inaccurate statement.
  https://arxiv.org/abs/2406.14836
- **Comment Traps** (FSE 2026): defective commented-out code gets copied into generated code.
  https://arxiv.org/abs/2512.20334
- **Semantic redundancy** (one Python repository, crewAI, 617 PRs; embedding similarity): agent PRs
  carry 1.87 times the redundancy of human ones; the authors argue, without a benchmark, that
  token clone detectors miss it. https://arxiv.org/html/2601.21276v1
- **`any` in agent PRs** (545 agent vs 269 human TypeScript PRs; regex detector, accuracy 0.74):
  https://arxiv.org/html/2602.17955
- **Agent PR churn** (lower retention, higher churn; no TS or React smell measured):
  https://arxiv.org/html/2604.00917v1
- **Agent bug-fix PRs** (1,210 merged PRs, 206 Python repositories, no human baseline):
  https://arxiv.org/html/2601.20109v1
- **Rules-file experiment** (Claude Code, 58 SWE-bench Verified tasks; no rule set beat another
  significantly): https://arxiv.org/html/2604.11088
- **Located findings and deleted features** (vendor study; the checker is the author's product):
  https://arxiv.org/pdf/2611.29162
- **Stale comments:** CoCC (92.1% precision, 78.9% recall, 22 Java projects)
  https://arxiv.org/pdf/2403.00251 · DOCER (28.9% of the 1,000 most-starred projects had an
  outdated code reference in README or wiki docs) https://arxiv.org/pdf/2307.04291
- **Mocks in agent tests** (Hora and Robbes, MSR 2026; 2,168 TS/JS/Python repositories; 36% of
  agent test-changing commits add mocks vs 26% of human ones; correlational):
  https://arxiv.org/abs/2602.00409
- **Tautological tests** (Microsoft Pragmatic Rust Guidelines, M-TAUTOLOGICAL-TESTS, a guideline):
  https://microsoft.github.io/rust-guidelines/agents/all.txt
- **Stryker feedback for agent-written tests** (unreviewed University of Twente Master's thesis,
  20 npm libraries, one model; project-wide Stryker feedback +8.4 points mutation score; no URL
  recorded in the research run).

## Proofs, specifications and evidence

- **Spec-Harness** (only 35.6% of verified LLM specs adequate): https://arxiv.org/html/2604.00280
- **CLEVER** (two certificates): https://arxiv.org/html/2505.13938v4
- **Cedar, verification-guided development** (Lean model as oracle): https://arxiv.org/pdf/2407.01688
- **Proof-carrying code** (Necula): https://people.eecs.berkeley.edu/~necula/pcc.html
- **SLSA, in-toto, Sigstore:** https://slsa.dev/ · https://github.com/in-toto/attestation · https://docs.sigstore.dev/
- **OPA PR checks:** https://www.openpolicyagent.org/docs/cicd/pr-checks
- **The Rust sibling,** with Kani proofs and a Lean model of the same ledger spec:
  https://github.com/pingu1m/rust-template

## Frontend state and effects

Research `ts-04-state-effects` (Dec 2026), two runs: 171 claims extracted, 50 verified by three
votes each, 39 confirmed. The primary sources in the verified sets are the Next.js docs, the
react.dev lint pages and the React team's compiler posts; library rankings are blog opinion. Compiler and Effect points were read directly from vendor
docs by one reader, not vote-verified.

- React Compiler 1.0 and memoization guidance: https://react.dev/blog/2025/10/07/react-compiler-1
  · Meta's numbers (vendor): https://www.infoq.com/news/2025/12/react-compiler-meta
- Effect cost, one anecdote (2024): https://dev.to/datner/the-effect-tax-3gn0
- Agent `useEffect` fetch race, one anecdote (June 2026):
  https://blog.logrocket.com/generating-the-feature-with-an-ai-coding-assistant/
- Server state vs `use()`: https://nextjs.org/docs/app/guides/client-side-data-fetching
- Hooks v7 rules: https://react.dev/reference/eslint-plugin-react-hooks and
  https://react.dev/reference/eslint-plugin-react-hooks/lints/set-state-in-effect
- Compiler and memoization: https://react.dev/learn/react-compiler/introduction and
  https://react.dev/reference/react/useMemo
- Effect Events: https://react.dev/reference/react/useEffectEvent
- `useOptimistic` rules: https://react.dev/reference/react/useOptimistic
- Effect library (vendor): https://effect.website/docs/error-management/retrying/ and
  https://effect.website/docs/additional-resources/myths/
- `useState` vs `useReducer`: https://kentcdodds.com/blog/should-i-usestate-or-usereducer
- XState vs `useReducer` (vendor, 2021, single example):
  https://stately.ai/blog/2021-07-28-usestate-vs-usereducer-vs-xstate-part-1-modals
- **Refuted or unconfirmed:** that the agent-targeting claim for `set-state-in-effect` holds (1-2);
  a fixed TanStack Query + `useActionState` split (1-2); a "Context first, Zustand at 5+ components"
  rule (0-3); that a machine absorbs a new state more cleanly than a reducer (0-3, in both runs);
  that Copilot commonly writes derived state as `useState` plus an Effect (0-3); that the compiler
  lint rules replace `eslint-plugin-react-compiler` (0-3).
- **Not found after two runs:** a study or issue data on which `useEffect` mistakes agents make
  most; any size threshold or case study for XState over `useReducer`; Effect interop with TanStack
  Query or Suspense; independent React Compiler performance numbers.
