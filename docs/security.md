# Security: agents, tokens and the supply chain

**Status:** the agent-config paths are human-owned (CODEOWNERS, `.claude/settings.json`), tidy
refuses hidden characters, CI scans new commits for secrets (gitleaks) and audits the workflows
(zizmor), and the gate checks advisories (osv-scanner) and licences. The sandbox, tokens and
repository settings below are yours to set up. Research: lc-03 (Dec 2026); links in
[sources.md](sources.md#lifecycle).

## Threat model

An agent reads text it didn't write (issues, PR bodies, review comments, dependency READMEs, web
pages, MCP output, CI logs) while holding tools and a token. **No prompt-injection defence is
measured as reliable:** adaptive attacks broke 12 published defences, most at over 90% success
(study). The one provable design, CaMeL, completed 77% of tasks against 84% undefended (study, read
once). So the controls here are architectural.

**No control on this page is measured.** Each is here because a named attack would have failed
against it, not because anyone measured its effect.

### The Rule of Two, per agent context

Meta's rule (guideline): in one session an agent holds at most two of (A) untrusted input,
(B) sensitive systems or private data, (C) the power to change state or talk to the outside.

| Agent context | Untrusted input | Sensitive access | Acts outward | Rule |
|---|---|---|---|---|
| Local authoring agent | yes (dependencies, web, MCP) | the repository only, no production credentials | pushes a branch | sandbox with an egress list; never `bypassPermissions` outside a VM |
| CI agent on issues or PRs | yes | `GITHUB_TOKEN` | comments, pushes | read-only token, triggered only by users with write access, no secrets in the job |
| Reviewer or triage agent | yes | none | comments only | no write token at all |

### Injection paths, one real incident each

| Path | Incident | Tag |
|---|---|---|
| Issue text through an MCP server | A public issue made an agent on the GitHub MCP server leak private-repo data into a public PR (May 2025) | vendor ⚠ (Invariant sells guardrails) |
| Issue text into a CI agent | `claude-code-action`'s write-access check let any GitHub App through; one issue could leak the OIDC token-request credentials (fixed January 2026) | guideline (researcher) |
| CI triage of user issues, auto-trusted workspace config | `run-gemini-cli` GHSA-wpqr-6v78-jr5g, CVSS 10.0: remote code execution through prompt injection, plus auto-trust of `.gemini/` in headless mode | official |
| Project config that runs before trust | Claude Code CVE-2025-59536: project code ran before the trust dialog was accepted (fixed 1.0.111) | official |
| Project-local MCP config | Codex CLI CVE-2025-61260: project `.mcp` entries loaded and ran with no approval (fixed 0.23.0) | vendor ⚠ (Check Point) |
| Malware driving the local agent | The malicious Nx releases (August 2025) ran `claude --dangerously-skip-permissions`, `gemini --yolo` and `q --trust-all-tools` to hunt for secrets | vendor ⚠ (Snyk) |
| Persistence in agent and editor config | Mini Shai-Hulud (May 2026) added a `SessionStart` hook to `.claude/settings.json` and a `folderOpen` task to `.vscode/tasks.json`; removing the package and rotating credentials was not enough | guideline (CSA) |
| Invisible characters in rules files | The Rules File Backdoor hid instructions with zero-width and bidi characters (read once) | vendor ⚠ |

## What the repository enforces

