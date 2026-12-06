# Spec governance

**Status:** spec packages, contract scenarios, the close workflow's state model, the owner-approval
rule, the `spec-evidence` gate (with draft and approved specs) and the `spec-ears` gate are in the template. The spec-adequacy checks below are to
**build** as the project grows.

## Why the spec is the thing humans own

Agents now write most test and proof text, but only *within a given specification*. Writing the
right spec is still weak: in one study only 35.6% of LLM-written specs that passed the verifier were
actually adequate, and 22.7% had no postcondition at all. A test suite that passes against a
weakened spec proves nothing useful. On the frontend this is sharper: the common failure is intent
mismatch, where types pass, screenshots match and the screen still does the wrong thing. So:

- **Humans approve meaning, once, and it is reused** across many PRs. Writing and reviewing a small
  spec takes about 40 minutes; spend that on durable contracts and models, never per PR.
- **Agents may draft spec changes only with the owner's approval,** and every spec change is a
  human-lane PR.
- **The expected result always comes from a human-owned artifact.** A check whose expected value
  the agent wrote in the same change (a new screenshot baseline, a regenerated snapshot, a test that
  recomputes the code's own logic) is not evidence of intent.

## What counts as intent here

| Artifact | Owns | Checked by |
|---|---|---|
| `specs/<domain>.md` | The contract table, invariants, screen and workflow rules, assumptions | `pnpm spec-evidence`; every invariant names its own test, which must exist once the spec is approved |
| `contracts/<domain>/*.scenario` | Executable examples, shared with the Rust core | `src/domain/contracts.test.ts` |
| Workflow models (`src/ui/close-dialog.ts`) | Which steps a consequential workflow allows and forbids | path tests replayed against the component |
| The journey (`e2e/journey.spec.ts`) | The golden path a user must be able to complete | Playwright, in CI |
| Screenshot baselines (when added) | What the screen looks like | a human approves every new baseline |

## From request to PR

Research `lc-05` (Dec 2026); links in [sources.md](sources.md#lifecycle). Requests arrive through
the issue form (`.github/ISSUE_TEMPLATE/change-request.yml`; blank issues are off), which asks for
the relation, the expected behavior as EARS lines ("WHEN … THE SYSTEM SHALL …"), the current error,
the area and the acceptance criteria. Those are the fields that measurably help agents: making
issues underspecified cut agent success from 43.8% to 23.7%, localization and expected behavior
mattered, longer reports and prose repro steps did not, and asking clarifying questions recovered
most of the loss (22.4% to 36.8% against a 41.6% ceiling; studies, preprints).

**From the command line:** `gh issue create` can't fill a YAML issue form (`--template` only reads
Markdown templates), so write the body with the form's headings, which is what the web form
produces, and add the label the form would add:

```bash
cat > issue.md <<'MD'
### Relation to existing behavior

new behavior (needs a spec change, owner approval)

### Expected behavior

WHEN … THE SYSTEM SHALL …

### Current behavior or exact error output

### Where (files, module, spec id)

### Acceptance criteria

### Out of scope
MD
gh issue create --title "[change] …" --label needs-triage --body-file issue.md && rm issue.md
```

**Before coding, classify the request.** If expected behavior, area or acceptance criteria are
missing or contradict `specs/`, ask at most five targeted questions in the issue, label it
`needs-clarification`, and stop. Then:

| Relation | Spec change? | Plan file? | Who approves |
|---|---|---|---|
| equivalence | no ("changing shape does not change meaning") | only if it touches more than one module | machine evidence |
| same contract | no | yes if more than one module | machine evidence |
| bug fix | no if the code is wrong; yes if the spec is wrong (then it is new behavior) | no; a failing test first | machine evidence |
| new behavior | **yes, in a separate spec PR merged first** | yes | spec owner (CODEOWNERS) |

A spec PR changes `specs/` and `contracts/` only. A new spec is at `Status: draft` (below); a spec
that is already `approved` stays approved and marks only its new rows and scenarios pending
([changing an approved spec](#changing-an-approved-spec)). The implementation lands in later PRs
against the merged spec; never edit a spec's meaning and the core in the same PR. The spec edits an
implementation PR makes are `Status: draft` → `approved`, or dropping `pending:` markers and
renaming `.scenario.pending` files; neither changes meaning, and both turn missing evidence into a
failure. This is how Rust
decides "RFC or plain PR" (official). Plans follow [plans/README.md](../plans/README.md).
Specs are tier-independent: they state meaning, never implementation steps. Tier-specific detail
belongs in the plan.

A workflow model (an XState machine like `src/ui/close-dialog.ts`) is intent too, but it is code: a
model file nothing imports yet fails knip (unused file). So its rows go in the spec PR, citing the
model's path and the path tests by title as pending evidence, and the model itself lands with its
first use, in the implementation PR, where the owner reviews it (CODEOWNERS).

### Draft and approved specs

The spec's `Status:` line drives `pnpm spec-evidence`:

| Status | Evidence that does not exist yet | Use |
|---|---|---|
| `draft` | reported as **pending**, not a failure; the gate prints each line as `pending: …` and passes | a new spec's spec PR, before the tests are written |
| `approved` | fails, except in a row marked `pending:` ([below](#changing-an-approved-spec)) | from the implementation PR on |

Anything else on the `Status:` line fails. Both statuses still need a `replay-matches` row and
evidence named in every row, and a test title a spec cites must belong to exactly one test and one
spec: two specs citing the same title fail, so a new domain's spec can't pass on the example's (or
another domain's) same-named tests, and a title two tests share fails as ambiguous. The backticked
repository paths on the `Implemented by` line are checked the same way (pending in a draft). An
evidence cell is any cell under an `Evidence`, `Pinned by` (edge cases) or `Check` (non-functional
rows) header, so a test an edge case names must exist too. When a
draft's evidence all exists, the gate says so: set `Status: approved` in that PR. A spec that stays
draft keeps `main` green but lists its pending evidence on every run, so it is visible, not hidden.

A draft has no event corpus (`contracts/events/<domain>/`): stored events come with the code that
writes them, in the implementation PR. The gate fails a draft that has one, because only a released
spec has a corpus, and setting it back to draft would relax every row at once.

### Changing an approved spec

After release the spec stays `approved`, so every existing row stays strict and the contract and
corpus tests keep running every existing scenario and history. The spec PR (`specs/` and
`contracts/` only) writes the new version:

- **New rows:** start the Evidence cell with `pending:`. Only that row's missing evidence is
  pending; every unmarked row stays strict, and `spec-ears` checks a pending `R<n>` row like any
  other. A pending row whose evidence all exists fails the gate, so the implementation PR drops the
  marker.

  ```markdown
  | `R5` | WHEN a deposit exceeds 10000 THE SYSTEM SHALL ask for confirmation | pending: test `a large deposit asks first` |
  ```

- **A changed row:** keep the approved row as it is and add the new wording as a new pending row
  with its own id; the implementation PR deletes the old row and drops the marker. The approved row
  stays enforced until then.
- **The contract table and Terms:** they have no pending form, so a spec PR doesn't edit an
  existing row in them. Add the new version's row below the old one with `(pending)` at the start of
  its first cell (`` | (pending) `reserve` | … | `slot-taken`, `slot-too-short` | ``) and leave the
  old row as it is; the implementation PR deletes the old row and the marker. Nothing checks these
  tables, so the Changes section names each such row.
- **New scenarios:** name them `contracts/<domain>/<name>.scenario.pending` and cite them by that
  path from a pending row; a `.pending` path counts as missing evidence, so an unmarked row can't
  lean on it. The contract test doesn't run them as contracts, and fails once the core satisfies
  one, so the implementation PR renames it to `.scenario` (and its citation). Never rename an
  existing scenario to `.pending`: it holds, so the same test fails.
- **Check the new rule against every existing scenario by hand.** The contract test only checks
  that a pending scenario does not hold yet; it cannot tell whether the new rule contradicts an
  existing scenario, because the rule has no code yet. In a test drive a new rejection code placed
  before `slot-taken` in the Rejected with order turned an existing line (`5 reserve 3 599 601 =>
  error slot-taken`) into `slot-too-short`, and only the implementation PR found it. So in the spec
  PR, for each new rejection code, `git grep` every scenario line with the same command and an
  `error` result, and check that the new code's place in the order keeps that line's expected
  result; for a new limit, check that no accepted line in an existing scenario breaks it. A conflict
  with a scenario this repository owns is a spec question: change the new rule or its place in the
  order, never an existing scenario. A conflict with a locked copy of a backend scenario is the
  backend's to resolve: its spec PR names the changed line, its implementation PR changes it, and
  this repository copies it again in its own implementation PR
  ([rule changes the backend owns](#rule-changes-the-backend-owns)); the locked copy itself is never
  edited here. `spec-review` checks this too.
- **A new corpus folder** (`contracts/events/<domain>/v2/`) lands in the implementation PR, with the
  codec change that reads it ([persistence.md](persistence.md#golden-corpus)).

The implementation PR writes the evidence, drops every `pending:` marker, renames the pending
scenarios and their citations, and adds the corpus folder; the gate is then strict on the whole
spec again.


Public agent PRs today are about 33% docs, tests, refactors and chores, 24% fixes and 43% features
(classifier labels, study), so most change behavior. Nobody has measured how many PRs keep an
approved contract in a repository with specs; the PR template's `Relation:` line is how this one
measures its own number.

### One checker per spec kind

| Kind | Where it lives | Check |
|---|---|---|
| Decider rules | `specs/<domain>.md` and `contracts/` | properties, the spec table, contract scenarios |
| UI flow | the XState model and its spec rows | model-based path tests |
| Accessibility | the spec's non-functional rows | Playwright with axe; axe finds about 57% of issues by volume (vendor), so keep a manual row |
| HTTP API (from a backend) | an OpenAPI file in `contracts/` | generated types plus a breaking-change diff ([persistence.md](persistence.md#the-api-contract-when-a-backend-exists)) |
| Runtime targets | [slo.md](slo.md) | documented only until telemetry exists |

A new domain starts from `specs/_template.md` (EARS requirement rows, invariants with evidence,
interfaces, non-functional rows, and a Changes section listing ADDED, MODIFIED and REMOVED
requirement ids per version). Copy the formats; don't adopt a spec toolkit.

## Architecture decision records

ADRs are cheap and nearly evidence-free on outcomes: in 921 open-source repositories about 63% of
5,800 ADRs were created already "accepted", and their links to quality metrics were small (study).
So keep them light and tie each to the check that enforces it.

- **Propose one** (status `proposed`, from `docs/adr/0000-template.md`) when a change alters
  structure (layers, packages, the core/shell split), a non-functional choice (security,
  availability, a performance budget), a dependency (any new runtime dependency or toolchain), an
  interface (a published API, the stored-history format, a `contracts/` format), or a construction
  technique (a new framework, tool or gate, or a check removed or weakened). Otherwise a plan's
  decision log is enough.
- Agents may draft; only a human sets `accepted` (CODEOWNERS covers `docs/adr/`). Draft with the
  3–5 most recent ADRs as context, which improved LLM drafts in one study.
- Numbers are sequential and never reused. An accepted ADR is never edited except its Status line;
  a changed decision is a new ADR that supersedes it.
- "Enforced by" names a gate, lint, layer rule or test, or says "review only". Next step: tidy
  checks the shape, that accepted ADRs change only their Status line, and that what "Enforced by"
  names exists.

## The spec package

One file per domain in `specs/`. It holds: owner, status, version; the contract; every invariant
with the evidence that checks it; screen and workflow invariants; examples and counterexamples;
assumptions. `contracts/` holds the executable examples. `pnpm spec-evidence` fails if an approved
spec's invariant names a test title or path that doesn't exist, if a cited title is shared, or if
the `replay-matches` invariant is missing; for a draft it lists the missing evidence as pending.
A title is the first string of a `test(...)` or `it(...)` call, or of the call after
`test.each(...)` or `it.each(...)`; cite a table test by its title as written, placeholders
included (`` `status %i maps to %s` ``). A cited `.scenario` counts only when some test's
`import.meta.glob` runs its folder (`src/domain/contracts.test.ts` for the domain's scenarios), so
copied scenarios in a folder no test reads stay missing.

`spec-ears` fails if a requirement row is not one EARS sentence (`WHEN <trigger> THE SYSTEM SHALL
<response>`, or the WHILE, IF … THEN and WHERE forms) with exactly one SHALL, or if it uses a weak
word (ISO/IEC/IEEE 29148 terms to avoid). Split a requirement with two SHALL clauses into two rows.
A comma inside a backticked code span (a pattern such as `` `^[a-z]{1,64}$` ``) is not read as a
clause comma. It
also fails an approved spec that still has a `[NEEDS CLARIFICATION` marker, and any spec with more
than three (`scripts/spec-ears.ts`).

Keep specs small. Write invariants only for rules that would actually hurt if broken; a handful per
domain is right, dozens is a burden.

## One contract, two implementations

`contracts/ledger/basic.scenario` is byte-for-byte the scenario the Rust template runs (only the
header comment naming the runner differs). When a project has a Rust or Python backend and a
TypeScript frontend sharing rules, keep one scenario file per rule set, run it in every language,
and treat any disagreement as a spec question, not a test to adjust.

## One contract, two repositories

The ledger's scenarios match across the templates because the templates were written together. A
new domain has no such link: a frontend and a backend specified side by side will disagree (ids,
time units, which states exist, where a boundary is strict). So for a frontend with a backend:

1. **The backend owns the domain's spec.** Write `specs/<domain>.md` and
   `contracts/<domain>/*.scenario` there first; the frontend spec PR comes after and refers to it.
   Copy from a commit merged on the backend's `main`. A backend spec still in `Status: draft` is
   fine for the frontend's spec PR.
   **Two approvals, and only one waits.** The frontend's own spec is approved in its implementation
   PR like any other: that PR adds the event corpus, and the gate fails a draft with a corpus. That
   holds while the backend's spec is still draft, because the frontend's rule rows point at the
   locked copies, which pin exactly the rules it implements. What waits for the backend's approval
   is the copy: when the backend approves, copy again from that merged commit. If nothing changed,
   that PR only updates the locks' `commit`; if scenarios changed, it is a spec change of the
   frontend's (below).
2. **The frontend copies the backend's scenarios with a lock,** the same mechanism as
   `contracts/api/`: each file goes into `contracts/<domain>/` unchanged, with one lock per file,
   `contracts/<domain>/<name>.lock.json` (a lock records one `path`), holding `source` (the backend
   repository), `commit` (the merged commit), `path` (the file there) and `sha256`. The frontend's
   own spec adds only screen and workflow rows; its rule rows point at the copied scenarios.
3. **A disagreement is a spec question for the backend owner,** never an edit to the copy. Update by
   copying again from a newer merged commit and updating the locks, as an owner-approved PR.
4. **When the backend's OpenAPI file arrives,** check the spec's Assumptions against it: id
   patterns and lengths, numeric ranges, required fields, error codes. Identifiers that appear only
   in the OpenAPI file are not in any scenario, so nothing else compares them
   ([contracts/api/README.md](../contracts/api/README.md#before-you-build-on-the-copy)).

The copy, from the domain's folder in the backend (here `OWNER/stock-api`, domain `inventory`):

```bash
src=OWNER/stock-api
domain=inventory
commit=$(gh api "repos/$src/commits/main" --jq .sha)   # or the merged commit you reviewed
mkdir -p "contracts/$domain"
for file in $(gh api "repos/$src/contents/contracts/$domain?ref=$commit" \
    --jq '.[] | select(.name | endswith(".scenario")) | .path'); do
  name=$(basename "$file" .scenario)
  gh api "repos/$src/contents/$file?ref=$commit" -H 'Accept: application/vnd.github.raw' \
    > "contracts/$domain/$name.scenario"
  sha=$(shasum -a 256 "contracts/$domain/$name.scenario" | cut -d' ' -f1)
  printf '{\n  "source": "%s",\n  "commit": "%s",\n  "path": "%s",\n  "sha256": "%s"\n}\n' \
    "$src" "$commit" "$file" "$sha" > "contracts/$domain/$name.lock.json"
done
pnpm gate
```

The `api-contract` gate (`scripts/api-types.ts`) hashes every `*.lock.json` under `contracts/`
against the copy beside it (named like the lock's `path`), the way it hashes the OpenAPI copy, so an
edited scenario copy fails with the commit to copy from again.

**Has the backend moved on?** The gate checks each copy against its lock, never the lock against the
backend, so a backend spec change merged after your copy goes unnoticed (in a test drive, 25
minutes after the copy). The gate stays offline on purpose. Run this by hand before a spec PR or a
release. For each lock it prints the files that changed on the backend's `main` since the lock's
commit in the copied file's own folder there, plus `specs/` for a scenario lock, and it prints
nothing when the copies are current. Each lock is compared only against its own folder, so a copy
that did not need to move (an OpenAPI file the rule change left alone) stays quiet after the
scenarios are copied again:

```bash
for lock in $(git ls-files 'contracts/*.lock.json'); do
  node -p "const l = require('./$lock'); [l.source, l.commit, l.path].join(' ')"
done | while read -r src commit file; do
  dir=$(dirname "$file")
  case "$file" in *.scenario) also=specs/ ;; *) also="$dir/" ;; esac
  gh api "repos/$src/compare/$commit...main" --jq ".files[].filename
    | select(startswith(\"$dir/\") or startswith(\"$also\")) | \"$src: \" + ."
done | sort -u
```

A line means: read the backend's change, then copy again with the loop above.

### Rule changes the backend owns

A rule change in a domain the backend owns starts in the backend: its spec PR, then its
implementation PR. The frontend follows, with its own two PRs:

1. **Spec PR (frontend):** pending rows for the new rule and, for each new or changed backend
   scenario, a `.scenario.pending` file the frontend writes itself: the backend's new file's
   contents under a name with no lock, or the changed lines as a new scenario. Locked copies stay
   exactly as the backend shipped them: never edit one, and never rename one to `.pending`, which
   breaks its lock (the `api-contract` gate says so). Leave the old rows strict.
2. **Implementation PR (frontend):** the code, then copy again from the backend's merged commit
   with the loop above (new copies and new locks), delete each frontend-written `.pending` file the
   copies now cover, point the rows at the copies and drop the `pending:` markers. Then search the
   wording for the old rule: `git grep` the changed constants, numbers and words in `src/ui/` (the
   wording table and the screens), and update the approved wording with the code. The gate can't
   see stale wording, because the wording's own test pins the old text; in a test drive a message
   still stated the old rule after gate, mutants and the journey all passed. Wording that names the
   outcome rather than restating the backend's numbers goes stale less often.

A changed backend scenario can't be copied in the spec PR, because the current code fails it; it
lands with the code. The frontend never writes a rule the backend hasn't written: a rule change
the frontend wants is an issue on the backend.

## Two certificates

1. **The spec matches the approved intent** (a human's approval, or equivalence to a trusted
   reference).
2. **The implementation satisfies the spec.**

A PR that leaves approved specs, contracts and models unchanged needs only the second, and machines
can check it. A PR that changes them needs the first, which is a human decision.

## The spec-adequacy gate (to build)

Run on every spec or model change:

1. **No empty promises:** reject invariants with no observable outcome, and specs written while the
   code was being changed by the same agent.
2. **Witnesses and reachability:** every success and error path is reachable; every model state
   has a path to it, and every forbidden event is asserted absent.
3. **Behavioral probes:** approved valid runs are accepted; deliberately wrong outputs and forbidden
   transitions are rejected. Keep some probes hidden from the agent.
4. **Mutation:** mutate the implementation and check the tests reject it (Stryker does this now);
   mutate the spec and check the suite notices.
5. **Assumption inventory:** every assumption in the spec; any growth is a trust-boundary change.

## How the reviewer sees a spec change

Show the changed clauses next to the inputs, outputs, errors, screens and journeys that are newly
accepted or rejected, and the requirement each clause comes from. Ask the reviewer to judge
concrete scenarios, not to approve prose.

## After approval

Approved specs still need production checks: turn the most important invariants into runtime
monitors and rollout metrics (duplicate submissions, completion), because implementations drift
from models in ways tests miss.
