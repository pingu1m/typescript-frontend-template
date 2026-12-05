# contracts/api/

A copy of the backend's HTTP contract (an OpenAPI file) and its lock. This repository never writes
the copy. The template ships `ledger.openapi.json`, copied from `python-template`, and
`ledger.openapi.lock.json`.

The lock (`<name>.openapi.lock.json`, exactly one here) records where the copy came from: `source`
(the backend repository), `commit` (a merged commit, all 40 characters), `path` (the file in that
repository) and `sha256`. The copy sits here under the same file name as `path`. The `api-contract`
gate (`scripts/api-types.ts`) finds the lock, fails when the copy's hash differs from it, and fails
when `src/api/schema.d.ts` differs from what openapi-typescript generates from the copy. With no
lock and no `src/api/schema.d.ts` (a project without a backend contract yet) it passes.

## Update the copy

Copy the file from a newer merged upstream commit, put that commit and the new SHA-256 in the lock,
run `pnpm api-types`, and open the change as owner-approved.

## Switch to your own backend

When your backend publishes its contract (below, `OWNER/booking-api` publishes
`booking.openapi.json`), replace the template's copy with it. No script changes; the lock names the
file.

```bash
src=OWNER/booking-api
file=contracts/api/booking.openapi.json   # the path in the backend repository
commit=$(gh api "repos/$src/commits/main" --jq .sha)   # or the merged commit you reviewed
name=$(basename "$file" .json)

git rm -q contracts/api/*.openapi.json contracts/api/*.openapi.lock.json
gh api "repos/$src/contents/$file?ref=$commit" -H 'Accept: application/vnd.github.raw' \
  > "contracts/api/$name.json"
sha=$(shasum -a 256 "contracts/api/$name.json" | cut -d' ' -f1)
printf '{\n  "source": "%s",\n  "commit": "%s",\n  "path": "%s",\n  "sha256": "%s"\n}\n' \
  "$src" "$commit" "$file" "$sha" > "contracts/api/$name.lock.json"
pnpm api-types   # regenerates src/api/schema.d.ts from the new copy
pnpm gate
```

`gh api` works for a private backend too, and the redirect avoids `cp` (often aliased to an
interactive `cp -i`). Then adapt `src/api/` to the new types: the compiler shows every place the
example's shapes no longer fit. If the backend names its 64-bit integer schema `Unsigned64`, those
fields become `bigint` and `src/api/json.ts` keeps them exact; another name stays `number` until
`UNSIGNED_64` in `scripts/api-types.ts` names it (lane D). The PR changes `contracts/` and is
owner-approved.
