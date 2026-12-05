# Team roles

**Status:** documented. `.github/CODEOWNERS` names one owner for every human-owned path, so the
template is a solo project today; the PR template asks for "Launched by" and "Human reviewer".
Research: lc-08 (Dec 2026); links in [sources.md](sources.md#lifecycle).

## Five roles

| Role | Owns and approves | Accountable for |
|---|---|---|
| Spec owner | `specs/`, `contracts/`, `e2e/`, `src/ui/close-dialog.ts`, `docs/adr/` | What the code must mean |
| Verification owner | `scripts/`, `eslint.config.js`, `tsconfig*.json`, `.dependency-cruiser.cjs`, `stryker.config.json`, `playwright.config.ts`, `evals/` | That the gates catch what they claim to |
| Policy owner | `.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, the agent-config and supply-chain files in [trusted-merge.md](trusted-merge.md#lane-d-paths), merge-lane policy | Who and what may change what |
| Auditor | Samples auto-merged lanes ([trusted-merge.md](trusted-merge.md#audits-and-statistics)) | Catching drift; never the PR's launching operator |
| Agent operator | Launches agents | Every PR they launch; cannot approve their own launch |

## RACI per human-owned path

R = responsible, A = accountable (approves), C = consulted, I = informed.

| Path | Spec owner | Verification owner | Policy owner | Agent operator |
|---|---|---|---|---|
| `specs/`, `contracts/`, `e2e/`, workflow models | A | C | I | R (drafts) |
| `docs/adr/` | A | C | C | R (drafts) |
| Gates and their config (`scripts/`, lint, type and layer config) | C | A | I | R (drafts) |
| `.github/`, `.claude/`, `AGENTS.md`, agent config | I | C | A | R (drafts) |
| Dependencies (`package.json`, `pnpm-lock.yaml`, `renovate.json`, `osv-scanner.toml`) | I | C | A | R |

## Solo projects

One person may hold every role, but say so in `.github/CODEOWNERS` and here. One rule never bends:
**the auditor of a PR is not its operator**, and the person who launched an agent does not approve
its PR (Stripe's rule: every agent PR is reviewed by an engineer other than the one who launched
it; self-reported). In a solo project that means lane D and audits wait for a second person or a
scheduled review session; they are never self-approved.

## Ownership

- At least two humans per human-owned path, as a team handle (`@org/spec-owners`). GitHub accepts
  any one listed owner, a team owner needs write access, and the last matching line wins (official).
- Microsoft found that many low-expertise contributors to a component went with more post-release
  failures (study): few, named owners per path.
- Next step: one place to set the owner handle, and a tidy check that every human-owned path in
  `AGENTS.md` has a CODEOWNERS line naming a team, not a single user.

## Review capacity

- Lane D and audit samples get a first response within **24 working hours** (Google's expectation,
  guideline).
- A reviewer's queue is capped at what they can read in **at most 60 minutes a day, at most 400
  lines per sitting** (vendor-sourced, so a starting value).
- When lane D plus audits exceed that, the controller **holds** lane-D PRs; it never lowers the bar.
- Measure first-response time and lane-D queue age weekly ([delivery-metrics.md](delivery-metrics.md)).

## On-call (once the app is deployed)

- At least 8 people for a single-site rotation, or 6 per site for two sites; otherwise declare
  **business hours only, no pager** (Google SRE, guideline).
- At most 25% of anyone's time on call and at most 2 incidents per 12-hour shift, with a postmortem
  when exceeded.
- Everyone on call at least once a quarter, so they stay in touch with production.
- The rotation is drawn from spec and verification owners, not from agent operators alone.
- A quarterly Wheel of Misfortune drill replays a past incident's stored history through the core.
- Ops and incident agents propose; humans decide ([operations.md](operations.md)).

## Keeping your skills

Skill atrophy is measured, and it depends on how the AI is used. In a randomized trial, developers
using AI scored 50% against 67% on a later quiz, worst on debugging; those who asked for
explanations kept 65% or more, those who delegated fell below 40% (study, 2–7 people per pattern).
Training and instructions do not prevent automation bias (study); aviation and process control
prescribe regular hands-on practice instead (study, FAA guidance). No intervention has been tested
on software skills yet.

- **Hand-written core each cycle:** people write the types, unions and state models of new
  features, and at least one decider change each per month without an agent.
- **Explain the fix:** every lane-D PR carries a "why this is correct" paragraph written by a
  person. Agents may answer questions, not draft it.
- **Tutor, not generator,** when learning an unfamiliar area: ask for concepts and explanations.
- **Drills:** the quarterly incident drill, plus a quarterly "debug without an agent" exercise on a
  surviving mutant from the Stryker report.
- **Calibration:** auditors note whether they would have approved before seeing the evidence.
- Review data flow, Effects, accessibility and dependency changes yourself; those are the judgments
  the machines can't make. Track the share of human-written lines per person per quarter as a
  health signal, never a target.
