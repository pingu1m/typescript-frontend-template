# Engineering manual

This folder is the single source of truth for how projects built from this template are developed,
verified and merged when most code is written by AI agents. It covers the repository itself and
everything around it: GitHub settings, CI, merge policy, deeper verification, agent tooling and
rollout.

Every page says what is **in the template today** and what you **build or configure** yourself.

## Read in this order

| Page | What it answers |
|---|---|
| [onboarding.md](onboarding.md) | For a person joining: tools, the gate, approving a spec change, reading the evidence |
| [verification-stack.md](verification-stack.md) | The guardrail pyramid: every check, what it stops, when it runs, how it is enforced |
| [functional-patterns.md](functional-patterns.md) | The eight functional techniques that make agent changes checkable, what enforces each, and the Effect rules for React |
| [code-quality.md](code-quality.md) | Naming, lint presets, the typing policy, React and agent smells, comments |
| [test-quality.md](test-quality.md) | Which test goes where, jsdom vs a real browser, query priority, Playwright, Stryker, deferred visual regression and Storybook, what LLM-written tests get wrong, with evidence grades |
| [trusted-merge.md](trusted-merge.md) | How most PRs merge on evidence and only a few reach a human: lanes, merge controller, evidence, audits, metrics |
| [spec-governance.md](spec-governance.md) | Humans own meaning: specs, contracts and workflow models, and why the spec is the weak point |
| [repository-setup.md](repository-setup.md) | The GitHub and identity settings a new project must configure (not possible from inside the repo) |
| [ci-budget.md](ci-budget.md) | Keeping verification fast and affordable at high PR volume, with this template's measured times |
| [delivery-metrics.md](delivery-metrics.md) | Whether fast merging works: DORA's five metrics, revert and fix-forward rates, agent slices, how to collect them |
| [deeper-verification.md](deeper-verification.md) | What is wired, what is not yet (visual regression, Lighthouse, OpenAPI client) and why, and what building it taught us |
| [agent-setup.md](agent-setup.md) | Skills, MCP servers, hooks, parallel agents and model routing |
| [sources.md](sources.md) | The research behind all of this: key numbers, studies and links |
| [adr/](adr/) | Architecture decisions |

## Lifecycle map

Every stage of a project's life, the page that covers it here, and how far the template goes.
**Covered**: documented and applied in the repository. **Documented only**: the docs describe it,
nothing runs it. **Partly**: a few rules or a partial mechanism. **Not covered yet**: nothing; you
build it. The three sibling templates carry the same table.

| Stage | Where | Status |
|---|---|---|
| Choosing a template | [README.md](../README.md#which-template) | Partly: which template; no shared API schema between a backend and the frontend |
| Starting a new project from it | [repository-setup.md](repository-setup.md#starting-a-new-project), `decider-core` skill | Partly: a checklist; no script |
| Onboarding a person or an agent | [onboarding.md](onboarding.md), `AGENTS.md` | Partly: no first-session agent prompt |
| Spec format and governance | [spec-governance.md](spec-governance.md), `specs/`, `contracts/` | Covered; the spec-adequacy gate is documented only |
| Request to spec to plan | [agent-setup.md](agent-setup.md#planning-non-trivial-work) | Partly: no issue template or plan-file convention |
| Architecture decisions | [adr/](adr/) | Partly: one ADR, no template |
| Domain modeling | [functional-patterns.md](functional-patterns.md), `decider-core` skill | Covered; UI workflows as XState models |
| Event-sourcing evolution | [functional-patterns.md](functional-patterns.md#event-sourcing-pitfalls-reported-from-production) | Partly: a versioned stored history and a version-1 load test; no upcaster example |
| Agent rules, hooks, permissions, skills | `AGENTS.md`, [agent-setup.md](agent-setup.md), [../evals/README.md](../evals/README.md) | Covered; the skill eval runs by hand |
| Parallel agents | [agent-setup.md](agent-setup.md#parallel-agents) | Documented only |
| Context management | [agent-setup.md](agent-setup.md) | Partly |
| Testing and verification | [verification-stack.md](verification-stack.md), [test-quality.md](test-quality.md), [deeper-verification.md](deeper-verification.md) | Covered; no tests against a real backend, network or load |
| Review and merge | [trusted-merge.md](trusted-merge.md) | Partly: PR template, CODEOWNERS and signed evidence are applied; lanes, merge controller and audits are documented only |
| CI and merge queue | [ci-budget.md](ci-budget.md), [repository-setup.md](repository-setup.md) | Covered |
| Dependencies and licences | [repository-setup.md](repository-setup.md#toolchain-and-supply-chain) | Partly: cooldown, trust policy, frozen lockfile and `pnpm audit --prod`; no licence policy, no update bot |
| SBOM, signing, provenance | [verification-stack.md](verification-stack.md#the-evidence-file) | Partly: signed evidence; no SBOM |
| Secrets scanning | [trusted-merge.md](trusted-merge.md) | Not covered yet: named, not set up |
| Prompt injection and agent tool risk | [repository-setup.md](repository-setup.md), [trusted-merge.md](trusted-merge.md) | Partly: no threat model |
| Release and deploy | [trusted-merge.md](trusted-merge.md), [delivery-metrics.md](delivery-metrics.md) | Not covered yet: principles only; `vite build` but no versioning or deploy target |
| Persistence and data | `src/app/store.ts` | Not covered yet: browser storage only, no backend |
| Observability and operations | [spec-governance.md](spec-governance.md) | Not covered yet: no error tracking or real-user monitoring |
| CI time and compute cost | [ci-budget.md](ci-budget.md) | Covered |
| Runtime performance | `scripts/bundle-budget.ts` | Partly: a gzip bundle budget; no Web Vitals or Lighthouse |
| Agent token cost | none | Not covered yet |
| Documentation upkeep | `scripts/doc-paths.ts` (every doc path exists), `scripts/agent-settings.test.ts` | Partly: no check that `AGENTS.md` commands match `ci.yml` |
| Delivery metrics | [delivery-metrics.md](delivery-metrics.md) | Documented only: nothing collects them |
| Maintenance and template updates | [Keeping this manual current](#keeping-this-manual-current) | Partly: no sync mechanism |
| Team roles | [repository-setup.md](repository-setup.md), [agent-setup.md](agent-setup.md#keeping-your-own-frontend-skills) | Partly: one owner for every path |

## The idea in one paragraph

Agents now write far more changes than people can read. The answer is to change what needs a
human: people approve **meaning** (a small set of stable specs, contracts, workflow models and trust
boundaries), and machines check **conformance** on every change (types, lints, properties,
contracts, model paths, browser journeys, mutation scores), with the result recorded as evidence
bound to the exact commit. A change that keeps the approved contracts can merge on that evidence; a
change to the contracts, or one the evidence can't cover, goes to a human or waits. How many PRs end
up needing a person depends on how many change meaning, which is the first thing to measure.

## The frontend's particular problem

On the frontend the main failure is **intent mismatch**: types pass, screenshots match, and the
screen still does the wrong thing. Types constrain shapes, schemas constrain runtime data, state
models constrain behavior, browser tests check conformance and screenshots detect visual
differences; none of them owns intent. So the decisive question for every check is **who supplies
the expected result**. In this template the answer is always a human-owned artifact: the spec, the
contract scenarios, the workflow model, the journey.

## Keeping this manual current

This template repository is the canonical copy. A project created from it gets a snapshot; when the
template improves, compare and pull the relevant pages. Record significant changes to the approach
as ADRs here first.
