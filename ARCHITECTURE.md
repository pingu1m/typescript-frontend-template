# Architecture

## Codemap

| Folder | Layer | Job (one sentence) | Must not import |
|---|---:|---|---|
| `src/domain` | 1 | The pure decision core: commands in, events out, state replayed from events. | Anything outside `src/domain`: no npm package, no Node builtin, no DOM |
| `src/app` | 2 | The imperative shell: parse stored data, load history, ask the core, append events. Owns every effect. | `src/ui` |
| `src/ui` | 3 | React screens that send commands and render the replayed state. | — |
| `src/main.tsx` | — | Wires the browser's `localStorage` store into the app. | — |
| `src/testing` | — | Builders and fast-check generators for tests. | Imported only by tests |
| `scripts/` | — | The project's tooling: the gate, tidy, spec-evidence, evidence. Run by Node 24 directly. | Anything in `src/` |
| `e2e/` | — | The one Playwright journey with axe-core. | — |

Layers are enforced by dependency-cruiser (`.dependency-cruiser.cjs`); the core's purity also by
its own tsconfig (`tsconfig.domain.json`, no DOM or Node types) and an ESLint block
(`domain/purity`).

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
gate's result and time. CI uploads it and, on public repositories, signs it with a GitHub artifact
attestation.
