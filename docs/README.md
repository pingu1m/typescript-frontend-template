# Engineering manual

This folder is the single source of truth for how projects built from this template are developed,
verified and merged when most code is written by AI agents. It covers the repository itself and
everything around it: GitHub settings, CI, merge policy, deeper verification, agent tooling and
rollout.

Every page says what is **in the template today** and what you **build or configure** yourself.

## Read in this order

| Page | What it answers |
|---|---|
| [verification-stack.md](verification-stack.md) | The guardrail pyramid: every check, what it stops, when it runs, how it is enforced |
| [functional-patterns.md](functional-patterns.md) | The eight functional techniques that make agent changes checkable, what enforces each, and the Effect rules for React |
| [code-quality.md](code-quality.md) | Naming, lint presets, the typing policy, React and agent smells, comments |
| [testing.md](testing.md) | Which test goes where, jsdom vs a real browser, query priority, Playwright, Stryker, deferred visual regression and Storybook, what LLM-written tests get wrong, with evidence grades |
| [trusted-merge.md](trusted-merge.md) | How most PRs merge on evidence and only a few reach a human: lanes, merge controller, evidence, audits, metrics |
| [spec-governance.md](spec-governance.md) | Humans own meaning: specs, contracts and workflow models, and why the spec is the weak point |
| [repository-setup.md](repository-setup.md) | The GitHub and identity settings a new project must configure (not possible from inside the repo) |
| [ci-budget.md](ci-budget.md) | Keeping verification fast and affordable at high PR volume, with this template's measured times |
| [delivery-metrics.md](delivery-metrics.md) | Whether fast merging works: DORA's five metrics, revert and fix-forward rates, agent slices, how to collect them |
| [deeper-verification.md](deeper-verification.md) | What is wired, what is not yet (visual regression, Lighthouse, OpenAPI client) and why, and what building it taught us |
| [agent-setup.md](agent-setup.md) | Skills, MCP servers, hooks, parallel agents and model routing |
| [sources.md](sources.md) | The research behind all of this: key numbers, studies and links |
| [adr/](adr/) | Architecture decisions |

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
