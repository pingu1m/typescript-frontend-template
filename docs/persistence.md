# Persistence and data

**Status:** built here: one event history in the browser (`src/app/store.ts`), parsed by a
versioned codec (`src/app/codec.ts`), with a golden corpus of old histories (`contracts/events/`,
append-only); and a `LedgerService` port (`src/app/ledger-service.ts`) with two adapters, the local
store (the default) and `HttpStore` (`src/api/http-store.ts`), typed from the backend's OpenAPI file
and tested against an in-process stand-in for the backend. The screens still read the local store
directly. A server-side store, projections, migrations and backups belong to a backend built from
`rust-template` or `python-template`; they are summarised here so the frontend's side of each rule
is clear. Research: lc-01 (Dec 2026); links in [sources.md](sources.md#lifecycle).

Evidence caveat: the only empirical study of event-sourcing evolution (Overeem et al. 2021, 19
systems) covers .NET, JVM, PHP, Ruby, Go and Scala; **none is Python, Rust or Node**, and nothing
newer is published.

## Store choice (backend)

| Option | When |
|---|---|
| **Postgres behind the existing store port, with a hand-written adapter** (the recommendation) | Any multi-process service. `UNIQUE (stream_id, stream_version)` gives the optimistic append; a unique violation maps to the existing conflict error |
| SQLite | A single-process service only: one writer at a time, and WAL does not work over a network filesystem (official) |
| KurrentDB | Sound, but a second system to run |
| A framework (Emmett, `eventsourcing`, Marten) | Not as the default: the core is already a decider and the adapter is small |

## The `xid8` read rule

Postgres sequence values are handed out before commit and are not gapless (official), so a reader
that polls by position can skip an event that commits late. Marten shipped exactly this bug in July
2026: a projection reported "caught up" while committed events were unprojected (fixed in 9.16.1).

- Store `transaction_id xid8 DEFAULT pg_current_xact_id()` on every event.
- Read for projections in `(transaction_id, global_position)` order, and only rows with
  `transaction_id < pg_snapshot_xmin(pg_current_snapshot())`.
- Never read by `global_position` alone. The simpler alternative, a table lock on insert, serialises
  writers.

## Event versioning and upcasters

| Rule | Here |
|---|---|
| Start with weak schema plus a version number; upcasters next; copy-and-replace last (the study's advice) | `HISTORY_VERSION` in `src/app/codec.ts` versions the whole stored history |
| In-place changes are additions with defaults only; never rename a field | Applies to the codec's Zod schemas |
| A rename or removal is a new version plus a pure, total upcaster from the old shape | The upcaster lives in `src/app/codec.ts`, runs on read, never rewrites stored data |
| Copy-and-replace needs an ADR: copied events reach projections as new ones and can repeat side effects | — |
| Snapshots carry the schema version and are discarded on mismatch | No snapshots here; histories are short |

## Golden corpus

A frozen set of old stored histories must keep replaying. Built here:

- `contracts/events/ledger/v1/`: histories exactly as the browser stores them (`HISTORY_VERSION`
  1), including the largest amount, unordered numeric ids and the UUID ids the app generates, plus
  `expected-state.json` with the status, balance and applied ids each replays to.
- `src/app/corpus.test.ts` decodes and replays every file and compares it with its expected state;
  the round-trip property in `src/app/codec.test.ts` checks `decode(encode(e)) == e`.
- `scripts/append-only.ts` (part of `tidy`) fails when a corpus JSON file is modified or deleted
  against the merge base with `origin/main`; `expected-state.json` may only gain keys. The one
  exception: files the owner lists in `append-only-bootstrap.txt` under `.github/` may be deleted, which is
  how a project removes the template's example
  ([repository-setup.md](repository-setup.md#starting-a-new-project)).

The backends keep a corpus of the same name in their own stored-event envelope (`stream_version`,
`event_type`, `event_version`, `payload`); the browser's format differs, so the files differ while
the rule is the same. A new history version adds a new folder and a new case in the codec, never an
edit to an existing file.

## Projections (backend)

Delivery is at least once, so handlers are idempotent; each projection's checkpoint is written in
the same transaction as its rows; each is rebuilt alone (truncate its tables and checkpoint, catch
up), because rebuild time is the top operational pain engineers report. Lag is "head minus
checkpoint". Here the screens replay the whole history during render, which is the simplest
projection there is.

## Migrations (backend)

Plain SQL, forward only, append-only files, linted by squawk with `lock_timeout` and
`statement_timeout` set. Expand and contract: one PR is either an expand or a contract, and a contract
names its expand PR and merges only after one deploy of it. Migrations are lane D.

## Backup and restore (backend)

Point-in-time recovery needs continuous WAL archiving; `pg_dump` cannot be part of it (official).
Only a test restore proves a backup (official). Run a monthly restore drill to a scratch instance:
restore to a time, replay every event through the core, compare with the projections, and record
the result. Projections are rebuilt, not backed up.

## Personal data

- Events carry subject ids, never personal data. Personal data lives in a mutable table that can be
  deleted (one studied system did this).
- Crypto-shredding only with an ADR: its key management is costly and its legal status disputed
  (GDPR treats encrypted personal data as still personal data, per a reader note on the source).
- Here the history stays in the user's own browser storage.

## The API contract

Built here:

- `python-template` generates `contracts/api/ledger.openapi.json` from FastAPI (and `rust-template`
  matches it); its gate regenerates the file and fails on any diff.
- This repository keeps a copy in `contracts/api/` under the upstream file name.
  `contracts/api/ledger.openapi.lock.json` records the upstream repository, the commit it was copied
  from, the file's path there and its SHA-256; the `api-contract` gate reads the copy's name from
  the lock and fails when its hash differs, so the copy can only change by copying a merged upstream
  file and updating the lock together (owner-approved paths). A project's own backend replaces both
  files, with no script change
  ([contracts/api/README.md](../contracts/api/README.md#switch-to-your-own-backend)).
- `scripts/api-types.ts` generates `src/api/schema.d.ts` with `openapi-typescript` 7.13.0 pinned
  exactly, and the same gate fails when the committed types differ. The contract's unsigned 64-bit
  integers become `bigint`, and `src/api/json.ts` (domain-free) reads and writes them as exact digits (JSON
  numbers above 2^53 − 1 would otherwise round). openapi-typescript is in **maintenance mode**
  (official), so orval 8 is the replacement path.
- `src/api/http-store.ts` calls the API through `openapi-fetch` 0.17.0 and parses every body with
  Zod at the boundary; a body that breaks the contract is a `bad-response` error, never a guess.
- `src/api/http-store.test.ts` runs the same tests on the local adapter and on `HttpStore` over an
  in-process stand-in for the backend (`src/testing/ledger-server.ts`), then the error mapping, the
  integers above 2^53 and malformed bodies. No live backend runs in CI.

Known gap: the contract's command ids are unsigned 64-bit integers, while the app generates UUIDs.
`HttpStore` refuses a non-numeric id as `invalid-request` before sending it; switching the screens
to the HTTP adapter needs numeric ids or a contract change (owner decision).

Next step: an oasdiff breaking-change check upstream (lane D), and a shared fixture set (integers
above 2^53, missing against null, unknown enum values, timestamps, error shapes) that the backend
serves and this app parses. No protobuf until there is service-to-service RPC.

## Where non-event-sourced code goes

See [ARCHITECTURE.md](../ARCHITECTURE.md#where-non-event-sourced-code-goes).
