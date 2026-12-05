# contracts/events/

The golden event corpus: stored histories, exactly as the browser keeps them under
`ledger:history`, that every later build must still read. The sibling templates keep a corpus with
the same layout and rule in their own stored-event envelope; the browser's format differs.

- `ledger/v1/*.json`: one history each, in the codec's version-1 format (`src/app/codec.ts`).
- `ledger/v1/expected-state.json`: for each history, the status, balance (decimal text) and applied
  command ids, in event order, that it replays to.

Files here are **append-only**. `scripts/append-only.ts` (part of `pnpm tidy`) fails the gate when a
corpus file is modified or deleted; `expected-state.json` may only gain keys. A new history version
adds a new folder (`v2/`) and a new case in the codec, never an edit here.

Checked by `src/app/corpus.test.ts`.
