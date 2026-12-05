# Release and deploy

**Status:** the build is deployable as immutable files: `vite build` stamps the commit into the
bundle and writes `dist/version.json`, assets carry content hashes with a one-year immutable cache
rule (`public/_headers`), and the `release-files` gate checks all three. The evidence bundle is
signed. There is no deploy target, watermark, flags or rollout; those sections are the recommended
next step. Research: lc-02 (Dec 2026); links in
[sources.md](sources.md#lifecycle).

## What the evidence says

- **Nobody releases each PR on its own.** Facebook took 1,000+ diffs a day to employees, then 2%,
  then 100%; Slack deploys about 12 times a day through a ~2% canary and 10/25/50/75/100% steps;
  GitHub deploys merge-queue groups through 2% and 20% canaries (all self-reported).
- **Automatic rollback has the best evidence.** Slack cut customer-impact hours about 90% from peak
  and says the big drop came once rollbacks became automatic (self-reported, one company).
- **Deploy frequency with automation did not hurt quality** at Facebook and OANDA (two studies).
  There is **no controlled study** of decoupled against coupled deploy; treat the design as
  well-supported practice, not a measured effect.

## The release rule for this template

- Keep `"private": true` and version `0.0.0`: a deployed app is versioned by **commit SHA**, not
  SemVer. "Release" means "deploy a watermarked SHA".
- The SHA is injected at build time (`import.meta.env.VITE_COMMIT_SHA`, from `COMMIT_SHA` or the
  checkout's `HEAD`, in `vite.config.ts`) and served at `/version.json`; every telemetry event
  carries it as `release`, so an error report names the exact build. Built.
- Require Conventional Commit PR titles (squash merges make the title the commit) with a PR-title
  check in CI, next to the trailer check [delivery-metrics.md](delivery-metrics.md) proposes.
- The sibling templates use a release PR (release-plz in `rust-template`, release-please in
  `python-template`) because they ship libraries or CLIs.

## The watermark: deploy only what passed everything

1. A workflow `verify-main.yml` on push to `main` runs the deep jobs (`e2e`, full `mutants`) and the
   evidence bundle.
2. On success a bot that alone can write it fast-forwards a protected branch `verified` to that SHA
   and records a GitHub deployment status. On failure the branch does not move, and the
   bisect-and-revert rule in [ci-budget.md](ci-budget.md#what-to-do-as-volume-grows) applies.
3. `deploy.yml` runs on `workflow_run` of `verify-main` with `conclusion == success`, checks out the
   `verified` SHA, verifies the attestation with `gh attestation verify`, and deploys through a
   GitHub environment `production` restricted to the `verified` branch, with prevent-self-review on.

## Packaging, provenance, SBOM

- The artifact is `dist/` from `vite build`, uploaded and attested with `actions/attest@v4`
  (`subject-path` plus `sbom-path`). GitHub attestations alone give **SLSA Build L2**; L3 needs the
  build in a reusable workflow (official). Attestations help only if the deploy job verifies them.
- **SBOM: skipped for now.** The tool that reads pnpm is `pnpm sbom` (CycloneDX or SPDX), which
  needs pnpm 11; this template is on pnpm 10.33. `@cyclonedx/cyclonedx-npm` reads npm's tree, not
  pnpm's, so it is not an option. Add `pnpm sbom --sbom-format cyclonedx --prod --out
  target/sbom.cdx.json` to the `evidence` job when pnpm moves to 11 (also the point to switch the
  vulnerability gate to `pnpm audit`; see [repository-setup.md](repository-setup.md#toolchain-and-supply-chain)).

## Feature flags

Flags carry real debt and one famous failure: Knight Capital reused an old flag name, deployed to
7 of 8 servers, and lost more than $460 million in about 45 minutes (SEC order, official). Uber
built Piranha to delete about 2,000 stale flags (self-reported).

| Rule | Detail |
|---|---|
| Flags are inputs to the core | The shell evaluates flags once per command through OpenFeature (`@openfeature/web-sdk`) and passes an immutable snapshot to `decide`; the core never calls a flag SDK |
| Evaluation never throws | It returns the default on error (OpenFeature spec, official), so the default is part of the spec |
| A registry with a gate check | A `flags.json` with `owner`, `type` (`release`, `ops`, `experiment`, `permission`), `default`, `created`, `expires` |
| Release flags expire | Older than 14 days fails the gate; "a week or two" is Hodgson's guideline |
| Names are never reused | Removed names go to a `retired` list (Knight) |
| A cap | At most 20 active release flags (opinion; a starting value) |
| Tests | Properties run with each flag on and off; the spec table gets a flag column |
| Lanes | New behavior behind a default-off flag can be lane C; turning it on is a release step gated by the canary, not a merge; removing a fully-on flag is an equivalence change, proved by "core with flag on ≡ core without the flag" |

Provider: flagd with a JSON file in the repository, or the in-memory provider in tests.

## Canary and rollback

- **Target:** one cheap host with percent rollout and one-command rollback. Cloudflare Workers
  static assets has gradual deployments, version affinity and rollback (vendor docs, read once).
- **Assets:** content-hashed files with a long immutable cache; `index.html` and `version.json` not
  cached (both built: Vite's hashed names and `public/_headers`); keep the previous deployment's
  assets for at least the longest session (Vercel's 12-hour default, vendor docs,
  is a reasonable floor). Hosts may delete old assets on deploy, so add a `vite:preloadError` handler
  that reloads once (Vite docs, official).
- **API rule for version skew:** never add a required field until every client is updated.
- **Rollback rule:** a failed canary rolls back automatically. Agents never fix forward a failing
  canary. Compare the canary against a control, on at most a dozen metrics starting from the SLIs,
  one canary at a time (Google SRE Workbook, guideline).
- **Preview per PR:** a static preview is cheap; turn it on for every PR.

## Deploy events

`deploy.yml` writes one JSON record per deploy, as a GitHub deployment plus an artifact:
`deploy_id`, `service`, `env`, `sha`, `started_at`, `finished_at`, `kind` (`planned` or
`unplanned`), `rollback_of`, `flag_changes`. This is the deployment stream
[delivery-metrics.md](delivery-metrics.md#how-to-collect-them) needs for change fail rate and rework.
