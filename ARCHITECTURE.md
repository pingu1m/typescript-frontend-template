# Architecture

## Codemap

| Folder | Layer | Job (one sentence) | Must not import |
|---|---:|---|---|
| `src/domain` | 1 | The pure decision core: commands in, events out, state replayed from events. | Anything outside `src/domain`: no npm package, no Node builtin, no DOM |
| `src/app` | 2 | The imperative shell: parse stored data, load history, ask the core, append events; the `LedgerService` port and the telemetry port. Owns every effect. | `src/ui`, `src/api` |
| `src/ui` | 3 | React screens that send commands and render the replayed state. | `src/api` |
| `src/api` | adapter | `HttpStore`: the shell's `LedgerService` port over the backend's HTTP contract, with types generated from `contracts/api/`. | — (only `src/main.tsx` and tests import it) |
| `src/main.tsx` | — | Wires the browser's `localStorage` store and the telemetry port into the app. | — |
| `src/testing` | — | Builders and fast-check generators for tests. | Imported only by tests |
| `scripts/` | — | The project's tooling: the gate, tidy with its doc-path, hidden-character and plan-tier checks, spec-evidence, spec-ears, the licence check, bundle-budget, evidence and the bundle, the skill-eval grader. Run by Node 24 directly. | Anything in `src/` |
| `e2e/` | — | The one Playwright journey with axe-core. | — |
| `contracts/` | — | Human-owned contracts: scenarios, the golden event corpus, the copied OpenAPI file and its lock. | — |
| `ops/` | — | `slo.yaml`: the SLO values, read by people until an alerting tool exists. | — |
| `public/` | — | Copied into the build as is: `_headers`, the cache rules. | — |

Layers are enforced by dependency-cruiser (`.dependency-cruiser.cjs`); the core's purity also by
its own tsconfig (`tsconfig.domain.json`, no DOM or Node types) and an ESLint block
(`domain/purity`).

## Enforcement choices

Why layers, and why dependency-cruiser (research of 2026-12-02; *evidence* means a primary source
was checked, *opinion* means it is our judgment):

- **Layers (domain, app, ui), not Feature-Sliced Design.** Opinion. FSD's own docs and blogs say
  it adds overhead on small projects, and no study measures FSD on defects, maintainability or
  duplication. If features multiply, adopt FSD's one rule rather than its seven layers: imports go
  down, features don't import each other, each feature exposes one public entry file.
- **dependency-cruiser stays; no switch to eslint-plugin-boundaries or Nx.** Opinion. All three can
  express "layer A may not import layer B". Evidence covers what each does (boundaries: element
  patterns plus allow/disallow policies as ESLint errors; Nx: project tags, and it needs the Nx
  project graph, with a permissive default until tags are added), but **no source compares their
  speed or false positives**. Here `depcruise src scripts` takes under a second and finds no false
  positives. Rules are default-forbid by shape: the allowed direction is the only one left open.
- **knip runs in its default mode**, with no `knip.json`: see
  [docs/code-quality.md](docs/code-quality.md#dead-code).
- **Duplication is watched, not blocked**: no gate is proven to reduce it; see
  [docs/code-quality.md](docs/code-quality.md#duplication).

## Data flow

```
 user ──click──▶ src/ui ──submit(command)──▶ src/app ──load──▶ Web Storage (JSON text)
                   ▲                            │  └─ codec.ts: Zod parse → LedgerEvent[]
                   │                            ├─ replay(events) → Account     (src/domain)
                   │                            ├─ decide(account, command) → events | error
                   │                            └─ append(expectedLength, events) → store
                   └──useSyncExternalStore(store.subscribe, store.load)──┘
                        render: replay(history) → status, balance, history list
```

The screen never holds a copy of the account in React state. It subscribes to the store and
replays the history during render, so a reload, another tab or a retry all show the same truth.

## Where non-event-sourced code goes

Every domain here is event-sourced, but a real product also has parts that are not. Use the decider
when the history or the invariants matter, and a plain shape otherwise. This is opinion, from lc-01
([docs/persistence.md](docs/persistence.md)); no study tests it.

| Concern | Shape |
|---|---|
| Auth | Shell code that produces an `Actor` value passed into commands. The core never sees tokens |
| Integrations (payments, email, analytics) | A port in `src/app` with an adapter. On a backend, outbound calls go through an outbox written in the same transaction as the events, each with an idempotency key |
| Admin screens over reference data | Plain typed rows and a form; no decider |
| Reporting | Projections of the event history, or views over them; never a query over raw events in a request path |
| Telemetry | The shell only ([docs/operations.md](docs/operations.md)) |

## Invariants

The approved invariants live in [`specs/ledger.md`](specs/ledger.md). Each one names the evidence
that checks it: a property test, the spec-table check, a contract scenario, a component test, the
state-model paths or the browser journey. The same contract scenarios run against the Rust core in
`pingu1m/rust-template`.

## Why this shape

See [ADR 0001](docs/adr/0001-functional-core.md) and
[the functional patterns](docs/functional-patterns.md). In short: when decisions live in pure,
total functions over small types, most changes can be checked by machines (types, properties,
contracts, models), so humans review specifications instead of diffs.

## Evidence

`pnpm evidence` writes `target/evidence/evidence.json`: the commit and tree, Node, pnpm and
TypeScript versions, the lockfile id, the git ids of the human-owned policy files, and every
gate's result and time. In CI the last job, `evidence`, wraps it with every job's result into
`target/evidence/bundle.json` and, on public repositories, signs the bundle with a GitHub artifact
attestation.
