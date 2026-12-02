# Repository setup

The settings below live in GitHub and in your accounts, not in files, so the template can't apply
them. Do them when you create a project. Until branch protection is on, the human-ownership layer is
advisory.

## Checklist for a new project

1. **Create from the template:** *Use this template → Create a new repository*.
2. **Set ownership:** `name` in `package.json`, the owner in `.github/CODEOWNERS` and `specs/`.
3. **Branch protection on `main`** (a ruleset):
   - Require a pull request before merging.
   - Require status checks: `gate` and `e2e` (add `mutants` once PRs are flowing).
   - Require review from code owners.
   - Block force pushes and branch deletion.
   - Enable the **merge queue**; the CI workflow already runs on `merge_group`.
   - **Plan note:** on a free personal account, rulesets and branch protection only work on
     **public** repositories. A private repository needs GitHub Pro, Team or an organization plan.
4. **Give agents their own identity:** a GitHub App or bot account for agent commits and PRs, with
   no admin rights and no merge rights. If agents push as the owner, "requires code-owner review"
   can't be enforced, because nobody can approve their own PR.
5. **Give the merge controller the only merge credential** (see [trusted-merge.md](trusted-merge.md)).
6. **Signed evidence:** GitHub artifact attestations work on public repositories or organization
   plans; on a private personal repository the CI step skips and the evidence file is uploaded
   unsigned.
7. **Pin actions to commit SHAs** before relying on CI for anything sensitive; the template pins
   major version tags.
8. **Secrets:** agents run without production credentials, with short-lived scoped tokens and
   egress limited to the npm registry and GitHub. Never put secrets in the repository; anything a
   Vite app reads at build time (`import.meta.env`) ships to every browser.
9. **Dependency bot:** if you enable Renovate or Dependabot, keep `minimumReleaseAge` in step (both
   support a release-age delay) and never auto-merge `typescript-eslint`, `eslint-plugin-react-hooks`
   or `typescript` bumps: their rules and diagnostics change in minor releases.

## Local tools

```bash
# Node 24 (see .node-version) and pnpm 10 (the exact version is package.json's packageManager)
corepack enable
pnpm install --frozen-lockfile
pnpm exec playwright install chromium     # for pnpm e2e
cargo install --locked typos-cli          # or brew install typos-cli; the gate calls `typos`
```

## Toolchain and supply chain

- `pnpm-workspace.yaml` holds the install policy: `minimumReleaseAge: 1440` (no version younger than
  a day), `onlyBuiltDependencies: []` with `strictDepBuilds: true` (no install script runs unless
  reviewed and listed; an unlisted one fails the install), `savePrefix: ''` (exact versions) and
  `engineStrict`. Delayed installs reduce exposure to freshly published malicious versions; they
  don't certify an older version as safe.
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
