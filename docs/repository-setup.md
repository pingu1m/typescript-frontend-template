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
   (`scripts/workflows.test.ts` fails on any other `uses:` line). Also turn on the Actions policy
   "require actions to be pinned to a full-length commit SHA" (official). Bump a pin on purpose, in
   its own PR, to the newest release at least three days old (the cooldown below), and keep all
   three templates on the same releases.
8. **Secret scanning and push protection:** turn both on (Settings → Code security). They are free
   on public repositories; a private one needs GitHub Secret Protection ($19 per active committer per
   month). Agents push as a GitHub App, so a push-protection block stops the agent; only the human
   owner bypasses, with a reason. CI also runs gitleaks on every run's new commits.
9. **Agent credentials:** agents run without production credentials, push with GitHub App tokens
   (one hour), and work in the sandbox from [security.md](security.md#sandbox-recipe). Never put
   secrets in the repository; anything a Vite app reads at build time (`import.meta.env`) ships to
   every browser.
10. **Renovate:** install the Renovate app; `renovate.json` already holds the policy (below). Create
    the issue-form labels: `needs-triage`, `needs-clarification`, `relation:equivalence`,
    `relation:same-contract`, `relation:bug-fix`, `relation:new-behavior`, `lane-d`,
    `dependencies` (a label that doesn't exist is not added by a form, official).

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

The gate also calls `osv-scanner` (2.7.1): download it from the project's GitHub release, check it
against the release's `osv-scanner_SHA256SUMS`, and put it on `PATH`. CI installs the same version
through `taiki-e/install-action`, which checks the SHA-256 recorded in its pinned manifest.

## One cooldown rule for all three templates

Never install a package version published less than **three days** ago. Three days is the default
in Renovate's best-practices preset and in Dependabot (official), and the malicious releases named in
2026 were pulled within hours. Each template sets it where its package manager allows:
`minimumReleaseAge: 4320` (minutes) in this template's `pnpm-workspace.yaml`, and the same three
days in `rust-template` and `python-template` (see their `docs/repository-setup.md`).

**Bot wait = package-manager floor.** The update bot must wait at least as long as the package
manager's floor, or its PRs fail to lock. Here Renovate's `minimumReleaseAge: "3 days"` in
`renovate.json` equals pnpm's 4320 minutes, and tidy fails if either line changes. Renovate can't
read pnpm's setting, so the two numbers are kept equal by that check. Security updates skip the
bot's wait; if pnpm's floor blocks one, exempt that one package (`minimumReleaseAgeExclude`) in its
own lane-D PR and say why. Never lower the cooldown.

## Toolchain and supply chain

- `pnpm-workspace.yaml` holds the install policy: `minimumReleaseAge: 4320` (no version younger than
  three days), `trustPolicy: no-downgrade` (a version published with weaker trust evidence than an
  earlier one, such as no provenance where the last release had it, fails the install),
  `onlyBuiltDependencies: []` with `strictDepBuilds: true` (no install script runs unless
  reviewed and listed; an unlisted one fails the install), `savePrefix: ''` (exact versions) and
  `engineStrict`. Delayed installs reduce exposure to freshly published malicious versions; they
  don't certify an older version as safe.
- **Vulnerabilities:** `pnpm gate` runs osv-scanner 2.7.1 over `pnpm-lock.yaml`: a known advisory
  against any locked package, runtime or development, fails the gate. `pnpm audit` is not used:
  npm retired the endpoint pnpm 10 calls on 2026-07-15 (vendor report). Accepted advisories go in
  `osv-scanner.toml`, each with its reason and an expiry date, never for a runtime dependency; on
  expiry the gate fails again and the owner looks afresh. When the template moves to pnpm 11,
  `pnpm audit --prod --audit-level high` becomes an option.
- **Licences:** `pnpm gate` checks `pnpm licenses list --json --prod` against one allow-list shared
  by all three templates: MIT, Apache-2.0, Apache-2.0 WITH LLVM-exception, BSD-2-Clause,
  BSD-3-Clause, ISC, Zlib, Unicode-3.0, 0BSD, PSF-2.0 (`scripts/licenses.ts`). Anything else is an
  owner-approved exception recorded in that file with its reason; there are none today.
  Development dependencies never ship, so they are not checked.
- **Renovate** (`renovate.json`): `config:best-practices` (which also pins action digests), a
  3-day wait, `internalChecksFilter: strict`, at most 10 open PRs and 4 an hour, one dependency per
  PR, action bumps grouped weekly. **Lane A automerge** only for patch updates of non-0.x packages
  and pnpm lock-file maintenance, after the wait and every required check (pnpm's floor also applies
  to lock-file maintenance, which Renovate itself does not age-gate). **Never automerged:** major
  updates, actions, Node, pnpm, and the packages that change what the gate checks (TypeScript, ESLint
  and its plugins, typescript-eslint, Vitest, Stryker, fast-check, Playwright, axe, dependency-cruiser,
  knip, prettier, Vite). `renovate.json` itself is lane D.
- **SBOM: not generated yet.** `pnpm sbom` needs pnpm 11; see [release.md](release.md#packaging-provenance-sbom).
  Signed evidence gives SLSA Build L2 on public repositories.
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
