---
name: spec-review
description: Review a spec PR read-only and post one PR comment with at most 10 correctness findings (premise, contradictions, missing edge cases, unenforceable assumptions, terms used two ways). Never edits the spec and is never a failing check. Use when a PR changes specs/ or contracts/, or when asked to review a spec.
---

# spec-review

## When to use

A PR changes `specs/` or `contracts/` (a **new behavior** spec PR, usually at `Status: draft`),
or someone asks for a second read of a spec before the owner approves it. The gate already checks
form (`pnpm spec-ears`) and evidence (`pnpm spec-evidence`); this review looks for what those
can't: wrong meaning. It is advice to the owner: LLM requirement reviewers catch about half of
expert-found issues and raise many false flags (study), so it never blocks a merge.

## Rules

- **Read-only.** Never edit the spec, the contracts or the code. Post exactly one PR comment
  (`gh pr comment <number> --body-file <file>`); never request changes or fail a check.
- **At most 10 findings, correctness only.** No style, wording or formatting notes. Each finding
  quotes the row id or exact sentence, says what is wrong, and gives the concrete input or case
  that shows it. Drop any finding you cannot tie to a quoted line. Fewer than 10 is fine, and so
  is none: never pad the list. A finding may quote several places (a row, a non-goal and an
  interview answer) in one cell. For something missing, quote the row or section that should own
  it (the contract table's row for the command, or the Edge cases table) and name what it lacks.
- **Read the whole spec first,** the issue it answers (the spec links it; the spec-interview's
  questions and the owner's answers are that issue's comments), the domain's `contracts/`
  scenarios, and the other specs it touches. Check claims against the repository; an unverifiable claim is
  unproven, not true.

## Part 1: the premise

- Does this behavior answer the issue, or a different problem? Is any part already in another
  spec or covered by an existing command?
- Is the domain's purpose and its non-goals clear enough that an implementer won't build the
  wrong thing?
- How would anyone know it works: does every requirement name evidence that would fail if the
  behavior were wrong?

## Part 2: soundness

- **Contradictions** between rows, between a row and the contract table, or with another spec:
  the worst defect a spec can have.
- **Solved or relocated:** a row that moves the hard case elsewhere ("the store handles it",
  "the backend rejects it") without a row that owns it.
- **Unenforceable assumptions:** behavior that depends on a caller, a clock or a human doing the
  right thing, with nothing that checks it. Does any assumption hide a trust boundary?
- **Each check as a unit test for the English:** completeness (every command, every state),
  clarity (one reading only; a term used two ways), consistency, and edge cases (0, max, empty,
  duplicates, retries, after a terminal state).
- **Template questions:** does every error code in the contract table have a counterexample in
  a scenario or an `IF … THEN` row? For a contract given by reference (rule rows that cite the
  backend's copied scenarios), look for it in those copies; a code no copy exercises is a finding
  for the backend owner, not a scenario the frontend should write. Is every invariant one that would hurt if broken?
- **Interview answers:** an answer on the issue that reached no row, non-goal or assumption is a
  finding; quote the answer.
- **A pending rule against existing scenarios:** for each new rejection code or limit, find every
  existing scenario line with the same command (`git grep`) and check that the new code's place
  in the Rejected with order keeps its expected result. The contract test can't see this until
  the code exists ([spec-governance.md](../../../docs/spec-governance.md#changing-an-approved-spec)).
- **With a backend:** compare the spec's rule rows and the copied scenarios in `contracts/<domain>/`
  with the backend's spec at the commit the locks name. A rule the frontend states that the backend
  spec doesn't, or states differently, is a finding.
- **With a backend, the copies:** check each copy's SHA-256 against its lock
  (`shasum -a 256 <copy>`), and byte-compare it with the backend's file at the lock's `commit`
  (`gh api "repos/<source>/contents/<path>?ref=<commit>" -H 'Accept: application/vnd.github.raw'
  | diff - <copy>`). A copy that differs is a finding.
- **With a backend, the OpenAPI file** in `contracts/api/` (or the backend's, at the locks'
  commit): a frontend's main risks sit there, outside every scenario. Check that a row or
  assumption owns each of: the command id the client must send (and what a retry with the same id
  returns), every response status the client can get (400, 409, 422, 500, and a 200 whose outcome
  is a no-op), and 64-bit integer fields that a JavaScript `number` or `Date` can't hold exactly.

## The comment

```markdown
## Spec review (advisory)

<one or two sentences: is the premise right, and the single most important finding>

| # | Row or sentence | Problem | Case that shows it |
|---|---|---|---|
| 1 | `R3` | ... | ... |
| 2 | `R5`, non-goal 2, interview Q4 | ... | ... |

Verified: <each check that found nothing, in one line, such as "lock hashes and copies match the
backend at <commit>">.

Not reviewed: <anything you could not verify>.
```
