# Spec package: <domain>

<!--
Copy to specs/<domain>.md for a new domain; the copy is owner-approved (CODEOWNERS, the session
asks). `pnpm spec-evidence` skips this template (files starting with `_`) and checks the copy:
every Evidence cell names a test title or path that exists, and a `replay-matches` row is required.
-->

- **Owner:** <!-- @team or @person; set in one place, like .github/CODEOWNERS -->
- **Status:** draft | approved
- **Version:** 1 (YYYY-MM-DD): <one-line reason>
- **Implemented by:** <!-- paths, in backticks; spec-evidence checks they exist -->

## Purpose

## Contract

<!-- Decider domains: the command table (allowed when / effect / rejected with). -->

| Command | Allowed when | Effect | Rejected with |
|---|---|---|---|

## Requirements

<!-- One EARS line per rule. Evidence: a property, test title, contract scenario or model path. -->

| Id | Requirement (EARS) | Evidence |
|---|---|---|
| R1 | WHEN <trigger> THE SYSTEM SHALL <response> | <!-- property or test title in backticks --> |

## Invariants and the evidence for each

| Id | Invariant | Evidence |
|---|---|---|
| `replay-matches` | replaying the stored events reproduces the live state | <!-- your replay property's title, in backticks --> |

## Interfaces

<!-- Links to what the gate checks: a statechart file, an event schema, an API contract. -->

## Non-functional

<!-- Each with a number and a check: bundle budget, accessibility (axe plus a manual row), Web
Vitals targets from docs/slo.md. -->

## Examples and counterexamples

## Assumptions

## Changes

<!-- Per version: ADDED / MODIFIED / REMOVED requirement ids, and why. An accepted version is never
rewritten; a change is a new version. -->
