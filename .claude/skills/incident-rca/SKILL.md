---
name: incident-rca
description: Investigate a production incident or alert for this frontend (JavaScript errors, failed loads, Web Vitals regressions, a corrupt stored history) and propose a mitigation with evidence for every claimed cause. Use when an alert fires, a user reports a broken screen, or a postmortem needs a root cause. Proposes PRs or flag flips; never acts on production.
---

# incident-rca

Root-cause agents name the right cause without the evidence for it in about a third of their
"correct" answers (Cloud-OpsBench, study), so every claim here carries its evidence. The playbook
and what pages are in `docs/operations.md`; the write-up is `docs/postmortem-template.md`.

## Steps (stop after 30 tool calls and hand back what you have)

1. **Read the alert and its runbook entry** in `docs/operations.md`. Note the error code
   (`error.type`), the release (`/version.json` once deployed) and the time window.
2. **Pull the evidence by id:** the error-tracker events or traces for the failing session, the
   deploy record for the release, and `evidence.json` and the PR of the last deploy
   (`git log` with its `Agent:` trailer).
3. **Replay the history if state is involved:** take the stored history the user exported (or a
   copy from the error report), add it as a failing case next to the version-1 fixture in
   `src/app/codec.test.ts` or as a property counterexample, and run `pnpm test`. A replay that
   disagrees with the screen is the strongest evidence there is.
4. **Form at most three hypotheses.** For each: the evidence for it (log lines, trace ids, a failing
   test), and the observation that would disprove it. Drop any hypothesis without evidence.
5. **Propose one mitigation:** a revert PR of the culprit (first choice: roll back, don't fix
   forward), or a flag flip, or a fix PR with a failing test first. Every proposal is a PR that
   re-runs the full CI.
6. **Fill the postmortem's Evidence and AI-assistance sections**, including whether your first
   hypothesis was right.

## Never

- Act on production directly: no deploys, no data edits, no credential use. Propose; a human decides.
- Edit `specs/`, `contracts/`, the journey or a gate to make the incident "go away".
- Report a cause without the evidence that supports it.
