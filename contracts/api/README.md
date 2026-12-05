# contracts/api/

A copy of the backend's HTTP contract (an OpenAPI file) and its lock. This repository never writes
the copy. The template ships *ledger.openapi.json*, copied from `python-template`, and its lock. A
project without a backend contract yet keeps this README and nothing else here.

The lock (`<name>.openapi.lock.json`, exactly one here) records where the copy came from: `source`
(the backend repository), `commit` (a merged commit, all 40 characters), `path` (the file in that
repository) and `sha256`. The copy sits here under the same file name as `path`. The `api-contract`
gate (`scripts/api-types.ts`) finds the lock, fails when the copy's hash differs from it, and fails
when the generated types (*src/api/schema.d.ts*) differ from what openapi-typescript generates from
the copy. With no lock and no types file (a project without a backend contract yet) it passes.

## Update the copy

Copy the file from a newer merged upstream commit, put that commit and the new SHA-256 in the lock,
run `pnpm api-types`, and open the change as owner-approved.

## Switch to your own backend

When your backend publishes its contract (below, `OWNER/booking-api` publishes
`booking.openapi.json`), replace the template's copy with it. No script changes; the lock names the
file. The recipe works from both starting points: the template's ledger copy still here, or the
"no backend contract yet" path of
[repository-setup.md](../../docs/repository-setup.md#starting-a-new-project), where only this README
is left.

```bash
src=OWNER/booking-api
file=contracts/api/booking.openapi.json   # the path in the backend repository
commit=$(gh api "repos/$src/commits/main" --jq .sha)   # or the merged commit you reviewed
name=$(basename "$file" .json)

mkdir -p contracts/api src/api
git rm -q --ignore-unmatch -- 'contracts/api/*.openapi.json' 'contracts/api/*.openapi.lock.json'
gh api "repos/$src/contents/$file?ref=$commit" -H 'Accept: application/vnd.github.raw' \
  > "contracts/api/$name.json"
sha=$(shasum -a 256 "contracts/api/$name.json" | cut -d' ' -f1)
printf '{\n  "source": "%s",\n  "commit": "%s",\n  "path": "%s",\n  "sha256": "%s"\n}\n' \
  "$src" "$commit" "$file" "$sha" > "contracts/api/$name.lock.json"
pnpm api-types   # writes src/api/schema.d.ts from the new copy
pnpm gate
```

The quotes hand the patterns to git, so the `git rm` line matches nothing quietly when the folder
is empty (an unquoted `*` fails in zsh with "no matches found" before git runs). `gh api` works for
a private backend too, and the redirect avoids `cp` (often aliased to an interactive `cp -i`).

**Coming from "no backend contract yet"**, the gate passes after the recipe (nothing imports the
types yet), but nothing calls the backend either. Bring the example's adapter back from the
template commit your project was made from (`_commit` in `.copier-answers.yml`), then rename it to
your domain:

```bash
ref=$(sed -n 's/^_commit: //p' .copier-answers.yml)
for f in src/api/http-store.ts src/api/http-store.test.ts src/app/ledger-service.ts \
  src/testing/ledger-server.ts; do
  gh api "repos/pingu1m/typescript-frontend-template/contents/$f?ref=$ref" \
    -H 'Accept: application/vnd.github.raw' > "$f"
done
pnpm add openapi-fetch@0.17.0   # the template's version; owner-approved
```

- the adapter and its test (*src/api/http-store.ts*, *src/api/http-store.test.ts*): the routes,
  status codes and body schemas are the ledger's, so expect to rewrite most of them against your
  types; the behavior suite that runs on both adapters is the part worth keeping;
- the service port it implements (*src/app/ledger-service.ts*) and the in-process stand-in server
  the adapter test runs against (*src/testing/ledger-server.ts*).

The domain-free helpers stay through the whole path and need no rework: `src/api/json.ts` (exact
64-bit integers) and `src/api/http.ts` (decimal ids, the `{code, message}` error body, body parsing,
`unreachable`). The screens' command ids from `newCommandId` (`src/app/handle.ts`) are already the
decimal 64-bit ids the backends take.

Then adapt `src/api/` to the new types: the compiler shows every place the example's shapes no
longer fit. If the backend names its 64-bit integer schema `Unsigned64`, those fields become
`bigint` and `src/api/json.ts` keeps them exact; another name stays `number` until `UNSIGNED_64` in
`scripts/api-types.ts` names it (lane D). How the built app reaches the backend (one origin or
CORS, and where the URL comes from) is in
[persistence.md](../../docs/persistence.md#calling-the-backend-from-the-browser). The PR changes
`contracts/` and is owner-approved.

## Before you build on the copy

The spec was written before this file arrived. Check the spec's Assumptions against it: id
patterns and lengths, numeric ranges, required fields and error codes. A spec stricter than the
backend (ids `A-Z0-9-` up to 16 characters where the backend takes `A-Za-z0-9_-` up to 64) works
only while every value the backend sends happens to fit; widen the spec or say in it why the
frontend refuses the rest.
