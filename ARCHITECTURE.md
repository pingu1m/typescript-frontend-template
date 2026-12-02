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
  speed or false positives**. Here `depcruise src` takes about 3 s and finds no false positives.
  Rules are default-forbid by shape: the allowed direction is the only one left open.
- **knip runs in its default mode.** Evidence: knip's docs say to fix configuration hints first,
  then tune `entry` and `project`, and to avoid broad `ignore` (it hides reports without stopping
  analysis). `knip --production` is *not* a replacement: on this template it flags 12 exports that
  tests use. There is no `knip.json` on purpose; add one only for a real false positive, with a
  narrow `ignore*` entry and a reason.
- **No gate here is proven to reduce agent duplication.** Evidence: the only study (one Python
  repository, a preprint) found agent pull requests add about 1.9 times the semantic redundancy of
  human ones with no difference in size or complexity, and tested no gate. Duplication is therefore
  watched, not blocked: see [docs/code-quality.md](docs/code-quality.md#duplication).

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
