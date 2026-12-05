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

Used by [test-quality.md](test-quality.md); research run of 2026-12-02 (23 of 25 claims confirmed, plus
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

- **Anthropic, "LLMs are making formal software verification feasible at a much larger scale"**
  (2026-10-22, vendor): the spec is the main obstacle; proofs hold for static single-threaded
  RISC-V binaries on musl. https://www.anthropic.com/research/formal-verification
- **Fabio Akita, "Why don't we write definitive formal proofs of bug-free code?"** (2026-10-24,
  opinion with cited figures: seL4 about 23x, Anthropic about 33x proof to code; the guard and
  proposer pattern; reward hacking):
  https://akitaonrails.com/en/2026/10/24/why-dont-we-write-definitive-formal-proofs-of-bug-free-code/
- **Spec-Harness** (only 35.6% of verified LLM specs adequate): https://arxiv.org/html/2604.00280
- **CLEVER** (two certificates): https://arxiv.org/html/2505.13938v4
- **Cedar, verification-guided development** (Lean model as oracle): https://arxiv.org/pdf/2407.01688
- **Proof-carrying code** (Necula): https://people.eecs.berkeley.edu/~necula/pcc.html
- **SLSA, in-toto, Sigstore:** https://slsa.dev/ · https://github.com/in-toto/attestation · https://docs.sigstore.dev/
- **OPA PR checks:** https://www.openpolicyagent.org/docs/cicd/pr-checks
- **The Rust sibling,** with Kani proofs and a Lean model of the same ledger spec:
  https://github.com/pingu1m/rust-template

## Frontend state and effects

- **Overeem, Spoor, Jansen, Brinkkemper**, "An Empirical Characterization of Event Sourced Systems
  and Their Schema Evolution — Lessons from Industry", JSS 178 (2021): 19 systems, 25 engineers,
  five challenges. Used by [functional-patterns.md](functional-patterns.md#event-sourcing-pitfalls-reported-from-production).
  https://arxiv.org/abs/2104.01146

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

## Delivery at volume

Research `ci-01`, `ci-02`, `dora-01` to `dora-03` and `sk-01` to `sk-05` (Dec 2026): ten runs, each
checking its top 25 claims by three adversarial votes. Only claims that held are used. Used by
[ci-budget.md](ci-budget.md), [delivery-metrics.md](delivery-metrics.md),
[agent-setup.md](agent-setup.md) and [trusted-merge.md](trusted-merge.md).

### CI time and merge queues

- **DORA, continuous integration** (commit stage "upper limit of about 10 minutes"):
  https://dora.dev/capabilities/continuous-integration/
- **Fowler, continuous integration** (the XP ten-minute build, a guideline):
  https://martinfowler.com/articles/continuousIntegration.html
- **Meta predictive test selection** (self-reported): https://arxiv.org/pdf/1810.05286.pdf ·
  https://engineering.fb.com/developer-tools/predictive-test-selection/
- **Google build latency and predictability** (Jaspan and Green):
  https://research.google/pubs/developer-productivity-for-humans-part-4-build-latency-predictability-and-developer-productivity/
  · DX's summary (vendor): https://newsletter.getdx.com/p/build-times-and-developer-productivity
- **BMW CI at 70M lines** (34 min pre-submit, 56 min post-submit): https://arxiv.org/pdf/2501.11550
- **Google TAP and presubmit** (self-reported): https://research.google/pubs/pub45861/ ·
  https://testing.googleblog.com/2018/09/efficacy-presubmit.html · fixed-budget selection, 40% of
  failing commits caught pre-merge: https://research.google/pubs/regression-test-selection-at-scale-2/
- **GitHub merge queue** (vendor, on its own product):
  https://github.blog/engineering/engineering-principles/how-github-uses-merge-queue-to-ship-hundreds-of-changes-every-day
  · settings (official): https://github.com/github/docs/blob/main/content/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue.md
- **Uber SubmitQueue:** https://eng.uber.com/research/keeping-master-green-at-scale ·
  https://arxiv.org/pdf/2501.03440v2 · https://www.uber.com/blog/slashing-ci-costs-at-uber/
- **Shopify merge queue** (batch size 8, 2019): https://shopify.engineering/successfully-merging-work-1000-developers
- **Remote caches:** Mercari (self-reported)
  https://engineering.mercari.com/en/blog/entry/20260216-turborepo-remote-cache-accelerating-ci-to-move-fast/
  · Sentry and Nx (vendor) https://blog.sentry.io/reduce-ci-time-with-nx-caching/ · Bazel
  (official) https://bazel.build/remote/caching
- **Flaky tests:** Uber https://www.uber.com/blog/flaky-tests-overhaul/ · Slack
  https://slack.engineering/handling-flaky-tests-at-scale-auto-detection-suppression
- **Flake-aware culprit finding:** https://research.google/pubs/flake-aware-culprit-finding/ ·
  **SafeRevert:** https://research.google/pubs/saferevert-when-can-breaking-changes-be-automatically-reverted/
- **Anthropic, agentic coding and CI** (25× CI jobs; vendor):
  https://claude.com/resources/articles/agentic-coding-is-straining-ci-heres-how-we-scaled-test-impact-analysis-at-anthropic

### DORA and stability

- **DORA metrics guide and history:** https://dora.dev/guides/dora-metrics/ ·
  https://dora.dev/guides/dora-metrics/history/
- **DORA reports:** 2024 https://services.google.com/fh/files/misc/2024_final_dora_report.pdf ·
  2025 https://services.google.com/fh/files/misc/2025_state_of_ai_assisted_software_development.pdf
  · https://dora.dev/dora-report-2025/
- **DORA 2025 change-failure buckets** (secondary): https://rdel.substack.com/p/rdel-115-what-are-the-2025-benchmarks
- **Four Keys** (archived January 2024): https://github.com/dora-team/fourkeys · **Apache
  DevLake** (no rework rate): https://devlake.apache.org/docs/DORA
- **Google, rollbacks are normal** (2017):
  https://cloud.google.com/blog/products/gcp/reliable-releases-and-rollbacks-cre-life-lessons/
- **Shopify release culture:** https://shopify.engineering/software-release-culture-shopify
- **Kayenta canary analysis:**
  https://cloud.google.com/blog/products/gcp/introducing-kayenta-an-open-automated-canary-analysis-tool-from-google-and-netflix
- **Meta deployment pipelines** (OSDI '23): https://www.usenix.org/conference/osdi23/presentation/grubic
- **Error budget policy** (SRE Workbook): https://sre.google/workbook/error-budget-policy/
- **Code review and later bug fixes** (ICSME 2015):
  https://people.lu.usi.ch/bavotg/papers/icsme2015_code_review.pdf

### AI-assisted delivery

- **Faros AI 2025** (vendor): https://www.faros.ai/blog/ai-productivity-paradox-report-2025
- **Jellyfish, 20M PRs** (vendor): https://www.ai.engineer/talks/WqZq8L-v9pA-what-data-from-20-million-pull-requests
- **Microsoft Copilot field experiments:** https://www.microsoft.com/en-us/research/?p=1148213
- **Agent PR merge rates:** AIDev https://arxiv.org/html/2507.15003v1 · AIDev-pop
  https://arxiv.org/html/2601.15195 · Claude Code matched study https://arxiv.org/html/2509.14745v3
- **METR:** 2025 study https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/
  · 2026 update https://metr.org/blog/2026-02-24-uplift-update/

### Skills and planning

- **Agent Skills donated to the Agentic AI Foundation:**
  https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation
- **AGENTS.md vs skills** (vendor): https://vercel.com/blog/agents-md-outperforms-skills-in-our-agent-evals
- **SWE-Skills-Bench** (92 of 98 skills no effect): https://arxiv.org/abs/2603.15401 ·
  **SkillsBench:** https://arxiv.org/abs/2602.12670
- **Planning guidance:** Anthropic https://code.claude.com/docs/en/best-practices · OpenAI
  https://developers.openai.com/codex/learn/best-practices.md
- **Plans and coding agents** (ASE '26): https://arxiv.org/pdf/2608.06113 ·
  https://arxiv.org/pdf/2604.12147 · **spec-driven development in practice:**
  https://arxiv.org/pdf/2608.25202

### Review, security and operations

- **AI review comment acceptance:** https://arxiv.org/abs/2607.03316 · AI vs human suggestion
  adoption https://arxiv.org/html/2603.15911v1
- **Predicting review effort from metadata:** https://arxiv.org/html/2601.00753v2
- **LLM triage of Semgrep findings** (SastBench): https://arxiv.org/html/2601.02941v1
- **Claude Code security-review action:** https://github.com/anthropics/claude-code-security-review
- **Root-cause agents:** Cloud-OpsBench https://arxiv.org/html/2603.00468 · ITBench-AA
  https://huggingface.co/blog/ibm-research/itbench-aa
- **CI-Repair-Bench:** https://arxiv.org/pdf/2604.27148
- **Google, AI in reliable operations** (guardrails):
  https://sre.google/resources/practices-and-processes/ai-engineering-reliable-operations/

## Lifecycle

Research `lc-01` to `lc-08` and `rr-01` (Dec 2026), behind the lifecycle pages listed in
[README.md](README.md#lifecycle-map). Links already listed above are not repeated.

### Security and supply chain

- **Meta, Agents Rule of Two:** https://ai.meta.com/blog/practical-ai-agent-security/ · **the
  lethal trifecta** (opinion): https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/
- **OWASP agentic top 10, goal hijack:** https://genai.owasp.org/agentic-applications-2026/asi01-agent-goal-hijack/
- **Claude Code security and sandboxing:** https://code.claude.com/docs/en/security ·
  https://code.claude.com/docs/en/sandbox-environments · https://code.claude.com/docs/en/devcontainer
- **GITHUB_TOKEN and secure use of Actions:** https://docs.github.com/en/actions/concepts/security/github_token
  · https://docs.github.com/en/actions/reference/security/secure-use · zizmor audits
  https://docs.zizmor.sh/audits/
- **Secret scanning and push protection:**
  https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection ·
  gitleaks releases https://github.com/gitleaks/gitleaks/releases
- **Cooldowns:** Renovate https://docs.renovatebot.com/key-concepts/minimum-release-age/ · pnpm
  https://pnpm.io/settings/dependency-resolution · Dependabot
  https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference
  · https://nesbitt.io/2026/03/04/package-managers-need-to-cool-down
- **Audits and licences:** osv-scanner lockfiles
  https://google.github.io/osv-scanner/supported-languages-and-lockfiles/ · `pnpm licenses`
  https://pnpm.io/cli/licenses · CycloneDX for npm https://github.com/CycloneDX/cyclonedx-node-npm
- **SLSA levels:** https://slsa.dev/spec/v1.0/levels · artifact attestations
  https://docs.github.com/en/actions/concepts/security/artifact-attestations

### Release and persistence

- **Feature toggles:** https://martinfowler.com/articles/feature-toggles.html · OpenFeature
  https://openfeature.dev/specification/ · Software Engineering at Google ch. 24
  https://abseil.io/resources/swe-book/html/ch24.html
- **Canarying releases** (SRE Workbook): https://sre.google/workbook/canarying-releases/ ·
  **release engineering** (SRE Book): https://sre.google/sre-book/release-engineering/
- **Version skew:** https://www.industrialempathy.com/posts/version-skew/ · Vercel skew protection
  https://vercel.com/docs/skew-protection
- **Event versioning:** https://event-driven.io/en/simple_events_versioning_patterns/ · Young,
  weak schema https://leanpub.com/read/esversioning/leanpub-auto-weak-schema · crypto-shredding
  https://verraes.net/2019/05/eventsourcing-patterns-throw-away-the-key/
- **Expand and contract:** https://martinfowler.com/bliki/ParallelChange.html · OpenAPI breaking
  changes https://www.oasdiff.com/docs/breaking-changes · openapi-typescript
  https://github.com/openapi-ts/openapi-typescript · openapi-fetch https://openapi-ts.dev/openapi-fetch/
  · `JSON.parse` source text access (integers read exactly)
  https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse

### Operations

- **SRE Workbook:** implementing SLOs https://sre.google/workbook/implementing-slos/ · alerting on
  SLOs https://sre.google/workbook/alerting-on-slos/ · on-call https://sre.google/workbook/on-call/
- **SRE Book:** monitoring https://sre.google/sre-book/monitoring-distributed-systems/ · postmortem
  culture https://sre.google/sre-book/postmortem-culture/ · being on call
  https://sre.google/sre-book/being-on-call/
- **OpenTelemetry for the browser:** https://opentelemetry.io/docs/languages/js/getting-started/browser/
  · `error.type` https://opentelemetry.io/docs/specs/semconv/registry/attributes/error/
- **Core Web Vitals:** https://web.dev/articles/vitals · https://github.com/GoogleChrome/web-vitals
- **Incident tools** (vendor ⚠): Datadog Bits AI SRE https://www.datadoghq.com/blog/building-bits-ai-sre/
  · incident.io https://docs.incident.io/investigations/measuring-accuracy

### Intake, specs and ADRs

- **Underspecified issues:** CLARITI https://arxiv.org/html/2604.14624 · Ambig-SWE
  https://arxiv.org/abs/2502.13069 · bug reports for agents https://arxiv.org/abs/2607.07593
- **Why agent PRs are merged or rejected:** https://arxiv.org/abs/2605.22534
- **Issue forms:** https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms
- **ADRs:** Nygard https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions · MADR
  https://github.com/adr/madr · AWS process
  https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html
- **Design docs at Google:** https://www.industrialempathy.com/posts/design-docs-at-google/

### Large-scale change and drift

- **Software Engineering at Google:** large-scale changes https://abseil.io/resources/swe-book/html/ch22.html
  · deprecation https://abseil.io/resources/swe-book/html/ch15.html
- **AI migrations at Google:** https://arxiv.org/abs/2501.06972 · **Airbnb test migration:**
  https://airbnb.tech/infrastructure/accelerating-large-scale-test-migration-with-llms/
- **Spotify fleet-wide refactoring:** https://engineering.atspotify.com/2023/05/fleet-management-at-spotify-part-3-fleet-wide-refactoring
- **Agent library migration study:** https://arxiv.org/html/2510.26699v3
- **Copier updates:** https://copier.readthedocs.io/en/stable/updating/ · GitHub template
  repositories https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template
  · Kickstart Coding at Scale (PyCon DE 2026)
  https://pycon.de/archive/2026/talks/kickstart-coding-at-scale-how-project-template-automation-unlocks-developer-productivity/
- **Stale instruction files:** https://arxiv.org/abs/2610.30571 · https://arxiv.org/abs/2611.09802
- **Node release policy:** https://nodejs.org/en/about/previous-releases

### Agent cost and context

- **Claude Code costs and caps:** https://code.claude.com/docs/en/costs ·
  https://code.claude.com/docs/en/cli-reference · https://code.claude.com/docs/en/monitoring-usage
  · pricing https://platform.claude.com/docs/en/about-claude/pricing
- **Token use of agentic coding:** https://arxiv.org/abs/2604.22750 · failed trajectories
  https://arxiv.org/html/2511.00197v1 · tokens vs billed cost https://arxiv.org/abs/2607.12161 ·
  turn caps https://arxiv.org/html/2510.16786v1 · scout-then-route https://arxiv.org/abs/2608.04804
- **DORA on token volume:** https://dora.dev/insights/finding-balance-in-the-era-of-tokenmaxxing/
- **Context:** effective context engineering
  https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents · context rot
  https://www.trychroma.com/research/context-rot · context files https://arxiv.org/abs/2602.11988
- **Parallel agents:** AgenticFlict https://arxiv.org/abs/2604.03551 · co-active agent PRs
  https://arxiv.org/abs/2607.04697

### Team and skills

- **AI assistance and coding skills** (randomized trial):
  https://www.anthropic.com/research/AI-assistance-coding-skills
- **Automation bias:** https://pubmed.ncbi.nlm.nih.gov/21077562/ · Bainbridge, Ironies of
  automation https://gwern.net/doc/sociology/technology/1983-bainbridge.pdf · FAA SAFO 13002
  https://www.faa.gov/sites/faa.gov/files/other_visit/aviation_industry/airline_operators/airline_safety/SAFO13002.pdf
- **Stripe Minions** (self-reported): https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents
- **Code owners:** https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners
  · Microsoft, ownership and quality
  https://www.microsoft.com/en-us/research/publication/dont-touch-my-code-examining-the-effects-of-ownership-on-software-quality/
- **Review speed and size:** Software Engineering at Google ch. 9
  https://abseil.io/resources/swe-book/html/ch09.html · SmartBear (vendor ⚠)
  https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/

### Risk routing

- **Meta diff risk, offline** (self-reported): https://arxiv.org/html/2410.06351v1 · the DRS
  blog https://engineering.fb.com/2025/08/06/developer-tools/diff-risk-score-drs-ai-risk-aware-software-development-meta/
- **Vercel, 58% of PRs merge without human review** (vendor ⚠):
  https://vercel.com/blog/58-percent-of-prs-in-our-largest-monorepo-merge-without-human-review
- **Bug prediction at Google:** https://research.google/pubs/does-bug-prediction-support-human-developers-findings-from-a-google-case-study/
