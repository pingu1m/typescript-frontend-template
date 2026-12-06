# Repository setup

The settings below live in GitHub and in your accounts, not in files, so the template can't apply
them. Do them when you create a project. Until branch protection is on, the human-ownership layer is
advisory.

**On a free personal account, a private repository can't have** rulesets or branch protection
(the API answers HTTP 403, "Upgrade to GitHub Pro or make this repository public"), secret scanning
or push protection (HTTP 422), or signed evidence. There, code-owner review, required checks and
push protection stay advisory until the repository is public or on a paid plan; everything else
below works.

## Checklist for a new project

1. **Create from the template with Copier**, never with GitHub's *Use this template* button (its
   unrelated history can never take a template update). The command, and why it has this form:
   [template-sync.md](template-sync.md#creating-a-project).
2. **Set ownership:** Copier already wrote `name` in `package.json`, the README and the owner in
   `.github/CODEOWNERS`; set the owner in `specs/` by hand. Then work through
   [Starting a new project](#starting-a-new-project) below.
3. **Branch protection on `main`** (a ruleset; the JSON below is the copy-paste form):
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
     The merge queue needs a repository owned by an organization; add it in the ruleset's settings
     page there.

   ```bash
   cat > ruleset.json <<'JSON'
   {
     "name": "main",
     "target": "branch",
     "enforcement": "active",
     "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
     "rules": [
       { "type": "deletion" },
       { "type": "non_fast_forward" },
       {
         "type": "pull_request",
         "parameters": {
           "required_approving_review_count": 1,
           "require_code_owner_review": true,
           "dismiss_stale_reviews_on_push": true,
           "require_last_push_approval": false,
           "required_review_thread_resolution": false
         }
       },
       {
         "type": "required_status_checks",
         "parameters": {
           "strict_required_status_checks_policy": false,
           "required_status_checks": [{ "context": "gate" }, { "context": "e2e" }]
         }
       }
     ]
   }
   JSON
   gh api -X POST repos/OWNER/REPO/rulesets --input ruleset.json && rm ruleset.json
   ```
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
    `dependencies` (a label that doesn't exist is not added by a form, official):

    ```bash
    for label in needs-triage needs-clarification relation:equivalence relation:same-contract \
      relation:bug-fix relation:new-behavior lane-d dependencies; do
      gh label create "$label" --repo OWNER/REPO --force
    done
    ```

## Starting a new project

The ledger is an example; the table below lists every place that encodes it (the doc-path check
reads its Where column, so keep it complete). Replace each with your domain, keep the shape, and run
`pnpm gate` after each step.

**Step 0, when the product has a backend:** read the backend's spec first and build on it. Copy its
scenarios into `contracts/<domain>/` with one lock per file, the way `contracts/api/` copies its
OpenAPI file; the copy loop and the rule for a backend spec still in draft are in
[spec-governance.md](spec-governance.md#one-contract-two-repositories), and the gate hashes every
copy against its lock. Two specs for one domain written side by side drift apart within the hour.
Switching `contracts/api/` to the backend's OpenAPI file waits for step 2 below: the switch lands
in the implementation PR, with the example's removal, because the template's docs name the
ledger's API copy and the ledger's adapter stops type-checking against the new routes
([contracts/api/README.md](../contracts/api/README.md#switch-to-your-own-backend)).

**The order that keeps `main` green:**

1. **Spec PR** (owner-approved): `specs/<domain>.md` with `Status: draft`, your scenarios, and, if
   ready, the journey. The gate lists the evidence it names as pending instead of failing
   ([spec-governance.md](spec-governance.md#draft-and-approved-specs)). The event corpus
   (`contracts/events/<domain>/`) waits for step 2, with the code that writes it: the gate fails a
   draft spec that has one. A later change to the approved spec keeps it approved
   ([changing an approved spec](spec-governance.md#changing-an-approved-spec)). Give every test you cite a
   title of its own: a title the example's spec also cites fails, so a new spec can't pass on the
   ledger's tests.
2. **Implementation PR:** the code and tests the spec names, and the one-line spec edit
   `Status: approved`, which makes every missing piece of evidence a failure again. This PR also
   **removes the example**: delete `specs/ledger.md`, `contracts/ledger/`, `contracts/events/ledger/`
   and the example's code in one change, and, with a backend, switches `contracts/api/` to its
   OpenAPI file. Order its commits so each one type-checks: stub the screens first (delete the
   example's `src/ui/` files and leave `App.tsx` and `main.tsx` rendering a placeholder), so `tsc`
   is green before the core, the adapter or a cheap slice is rewritten under it.

**Deleting the example corpus once.** The append-only check compares with `origin/main`, and Copier
put the template's corpus on `main` in the first commit, so deleting it fails until the owner allows
it: list the exact files in `append-only-bootstrap.txt` under `.github/`, one path per line (`#` starts a
comment). The check then accepts deleting a listed file, never editing one; a folder line matches
nothing, so your own corpus files beside them stay protected. Without the file nothing may be
deleted. It lives under `.github/`, so CODEOWNERS routes it to the owner and agents can't edit it
(`.claude/settings.json`). The owner writes it with:

```bash
git ls-files contracts/events/ledger > .github/append-only-bootstrap.txt
```

The removal PR needs the file, because the check compares that PR with `origin/main`, where the
corpus still exists. Delete it (the owner, since it is under `.github/`) in the first PR after the
removal merges, so a listed path that ever comes back is protected again. A merged plan that names it moves into a `done/` folder
in `plans/` rather than being edited ([plans/README.md](../plans/README.md)).

| What | Where | What to do |
|---|---|---|
| The spec | `specs/ledger.md` | Write `specs/<domain>.md` with the owner; keep a `replay-matches` invariant naming your replay property |
| Acceptance scenarios | `contracts/ledger/`, `contracts/ledger/basic.scenario`, `contracts/README.md` | New scenarios in the same format; point the glob in `src/domain/contracts.test.ts` at your folder (spec-evidence counts a cited `.scenario` only in a folder some test's `import.meta.glob` runs); update the table in `contracts/README.md` |
| The golden event corpus | `contracts/events/ledger/`, `contracts/events/README.md`, `src/app/corpus.test.ts` | Delete the folder's files through the allowance above; add `contracts/events/<domain>/v1/` with your first stored history, and describe it in the README (READMEs here are editable; only the JSON files are append-only) |
| The pure core | `src/domain/` | New status, command, event and error unions, `decide`, `evolve`, `replay`, value types |
| Core evidence | `src/domain/properties.test.ts`, `src/domain/spec-table.test.ts`, `src/domain/account.test.ts`, `src/domain/money.test.ts`, `src/domain/contracts.test.ts` | One property per spec law and a boundary table per command |
| The trust boundary | `src/app/codec.ts`, `src/app/codec.test.ts` | Schemas for your events; keep a stored-history fixture per format version |
| The shell | `src/app/handle.ts`, `src/app/store.ts`, `src/app/simulation.test.ts` | Storage key, command handling; the simulation must still catch the broken stores. Uniformly random requests may never reach the racy states of your rules (the retry-by-id-order store stopped failing in a test drive); generate requests the way real clients send them, for example one member per client |
| The service seam and the HTTP adapter | `src/app/ledger-service.ts`, `src/api/`, `contracts/api/`, `src/api/http-store.ts`, `src/api/http-store.test.ts`, `src/api/schema.d.ts`, `src/testing/ledger-server.ts` | **Backend contract published:** switch `contracts/api/` to it in the implementation PR that removes the example ([contracts/api/README.md](../contracts/api/README.md#switch-to-your-own-backend)), then rename the service and adapter to your domain. **No backend contract yet:** delete `src/app/ledger-service.ts`, `src/api/http-store.ts`, `src/api/http-store.test.ts`, `src/api/schema.d.ts`, `src/testing/ledger-server.ts` and the two files in the next row, and remove the `openapi-fetch` dependency (knip flags it once nothing imports it; owner-approved). Keep `contracts/api/README.md` (it holds the switch recipe) and the domain-free `src/api/json.ts`, `src/api/http.ts` and their tests. With no lock and no types file the `api-contract` gate passes. When the contract arrives, the same switch recipe works from here and lists what to bring back from the template. The template-owned configs (`.dependency-cruiser.cjs`, `vite.config.ts`, `stryker.config.json`, `eslint.config.js`, CI) name `src/api` and need no edit |
| The API contract | `contracts/api/ledger.openapi.json`, `contracts/api/ledger.openapi.lock.json` | Your backend's file and lock, or nothing (row above) |
| Test builders | `src/testing/`, `src/testing/ledger.ts` | Builders and generators for your values |
| Screens and the workflow model | `src/ui/`, `src/ui/close-dialog.ts`, `src/ui/CloseAccount.test.tsx`, `src/ui/messages.test.ts` | Your screens; one XState model per consequential workflow (owner-approved). A model lands with its first use, because knip fails on a file nothing imports. With no model at all, knip flags `xstate` and `@xstate/react` as unused: remove them (owner-approved) |
| The journey | `e2e/journey.spec.ts` | Your main journey, with the axe-core scans (owner-approved) |
| The skill and its eval | `.claude/skills/decider-core/SKILL.md`, `evals/decider-core/tasks.json`, `evals/README.md` | Point the examples and prompts at your domain. `scripts/skill-eval.test.ts` (template-owned) needs the task ids `screen-only` and `new-domain`, and the screen-only task's `src/ui/` pattern must still match `useEffect`; replace the ledger's `balance` in that pattern with your own derived field, and rename other tasks in `evals/README.md` too. With a backend that owns the rules, phrase the rule task as following a backend rule change ([evals/README.md](../evals/README.md#decider-core)) |
| Protected paths | `.claude/settings.json`, `.github/CODEOWNERS` | They name the example's files (`codec.ts`, `close-dialog.ts`, the reference tests); add your equivalents. In `.claude/settings.json` keep the example's entries too: `AGENTS.md` (template-owned) still lists them, and `scripts/agent-settings.test.ts` requires every listed path there; an entry for a file that no longer exists weakens nothing |
| Descriptions | `README.md`, `ARCHITECTURE.md`, `index.html`, `ops/slo.yaml` | The README's purpose line, the codemap, the page title, the SLO file's service name and spec. Copier already set the package name |

**After deleting a file, search for its path** (`git grep -n` with the path): the doc-path check
reads the docs, not comments in `src/`, and a doc comment naming a deleted file reads as true.

**What you don't edit:** the manual in `AGENTS.md` and `docs/` is template-owned and arrives with
`copier update`. It shows the example's files by name; once `specs/ledger.md` is gone, the doc-path
check lets those pages keep naming any path in the Where column above. `README.md`,
`ARCHITECTURE.md`, `plans/` and the `contracts/` READMEs describe your project, so their paths are
always checked.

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
brew install gitleaks                     # 8.30.1, as CI; the pre-commit git hook calls `gitleaks`
pnpm hooks                                # once per clone: prek (pinned in package.json) installs the git hooks
```

The git hooks are fast feedback only; the required `gate` check in CI is the gate. Nothing installs
them for you: no `prepare` script, because pnpm runs it on every install, CI included.

The gate also calls `osv-scanner` (2.7.1): download it from the project's GitHub release, check it
against the release's `osv-scanner_SHA256SUMS`, and put it on `PATH`. CI installs the same version
through `taiki-e/install-action`, which checks the SHA-256 recorded in its pinned manifest. On macOS
or Linux (set `asset` to your platform's file name from the release page):

```bash
asset=osv-scanner_darwin_arm64   # or osv-scanner_linux_amd64, osv-scanner_darwin_amd64, ...
gh release download v2.7.1 --repo google/osv-scanner --pattern "$asset" --pattern osv-scanner_SHA256SUMS
grep " $asset\$" osv-scanner_SHA256SUMS | shasum -a 256 -c -   # must print "OK"
chmod +x "$asset" && mv "$asset" ~/.local/bin/osv-scanner && rm osv-scanner_SHA256SUMS
```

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
