# Spec package: ledger

- **Owner:** @pingu1m
- **Status:** approved
- **Version:** 3 (2026-12-05): the rejection and retry rules are also stated as EARS requirement
  rows; no meaning changed. Version 2 (2026-12-01): retries are recognized by exact command id,
  not by id order
- **Implemented by:** `src/domain` (rules), `src/app` (store), `src/ui` (screens). The same rules
  are implemented in Rust by `pingu1m/rust-template`; both pass `contracts/ledger/basic.scenario`.

This is the human-approved meaning of the ledger. Agents implement and test against it; they never
change it. A change here is a **semantic change** and needs the owner's review.

## Contract

An account is `unopened`, `open { balance }` or `closed`. Every command carries a client-chosen id,
used as an idempotency key; ids are unique per account but need not arrive in order.

| Command | Allowed when | Effect | Rejected with |
|---|---|---|---|
| `open` | unopened | becomes open with balance 0 | `already-open`, `account-closed` |
| `deposit N` | open, N > 0, balance + N ≤ 2^64 − 1 | balance += N | `not-open`, `zero-amount`, `balance-overflow`, `account-closed` |
| `withdraw N` | open, N > 0, N ≤ balance | balance −= N | `not-open`, `zero-amount`, `insufficient-funds`, `account-closed` |
| `close` | open, balance = 0 | becomes closed | `not-open`, `non-zero-balance`, `account-closed` |

A command whose id already produced events is a **no-op** (safe retry). A rejected command records
nothing, so retrying it decides again.

**Why version 2:** version 1 treated any id lower than the last accepted one as already processed.
The concurrency simulation showed that two clients racing could then lose a command silently: one
client's lower id lands after the other's higher id and is reported as a no-op although it was never
applied. The simulation in this repository keeps that version-1 rule as a test double and checks it
is still caught.

## Requirements

The contract table above in EARS form, one behavior per row, for the rules an implementer most
often gets wrong.

| Id | Requirement (EARS) | Evidence |
|---|---|---|
| `R1` | IF a `withdraw N` command asks for more than the balance THEN THE SYSTEM SHALL reject it with `insufficient-funds`, naming the balance and the requested amount | test `withdrawing more than the balance is rejected with both amounts` |
| `R2` | WHEN a command arrives whose id already produced events THE SYSTEM SHALL decide it as a no-op with no new events | test `an applied command id is a no-op` |
| `R3` | IF a command is rejected THEN THE SYSTEM SHALL append no event to the stored history | test `a rejected command appends nothing` |
| `R4` | WHILE the account is closed, WHEN an `open` command arrives THE SYSTEM SHALL reject it with `account-closed` | test `a closed account rejects everything` |

## Invariants and the evidence for each

| Id | Invariant | Evidence |
|---|---|---|
| `conservation` | balance = accepted deposits − accepted withdrawals, never below zero | property `balance is deposits minus withdrawals` |
| `withdraw-conserves` | an accepted withdrawal lowers the balance by exactly N | property `an accepted withdrawal lowers the balance by exactly the amount` (amounts up to 2^64 − 1) |
| `deposit-conserves` | an accepted deposit raises the balance by exactly N | property `an accepted deposit raises the balance by exactly the amount` (amounts up to 2^64 − 1) |
| `replay-matches` | replaying the stored events reproduces the live state | property `replaying the log reproduces the state` |
| `idempotent-retry` | re-sending a command that produced events changes nothing | property `retrying an applied command is a no-op` |
| `no-lost-commands` | under any interleaving of concurrent clients, every command reported applied is stored exactly once and the history replays | simulation `concurrent clients never lose or duplicate commands`, which must also catch `the simulation catches a store without the version check` |
| `decide-matches-spec` | for every status and command, the outcome is exactly the one in the contract table | table check `decide matches the spec` (every status and command at the boundary amounts) |
| `accepted-events-replay` | every event the rules accept can be applied | property `every accepted event replays` |
| `closed-is-final` | nothing is recorded after `closed` | property `nothing follows a close` |
| `error-codes` | rejection codes are stable | contract `contracts/ledger/basic.scenario` |
| `history-is-parsed` | a stored history that is not exactly the event format is refused, never replayed or overwritten | `src/app/codec.test.ts`, `a corrupt saved history is reported and offers no actions` |

## Screens and workflows

| Id | Invariant | Evidence |
|---|---|---|
| `confirm-before-close` | the screen sends `close` only after an explicit confirmation; cancelling sends nothing; a double click sends one command | state model `src/ui/close-dialog.ts`; `every modelled path of the close dialog matches the machine`, `confirming twice closes once` |
| `screen-shows-replay` | the screen shows the replay of the stored events, including after a reload and after a change in another tab | `a change saved by another tab shows up`, journey `a customer runs the whole account lifecycle` |
| `accessible-journey` | the main screen and the close dialog have no serious or critical axe-core violations | journey `a customer runs the whole account lifecycle` |

## Examples and counterexamples

The executable examples are in `contracts/ledger/basic.scenario`. Counterexamples that must stay
rejected: withdrawing more than the balance, closing with money left, any change after close,
zero-amount moves.

## Assumptions

- Amounts are whole minor units from 0 to 2^64 − 1 (the Rust core's `u64`), held as `bigint`.
  They are stored as decimal strings, because a JSON number above 2^53 − 1 loses precision before
  any parser sees it. Currencies and rounding are out of scope.
- Command ids are opaque strings of 1 to 64 letters, digits, `-` or `_`. The screen uses UUIDs; the
  scenario's numbers are valid ids too.
- One account per event stream, kept in the browser's Web Storage. Concurrency is handled by the
  store's optimistic length check (`src/app/store.ts`). Web Storage has no compare-and-set, so two
  tabs writing in the same instant can still race; a shared server-side store must make that check
  atomic.
- This repository samples and enumerates; it proves nothing for every input. `rust-template`
  proves the per-command laws with Kani and checks a Lean reference model of this spec; here the
  laws are properties over the whole amount range plus an exhaustive table at the boundaries.
- The set of applied ids grows with the account's history; bounding it (for example, a retry
  window) would be a future spec change.