- **Agent config is lane D.** The paths in [trusted-merge.md](trusted-merge.md#lane-d-paths) need
  the owner's review (CODEOWNERS) and make the session ask or refuse (`.claude/settings.json`);
  `scripts/agent-settings.test.ts` checks the settings match `AGENTS.md`. Their git ids are in
  the evidence file.
- **Hidden characters fail tidy** (`scripts/hidden-chars.ts`): U+200B–U+200F, U+202A–U+202E,
  U+2060–U+2064, U+2066–U+2069, U+FEFF and the Tags block U+E0000–U+E007F (hidden ASCII text), in
  every tracked text file.
- **Config that runs code is allow-listed in tidy** (`scripts/agent-config.ts`): `.claude/settings.json`
  registers only `PreToolUse`, `PostToolUse` and `Stop` hooks, each one script under
  `.claude/hooks/`; no `.vscode/tasks.json` task runs on folder open; every git hook `entry` in
  `.pre-commit-config.yaml` is the gate, gitleaks, typos or a tool the gate runs, and any `rev:` is
  a full commit id.
- **Git hooks are fast feedback, not a control.** `--no-verify`, `SKIP=`, `core.hooksPath` or never
  installing them skips them, and some agent tools skip them by default. The required `gate` check
  in CI is the gate. `.claude/hooks/before-bash.sh` refuses the easy skips (`--no-verify`, `-n`,
  `HUSKY=0`, `SKIP=`, `core.hooksPath`, `.git/hooks`); it is a speed bump, since a deny rule or a
  guard matches text, not intent.
- **Secrets:** gitleaks 8.30.1 (binary checked by SHA-256) scans the commits each CI run adds;
  `.claude/settings.json` denies reading `.env*`. Push protection is a repository setting
  ([repository-setup.md](repository-setup.md#checklist-for-a-new-project)). A false positive is
  handled [below](#a-gitleaks-false-positive).
- **Workflows:** zizmor audits `.github/workflows/` in the `gate` job; every checkout sets
  `persist-credentials: false`; every action is pinned to a commit; `permissions: contents: read`
  at the top, with `id-token` and `attestations` granted only to the job that signs.
- **Dependencies:** [repository-setup.md](repository-setup.md#toolchain-and-supply-chain) (cooldown,
  trust policy, osv-scanner, licences, Renovate). LLMs invent package names: 19.7% of recommended
  packages did not exist, and 43% of those came back in all ten repeats of a query, so an attacker
  can register them (study). A new dependency is always a human decision.

## A gitleaks false positive

gitleaks' `generic-api-key` rule fires on a key name that contains a keyword and a value with
enough entropy: in a test drive, a corpus file's therapist id matched, because "therapist"
contains "api" (the-rapi-st); so did this page's first draft, which quoted that line. `pnpm gate` doesn't run gitleaks, so it shows up in CI first; the CI log prints each
finding, redacted, with its fingerprint. When gitleaks is installed, run it before you push, on the
commits you are about to add:

```bash
gitleaks git --verbose --redact --log-opts="origin/main..HEAD" .
```

CI scans every commit the PR adds (`BASE..HEAD`), so a follow-up commit that changes the value
doesn't clear the finding, and force-pushing is not allowed. Fix it in a follow-up commit instead,
with one of these two files at the root. gitleaks reads both from the checkout, so a PR could hide
its own leak with them: both are owner-approved (CODEOWNERS, `.claude/settings.json`).

- **One finding:** add its fingerprint, printed with the finding as
  `<commit>:<file>:<rule>:<line>`, as a line of `.gitleaksignore`. It covers that line in that
  commit only, which is enough when a later commit of the PR removes the line. When the line stays,
  drop the commit (`<file>:<rule>:<line>`): a squash merge or a merge queue makes a new commit that
  CI on `main` scans again, and a commit-bound line doesn't cover it.
- **A value shape that keeps coming back:** a `.gitleaks.toml` that keeps the default rules and
  allows only that shape, in that folder. `condition = "AND"` makes both the path and the regex
  required; without it either one alone allows the line.

  ```toml
  [extend]
  useDefault = true

  [[allowlists]]
  description = "therapist ids in the event corpus are names, not secrets"
  condition = "AND"
  paths = ['''^contracts/events/''']
  regexTarget = "line"
  regexes = ['''"therapist": "[A-Za-z0-9_-]+"''']
  ```

Never allow a whole rule or a whole folder. Both files were checked against gitleaks 8.30.1, the
version CI pins.

## Sandbox recipe

1. Turn on Claude Code's sandbox with `allowUnsandboxedCommands: false`, so a command that fails in
   the sandbox is not retried outside it. The sandbox is off by default and covers shell commands
   only, not file tools, MCP servers or hooks (official).
2. Allow only `registry.npmjs.org` for this stack. Do **not** allow `github.com` broadly: Anthropic's
   docs say broad domains "can create paths for data exfiltration" (official).
3. Run `bypassPermissions` or any unattended agent only in a VM or microVM (a devcontainer with the
   reference firewall, or Docker Sandboxes), with no host secrets mounted. A VM has its own kernel;
   the sandbox is "not a complete isolation boundary" (official) and has had a CVSS 10.0 escape
   (CVE-2026-39861, fixed in 2.1.64).
4. Keep the agent binary up to date; sandbox escapes are still being found.
5. Check the setting names against the sandboxing docs when you write them; they change.

## Tokens and workflows

- Agents push as a **GitHub App** (installation tokens expire after one hour, official), never with
  a personal access token: fine-grained PATs may have no expiry unless an org policy sets one.
- Never use `pull_request_target` (GitHub blocks it by default in public repositories since
  2026-12-02) and never set `allowed_non_write_users`.
- Never run a **headless agent** (`claude -p`) on a checkout of an untrusted PR branch: headless
  sessions show neither the trust dialog nor the `.mcp.json` prompt (read once).
- Run AI review and security-review actions only on trusted PRs; neither is hardened against
  prompt injection.

## Transcripts are plaintext

Claude Code keeps session transcripts in plaintext under `~/.claude/projects/` for 30 days by
default (official). A secret an agent reads is now on disk. Agents run without production
credentials, and a secret that reached a transcript is rotated.

## Not built yet

- A CI check that fails a PR touching the lane-D paths without the owner's approval, and one that
  flags a lockfile diff adding a package name (slopsquatting). CODEOWNERS plus required review is
  the enforcement until the merge controller exists.
- Weekly `trufflehog git file://. --results=verified --fail` as a scheduled job (it calls providers'
  APIs with each candidate, so never in the PR gate).
- `actions/dependency-review-action@v5` with the licence list, on public repositories.
- Workflow lockfiles (GitHub ranks them above SHA pinning, read once); check the syntax first.
