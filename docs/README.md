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
| [domain-modeling.md](domain-modeling.md) | How to model a new domain: domain text, Event Modeling slices, choosing types, the three kinds of error, the sandwich, where to stop |
| [code-quality.md](code-quality.md) | Naming, lint presets, the typing policy, React and agent smells, comments |
| [test-quality.md](test-quality.md) | Which test goes where, jsdom vs a real browser, query priority, Playwright, Stryker, deferred visual regression and Storybook, what LLM-written tests get wrong, with evidence grades |
| [spec-governance.md](spec-governance.md) | Humans own meaning: from request to PR, specs, contracts, workflow models, ADRs |
| [trusted-merge.md](trusted-merge.md) | How most PRs merge on evidence and only a few reach a human: lanes, lane-D paths, routing rules, merge controller, audits |
| [security.md](security.md) | The agent threat model, the Rule of Two, the sandbox recipe, tokens, secrets |
| [repository-setup.md](repository-setup.md) | The GitHub settings a new project must configure, and the supply-chain policy |
| [ci-budget.md](ci-budget.md) | Keeping verification fast and affordable at high PR volume, with this template's measured times |
| [agent-setup.md](agent-setup.md) | Skills, MCP servers, hooks, parallel agents |
| [agent-cost.md](agent-cost.md) | Token budgets, cost per merged PR, caps for headless runs, model routing |
| [delivery-metrics.md](delivery-metrics.md) | Whether fast merging works: DORA's five metrics, revert and fix-forward rates, agent slices, how to collect them |
| [release.md](release.md) | Versioning, the "last fully verified" watermark, flags, canary and rollback |
| [persistence.md](persistence.md) | Event versioning and upcasters, the golden corpus, the backend store, migrations, backups, personal data, the API contract |
| [template-sync.md](template-sync.md) | Creating a project with Copier and pulling template updates monthly |
| [operations.md](operations.md), [slo.md](slo.md), [postmortem-template.md](postmortem-template.md) | Telemetry, what pages, on-call context, SLOs and burn-rate alerts, postmortems |
| [team.md](team.md) | Roles, who approves which path, review capacity, on-call, keeping your skills |
| [upgrade-cadence.md](upgrade-cadence.md), [large-scale-change.md](large-scale-change.md) | Cooldowns and bumps; codemods, migrations and template updates |
| [deeper-verification.md](deeper-verification.md) | What is wired, what is not yet (visual regression, Lighthouse, OpenAPI client) and why, and what building it taught us |
| [sources.md](sources.md) | The research behind all of this: key numbers, studies and links |
| [adr/](adr/) | Architecture decisions; [adr/0000-template.md](adr/0000-template.md) to start one |

## Lifecycle map

Every stage of a project's life, the page that covers it here, and how far the template goes.
**Covered**: documented and applied in the repository. **Documented only**: the docs describe it,
nothing runs it. **Not built yet**: nothing here; you build it. Where a stage is partly applied,
the status names what runs and what doesn't. The three sibling templates carry the same table.

