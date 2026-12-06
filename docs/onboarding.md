# Onboarding

**Status:** for a person joining a project built from this template. Agents start at `AGENTS.md`
instead.

In this repository agents write most of the code and machines check it. Your job is the part
machines can't do: approve what the code must mean (specs, contract scenarios, the close workflow's
model and the browser journey), own the gates, and read the evidence when something looks wrong.

## 1. Install the tools

| Tool | Why | Install |
|---|---|---|
| Node 24 (`.node-version`) | Runs the app, the tests and `scripts/` directly, with no build step | Your version manager (fnm, nvm, mise) |
| pnpm 10 | The only package manager; the exact version is `packageManager` in `package.json` | `corepack enable` |
| typos | The spelling gate calls `typos` | `brew install typos-cli` or `cargo install --locked typos-cli` |
| osv-scanner 2.7.1 | The vulnerability gate calls `osv-scanner` | The GitHub release binary, checked against its `SHA256SUMS` ([repository-setup.md](repository-setup.md#local-tools)) |
| Chromium for Playwright | `pnpm e2e` | `pnpm exec playwright install chromium` |
| gitleaks 8.30.1 | The pre-commit git hook scans staged changes for secrets | `brew install gitleaks` or the GitHub release binary |
| git and the GitHub CLI (`gh`) | Branches, PRs, CI status | Your package manager |

Then, in a clone:

```bash
pnpm install --frozen-lockfile   # exact versions from pnpm-lock.yaml, install scripts blocked
pnpm hooks                       # git hooks, once per clone (prek, from package.json)
pnpm gate                        # every gate, about 20 seconds
```

Git hooks (prek, `.pre-commit-config.yaml`): a human installs them once per clone with `pnpm hooks`. Agents never install, skip or edit hooks, and never use `--no-verify`; CI is the gate either way. The pre-commit hook checks staged files in about a second (merge markers,
large files, private keys, secrets, format, spelling, the lockfile when it changed); the pre-push
hook runs `pnpm gate:fast`.

## 2. Run the gate

`pnpm gate` runs prettier, tidy (including the doc-path and hidden-character checks),
spec-evidence, spec-ears, typos, osv-scanner over `pnpm-lock.yaml`, the licence allow-list, `tsc` on three
projects, ESLint, dependency-cruiser, knip, Vitest, the production build and the bundle budget, and
stops at the first failure. CI runs the same list
(`GATES` in `scripts/gate.ts`) in the `gate` job, plus the `e2e`, `mutants` and `evidence` jobs.
The single checks:

```bash
pnpm tidy            # file size, comments, suppressions, guard config, doc paths
pnpm spec-evidence   # every invariant names evidence that exists
pnpm spec-ears       # every requirement row is one EARS sentence
pnpm e2e             # the browser journey with axe-core
pnpm mutants --mutate src/domain/account.ts
```

## 3. Approve a spec change

Only you change meaning. A PR marked **new behavior** edits `specs/` and `contracts/` (or
`src/ui/close-dialog.ts`, or the journey in `e2e/`); CODEOWNERS routes it to you, and everything
else in it is checked by machines. Review it like this:

1. Read the spec diff first, not the code: the contract table, the invariant rows and their
   `Evidence` column, the version.
2. Read the scenario diff in `contracts/`: each new line is an example a stranger could check by
   hand. Ask for one that exercises each new error code. The same scenarios run in the sibling
   templates, so keep the format identical.
3. Check that each new invariant names a test of its own. In a spec PR the spec is
   `Status: draft` and the gate lists the tests not written yet as pending; the implementation PR
   sets `Status: approved`, and from then on a green `gate` check means the names resolve, not
   that the tests are strong.
4. For a workflow or journey change, read the state model or the journey steps as the intended
   behavior: they are the expected result the browser checks against.
5. Approve only the meaning. The code is approved by the required checks.

[spec-governance.md](spec-governance.md) explains why the spec is the weak point and what a good
spec row looks like.

## 4. Read the evidence

Each CI run uploads two files: `evidence` (from the `gate` job) and `evidence-bundle` (from the
last job, signed with an artifact attestation on public repositories).

`evidence.json` (`ts-pr-evidence/v1-lite`):

| Field | What to check |
|---|---|
| `change.commit`, `change.tree`, `change.dirty` | The exact commit checked; `dirty` must be `false` |
| `environment` | Node, pnpm and TypeScript versions, the git id of `pnpm-lock.yaml` |
| `policy` | The git id of each human-owned path; a change you didn't expect means a policy file changed |
| `gates` | Each gate's `passed` or `failed` and its time |
| `result` | `passed` only when every gate passed |

`bundle.json` (`ts-pr-evidence-bundle/v1-lite`):

| Field | What to check |
|---|---|
| `commit` | The commit the last job checked out; the gate evidence must name the same one |
| `jobs` | Each CI job's result: `success`, `failure`, `cancelled` or `skipped` (`mutants` runs on pull requests only) |
| `gate` | The whole `evidence.json` above |
| `result` | `passed` only when `gate` and `e2e` succeeded and no job failed or was cancelled |

What neither file proves: a passing record says the checks ran and passed, not that the specs are
right or that the tests are strong (the mutation score is the hint for that).
[verification-stack.md](verification-stack.md#the-evidence-file) has the details.

## 5. Find your way around

- The **lifecycle map** in [docs/README.md](README.md#lifecycle-map) lists every stage of a
  project's life, the page that covers it, and what the template doesn't cover yet.
- [ARCHITECTURE.md](../ARCHITECTURE.md) is the codemap.
- [repository-setup.md](repository-setup.md) lists the GitHub settings to configure and the
  files to change when you start a new project.
- [team.md](team.md) names the five roles, who approves which path, the review-capacity rule and
  how to keep your skills; [security.md](security.md) is the agent threat model.
