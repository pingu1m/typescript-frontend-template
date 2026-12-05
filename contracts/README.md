# contracts/

Human-owned acceptance contracts. This is where the project's intended behavior is written down in
a form the machine can check.

- **Agents read these files and change them only with the owner's say-so.** `.claude/settings.json`
  makes the agent ask before any edit here, and `.github/CODEOWNERS` requires the owner's review of
  any PR that changes them.
- A failing contract means the code changed behavior. Fix the code, or open a **new behavior** PR
  that changes the contract on purpose and says why.
- Every contract is linked from its spec package in `specs/`.
- The scenario files are shared with `pingu1m/rust-template`: both cores must pass the same lines.
  Keep the format identical so a scenario can be copied between them unchanged.

| Contract | Spec | Checked by |
|---|---|---|
| `ledger/*.scenario` | `specs/ledger.md` | `src/domain/contracts.test.ts` |
| `events/ledger/*/` (golden corpus, append-only) | `specs/ledger.md` (`replay-matches`) | `src/app/corpus.test.ts`, `scripts/append-only.ts` |
| `api/ledger.openapi.json` (copied from `python-template`, with its lock) | the backend's HTTP API | `scripts/api-types.ts` (the `api-contract` gate), `src/api/http-store.test.ts` |
