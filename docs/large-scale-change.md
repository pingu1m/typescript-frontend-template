# Large-scale change and template updates

**Status:** documented only: no codemod folder, no template-sync mechanism. Research: lc-06 (Dec
2026); links in [sources.md](sources.md#lifecycle).

## What the evidence says

- **Fleet change works when it is small, boring and automatic.** Spotify merges about 7,500
  automated changes a week, 75% automerged, only when all tests pass, only in the owner's working
  hours, in cohorts, with alerts when automerged commits start failing (self-reported, 2023).
- **LLM migrations are fast only with a validation loop and a human finishing pass.** Google
  reports 80% AI-authored edits and about 50% less time, with review speed the bottleneck; Airbnb
  moved about 3,500 test files in 6 weeks with a per-file state machine and finished the last ~3%
  by hand (both self-reported).
- **Green CI is not "done".** An agent migrating SQLAlchemy usages across 10 repositories migrated
  45% of them in aggregate, and only 2 of 10 repositories passed all tests afterwards (study).

## Lanes for a large change

| Source of the diff | Lane | Rule |
|---|---|---|
| A deterministic rule committed under a `codemods/<name>/` folder with input and output fixtures and its own test (ast-grep with `ast-grep test`, or ts-morph for TypeScript) | A | Allow-listed source; the gate on the merge candidate decides |
| An LLM-driven migration | B or C per shard | Never lane A. Per-file state machine, validate after every step (types, lint, tests), retry with the errors, a retry cap, a human pass for the tail |

## Done means zero old usages

Each migration commits a **ban rule** on day one, an ESLint `no-restricted-imports` or
`no-restricted-syntax` entry or an ast-grep rule, that fails the gate on any remaining or new use of
the old API. The ban is the progress counter, and Google's "prevent new uses" in one; the migration
is done when it reports zero, not when CI is green. Changing `eslint.config.js` is human-owned.

## Sharding

- One PR per owner area, at most about 20 files or 400 changed lines.
- Roll out in cohorts: one module first, then the rest.
- Automerge only in the owner's working hours.
- Stop the rollout when the shard failure rate passes 10% (opinion; a starting value).
- Size the shard rate to what reviewers can clear, not to what the agent can produce
  ([team.md](team.md#review-capacity)).

## Deprecations

Every deprecation has an owner, a removal date and a ban rule from the first day. Advisory
deprecations "rarely" lead teams to migrate (Google, guideline), so there are none.

## Template updates

A repository created with GitHub's "Use this template" starts as one unrelated commit, so it can
never merge updates back (official). The approach:

1. **Copier** (built: `copier.yml`; how to use it in [template-sync.md](template-sync.md)), which
   regenerates the old and new template versions, diffs them and re-applies the project's changes
   with conflict markers, and runs migrations (official). `_templates_suffix: ".jinja"` means only
   `.jinja` files are templated and the template stays a runnable, gated repository. Two
   questions: `project_name` and `owner` (the README title and CODEOWNERS; `specs/` is not
   templated).
2. **Tag the template** (`v0.y.z`) after every merged change to shared docs, CI or gates, at least
   monthly ([upgrade-cadence.md](upgrade-cadence.md)).
3. **In each project,** a monthly workflow runs `copier check-update`; when behind, `copier update
   --defaults --conflict rej` on a branch, as a PR. Keep update PRs small: one team running about
   190 repositories on one Copier template found big ones "just become stale" (self-reported).
   Never edit `.copier-answers.yml` by hand.
4. **One copy of shared pages.** The language-neutral pages drift across the three templates today.
   Keep one authoritative copy, a lock file with each shared path's SHA-256 in every template, and a
   gate check that each shared file matches its hash.
5. **One Renovate preset** for the template and its projects, so both pin the same action SHAs;
   pinned actions bumped by two parties were the larger of the two conflict sources in that report.