| # | Stage | Where | Status |
|---|---|---|---|
| 1a | Choosing a template | [README.md](../README.md#which-template) | Covered: which template; the OpenAPI file is copied from `python-template` with a lock ([persistence.md](persistence.md#the-api-contract)) |
| 1b | Bootstrapping (rename, remove ledger, keep guardrails) | [repository-setup.md](repository-setup.md#starting-a-new-project), [template-sync.md](template-sync.md), `decider-core` skill | Covered: a checklist and `copier.yml` (project name and owner); no tagged template release yet |
| 1c | Onboarding a human and an agent | [onboarding.md](onboarding.md), `AGENTS.md`, [team.md](team.md#keeping-your-skills) | Covered; no first-session agent prompt |
| 2a | Spec format and governance | [spec-governance.md](spec-governance.md), `specs/`, `specs/_template.md`, `contracts/`, `spec-interview` and `spec-review` skills | Covered: spec-evidence and spec-ears gates; the spec-adequacy gate is documented only; the spec skills have no eval |
| 2b | Request → spec → plan | [spec-governance.md](spec-governance.md#from-request-to-pr), `.github/ISSUE_TEMPLATE/`, [plans/README.md](../plans/README.md), `write-plan` skill | Covered: issue form, triage table, plan convention with a path check and plan tiers (a completeness check for cheap-tier plans); the spec/core split check is not built yet |
| 3a | ADRs | [spec-governance.md](spec-governance.md#architecture-decision-records), [adr/](adr/) | Covered: template, triggers, CODEOWNERS; the ADR shape and immutability checks are not built yet |
| 3b | Domain modeling | [domain-modeling.md](domain-modeling.md), [functional-patterns.md](functional-patterns.md), `decider-core` skill, [ARCHITECTURE.md](../ARCHITECTURE.md#where-non-event-sourced-code-goes) | Covered; UI workflows as XState models |
| 3c | Event-sourcing evolution (versioning, upcasting, snapshots, projections) | [persistence.md](persistence.md#event-versioning-and-upcasters), [functional-patterns.md](functional-patterns.md#event-sourcing-pitfalls-reported-from-production) | Covered: a versioned stored history, a version-1 load test and an append-only golden corpus |
| 4a | Agent rules, hooks, permissions, skills | `AGENTS.md`, [agent-setup.md](agent-setup.md), [../evals/README.md](../evals/README.md) | Covered; the skill eval runs by hand; `incident-rca`, `spec-interview`, `spec-review` and `write-plan` have no eval; one implementer subagent per tier in `.claude/agents/` |
| 4b | Parallel agents / worktrees | [agent-setup.md](agent-setup.md#parallel-agents) | Documented only: no overlap check |
| 4c | Context management | `AGENTS.md` (Context), [agent-cost.md](agent-cost.md) | Documented only |
| 5 | Testing and verification layers | [verification-stack.md](verification-stack.md), [test-quality.md](test-quality.md), [deeper-verification.md](deeper-verification.md) | Covered; no tests against a real backend, network or load |
| 6 | Review and merge (incl. trusted lanes) | [trusted-merge.md](trusted-merge.md) | Documented only: PR template, CODEOWNERS and signed evidence run; lanes, routing rules, merge controller and audits do not |
| 7 | CI and merge queue | [ci-budget.md](ci-budget.md), [repository-setup.md](repository-setup.md) | Covered |
| 8a | Dependencies and licences | [repository-setup.md](repository-setup.md#toolchain-and-supply-chain), [upgrade-cadence.md](upgrade-cadence.md) | Covered: cooldown, trust policy, osv-scanner, licence allow-list, `renovate.json` (the app is installed per repository) |
| 8b | SBOM, signing, provenance | [release.md](release.md#packaging-provenance-sbom) | Covered: signed evidence (SLSA Build L2); no SBOM until pnpm 11 |
| 8c | Secrets scanning | [security.md](security.md), [repository-setup.md](repository-setup.md#checklist-for-a-new-project) | Covered: gitleaks in CI; push protection is a repository setting |
| 8d | Prompt injection / agent tool risk | [security.md](security.md) | Covered: threat model, lane-D agent config, hidden-character check, zizmor; the sandbox is set up per machine |
| 9 | Release and deploy | [release.md](release.md) | Partly: the build serves `/version.json` with its commit and hashed, immutable assets (gate-checked); no `verified` branch (the backend templates have one), watermark, flags or deploy target |
| 10 | Persistence and data | [persistence.md](persistence.md) | Partly: browser storage is the default; an HTTP adapter typed from the backend's OpenAPI file is tested against an in-process stand-in; the screens don't use it yet |
| 11 | Observability and operations | [operations.md](operations.md), [slo.md](slo.md), [postmortem-template.md](postmortem-template.md), `incident-rca` skill | Partly: a no-op telemetry port with Web Vitals and uncaught errors, SLOs in `ops/slo.yaml`; no collector, alerts or replay check |
| 12a | CI time and compute cost | [ci-budget.md](ci-budget.md) | Covered |
| 12b | Runtime performance | `scripts/bundle-budget.ts`, [slo.md](slo.md#frontend-runtime-targets) | Covered: a gzip bundle budget; Web Vitals are reported through the telemetry port, targets in `ops/slo.yaml`, nothing collects them yet |
| 12c | Agent token cost | [agent-cost.md](agent-cost.md) | Documented only: nothing collects cost |
| 13 | Documentation upkeep | `scripts/doc-paths.ts`, `scripts/agent-settings.test.ts`, `AGENTS.md` ("the code wins") | Covered: paths in docs and plans exist; no check that `AGENTS.md` commands match `ci.yml` |
| 14 | Delivery metrics and improvement loop | [delivery-metrics.md](delivery-metrics.md) | Documented only: nothing collects them |
| 15 | Maintenance and evolution | [upgrade-cadence.md](upgrade-cadence.md), [large-scale-change.md](large-scale-change.md) | Partly: `copier.yml` and [template-sync.md](template-sync.md); no tags, codemod folder or shared-docs check |
| 16 | Team and process | [team.md](team.md) | Documented only: one owner for every path |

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
