# contracts/api/

`ledger.openapi.json` is a copy of the HTTP contract `python-template` generates; this repository
never writes it. `ledger.openapi.lock.json` records where it came from (`source`, `commit`, `path`)
and its `sha256`.

To update: copy the file from a merged upstream commit, put that commit and the new SHA-256 in the
lock, run `pnpm api-types`, and open the change as owner-approved. The `api-contract` gate fails
when the copy's hash differs from the lock or `src/api/schema.d.ts` differs from what
openapi-typescript generates (`scripts/api-types.ts`).
