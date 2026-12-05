# Upgrade cadence

**Status:** the cooldown and trust policy are applied (`pnpm-workspace.yaml`, `renovate.json`,
both guarded by tidy); the rest is the rule you follow. The same table is in all three templates.
Research: lc-06 and lc-03 (Dec 2026); links in [sources.md](sources.md#lifecycle).

| What | Rule | Why |
|---|---|---|
| Dependency cooldown | **3 days everywhere**: Renovate `minimumReleaseAge: "3 days"`, pnpm `minimumReleaseAge: 4320`. Security updates skip the bot's wait | The default in both Renovate's best-practices preset and Dependabot (official); every malicious release named in 2026 was pulled within hours |
| Bot wait = package-manager floor | The bot never waits less than pnpm's floor, or its PRs fail to lock; tidy checks both numbers | [repository-setup.md](repository-setup.md#one-cooldown-rule-for-all-three-templates) |
| pnpm trust | `trustPolicy: no-downgrade` | Blocks a release that lost its provenance |
| Node | Active or Maintenance LTS only; `.node-version` and `engines` move together, in their own PR | Node's release policy (official) |
| pnpm and TypeScript | Bumped by hand, each in its own PR; never automerged | They change what the gate checks |
| GitHub Actions | Pinned to commit SHAs; Renovate groups action bumps weekly; the same releases in all three templates | One conflict source fewer between template and project |
| Dependency PRs | One dependency per PR; no automerge for toolchain, lint, type-check, test or mutation packages (`renovate.json`) | Small bumps revert cleanly |
| Template | Tag and release the template at least monthly | Projects pull updates in small steps ([large-scale-change.md](large-scale-change.md#template-updates)) |

When a security fix can't wait for the floor, exempt that one package in its own lane-D PR and say
why; never lower the cooldown.
