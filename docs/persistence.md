# Persistence and data

**Status:** this frontend stores one event history in the browser (`src/app/store.ts`), parsed by a
versioned codec (`src/app/codec.ts`) with a version-1 load test. A server-side store, projections,
migrations and backups belong to a backend built from `rust-template` or `python-template`; they are
summarised here so the frontend's side of each rule is clear. Everything not marked "here" is the
recommended next step. Research: lc-01 (Dec 2026); links in [sources.md](sources.md#lifecycle).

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

A frozen set of old stored events must keep replaying: here, the literal version-1 history in
`src/app/codec.test.ts`. Next step, shared by all three templates: one corpus in an
`events` folder under `contracts/` (a JSON file per old version plus the expected state), a test that every file
decodes, upcasts and replays to that state, a property `upcast(encode(e)) == e`, and a tidy check that
corpus files are append-only (a modified or deleted file fails). Changing `contracts/` is
owner-approved, so the corpus is added in its own spec PR.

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

## The API contract (when a backend exists)

- The backend generates one OpenAPI file in `contracts/` (Axum with utoipa, or FastAPI); its gate
  regenerates it and fails on any diff, and a breaking-change diff (oasdiff) routes to lane D.
- This template generates its types from that file with `openapi-typescript` 7.13.0 pinned
  exactly, plus `openapi-fetch` 0.17.0, and fails the gate if the generated types differ. The
  project is in **maintenance mode** (official), so orval 8 is the replacement path.
- A shared fixture set (integers above 2^53, missing against null, unknown enum values, timestamps,
  error shapes) that the backend serves and this app parses.
- No protobuf until there is service-to-service RPC.

## Where non-event-sourced code goes

See [ARCHITECTURE.md](../ARCHITECTURE.md#where-non-event-sourced-code-goes).
