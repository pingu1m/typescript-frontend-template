# Repository setup

The settings below live in GitHub and in your accounts, not in files, so the template can't apply
them. Do them when you create a project. Until branch protection is on, the human-ownership layer is
advisory.

## Checklist for a new project

1. **Create from the template:** *Use this template → Create a new repository*.
2. **Set ownership:** `name` in `package.json`, the owner in `.github/CODEOWNERS` and `specs/`.
   Then work through [Starting a new project](#starting-a-new-project) below.
3. **Branch protection on `main`** (a ruleset):
   - Require a pull request before merging.
   - Require status checks: `gate` and `e2e` (add `mutants` once PRs are flowing). The `evidence`
     job, which bundles and signs every job's result, is not a required check.
   - Require review from code owners.
   - Block force pushes and branch deletion.
   - Enable the **merge queue**; the CI workflow already runs on `merge_group`. Start with build
     concurrency around 10–20, group size (most PRs per merge) around 5–10, and a status-check
     timeout a little above the gate's p95; raise them as the queue grows and shrink groups when
     group failures rise (official settings; the starting values are opinion, see
     [ci-budget.md](ci-budget.md)).
   - **Plan note:** on a free personal account, rulesets and branch protection only work on
     **public** repositories. A private repository needs GitHub Pro, Team or an organization plan.
4. **Give agents their own identity:** a GitHub App or bot account for agent commits and PRs, with
   no admin rights and no merge rights. If agents push as the owner, "requires code-owner review"
   can't be enforced, because nobody can approve their own PR.
5. **Give the merge controller the only merge credential** (see [trusted-merge.md](trusted-merge.md)).
6. **Signed evidence:** GitHub artifact attestations work on public repositories or organization
   plans; on a private personal repository the CI step skips and the evidence file is uploaded
   unsigned.
7. **Actions are pinned to commit SHAs**, with the release in a trailing comment
   (`scripts/workflows.test.ts` fails on any other `uses:` line). Bump a pin on purpose, in its
   own PR, to the newest release at least three days old (the cooldown below), and keep all three
   templates on the same releases.
8. **Secrets:** agents run without production credentials, with short-lived scoped tokens and
   egress limited to the npm registry and GitHub. Never put secrets in the repository; anything a
   Vite app reads at build time (`import.meta.env`) ships to every browser.
9. **Dependency bot:** if you enable Renovate or Dependabot, give it the same three-day delay as
   the [cooldown rule](#one-cooldown-rule-for-all-three-templates) (both support a release-age
   delay) and never auto-merge `typescript-eslint`, `eslint-plugin-react-hooks` or `typescript`
   bumps: their rules and diagnostics change in minor releases.

## Starting a new project

The ledger is an example; these are the places that encode it. Replace each with your domain, keep
the shape, and run `pnpm gate` after each step.

| What | Where | What to do |
|---|---|---|
| The spec | `specs/ledger.md` | Write `specs/<domain>.md` with the owner; keep a `replay-matches` invariant naming your replay property |
| Acceptance scenarios | `contracts/ledger/`, `contracts/README.md` | New scenarios in the same format; `src/domain/contracts.test.ts` runs them |
| The pure core | `src/domain/` | New status, command, event and error unions, `decide`, `evolve`, `replay`, value types |
| Core evidence | `src/domain/properties.test.ts`, `src/domain/spec-table.test.ts`, `src/domain/account.test.ts`, `src/domain/money.test.ts` | One property per spec law and a boundary table per command |
| The trust boundary | `src/app/codec.ts`, `src/app/codec.test.ts` | Schemas for your events; keep a stored-history fixture per format version |
| The shell | `src/app/handle.ts`, `src/app/store.ts`, `src/app/simulation.test.ts` | Storage key, command handling; the simulation must still catch the broken stores |
| Test builders | `src/testing/ledger.ts` | Builders and generators for your values |
| Screens and the workflow model | `src/ui/`, `src/ui/close-dialog.ts` | Your screens; one XState model per consequential workflow (owner-approved) |
| The journey | `e2e/journey.spec.ts` | Your main journey, with the axe-core scans (owner-approved) |
| The skill and its eval | `.claude/skills/decider-core/SKILL.md`, `evals/decider-core/tasks.json` | Point the examples and prompts at your domain |
| Descriptions | `README.md`, `AGENTS.md`, `ARCHITECTURE.md`, `index.html`, `package.json` | Name, title, codemap |

**The `replay-matches` requirement** lives in `scripts/spec-evidence.ts` (`REQUIRED_INVARIANT`):
every spec must have an invariant with that id, because every domain here is event-sourced. Give
your spec a `replay-matches` row whose evidence is your replay property. Don't rename or remove the
requirement; a spec without it fails `pnpm spec-evidence`.

**CI jobs and required checks.** This template has no Lean, Kani or Aeneas jobs, so there is
nothing to drop for them. `gate` and `e2e` stay required. `mutants` and `mutants-full` are optional;
if you remove `mutants`, also remove it from the `needs` list of the `evidence` job in
`.github/workflows/ci.yml`.

## Local tools

```bash
# Node 24 (see .node-version) and pnpm 10 (the exact version is package.json's packageManager)
corepack enable
pnpm install --frozen-lockfile
pnpm exec playwright install chromium     # for pnpm e2e
cargo install --locked typos-cli          # or brew install typos-cli; the gate calls `typos`
```

## One cooldown rule for all three templates

Never install a package version published less than **three days** ago. Most malicious releases
are reported and pulled within hours to a couple of days, and three days covers that window
(opinion, from incident timelines). Each template sets it where its package manager allows:
`minimumReleaseAge: 4320` (minutes) in this template's `pnpm-workspace.yaml`, and the same three
days in `rust-template` and `python-template` (see their `docs/repository-setup.md`). A dependency
bot and action pins use the same delay. When a fix can't wait, pin the one patched version in its
own PR and say why; don't lower the cooldown.

## Toolchain and supply chain

- `pnpm-workspace.yaml` holds the install policy: `minimumReleaseAge: 4320` (no version younger than
  three days), `trustPolicy: no-downgrade` (a version published with weaker trust evidence than an
  earlier one, such as no provenance where the last release had it, fails the install),
  `onlyBuiltDependencies: []` with `strictDepBuilds: true` (no install script runs unless
  reviewed and listed; an unlisted one fails the install), `savePrefix: ''` (exact versions) and
  `engineStrict`. Delayed installs reduce exposure to freshly published malicious versions; they
  don't certify an older version as safe.
- `pnpm gate` runs `pnpm audit --prod`: a known advisory against a runtime dependency fails the
  gate. Development dependencies are not audited, because they never ship to the browser; review
  their advisories when you bump them.
- The cooldown can bite inside a single package's release: a version of `@playwright/test` old
  enough to install pinned a `playwright-core` released hours later, and the install failed. Pin
  the previous patch rather than excluding the package from the cooldown.
- Bump Node (`.node-version`, `engines`), pnpm (`packageManager`) and TypeScript on purpose, each
  in its own PR.
- **TypeScript is pinned to 6.0.** TypeScript 7 (the native port) is out, but it no longer exposes
  the JavaScript compiler API that typescript-eslint's type-aware rules are built on
  (typescript-eslint 8 supports `>=4.8.4 <6.1.0`). Move when typescript-eslint supports it; the
  type-aware rules are worth more than the faster compiler.
- New dependencies are a human decision: an agent proposes the package, its npm and repository
  links, its weekly downloads and why the platform or existing dependencies don't do.
