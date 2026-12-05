# contracts/events/

The golden event corpus: stored histories, exactly as the browser keeps them, that every later
build must still read. One folder per domain (`<domain>/`); the template ships the example's,
`ledger/`, stored under the `ledger:history` key. The sibling templates keep a corpus with the same
layout and rule in their own stored-event envelope; the browser's format differs.

- `<domain>/v1/*.json`: one history each, in the codec's version-1 format (`src/app/codec.ts`).
- `<domain>/v1/expected-state.json`: for each history, the state (for the ledger: status, balance
  as decimal text and applied command ids, in event order) that it replays to.

The JSON files here are **append-only**. `scripts/append-only.ts` (part of `pnpm tidy`) fails the
gate when one is modified or deleted; `expected-state.json` may only gain keys. A new history
version adds a new folder (`v2/`) and a new case in the codec, never an edit here. The READMEs are
documentation and may change.

One exception, for replacing a domain: a domain's whole folder may be deleted in the same change
that deletes its spec (`specs/<domain>.md`), which needs the owner's review. That is how a project
removes the template's `ledger/` corpus
([docs/repository-setup.md](../../docs/repository-setup.md#starting-a-new-project)).

Checked by `src/app/corpus.test.ts`.
