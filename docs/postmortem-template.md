# Postmortem: <title>

<!--
Copy to a new file per incident. Write one when any of these happen (Google SRE, official):
user-visible downtime or degradation beyond a threshold, any data loss, on-call intervention
(rollback, rerouting), resolution time above a threshold, a monitoring failure, or a single
incident using more than 20% of the 4-week error budget (docs/slo.md). Blameless: name systems
and decisions, not people.
-->

- **Date, duration:**
- **Authors:**
- **Status:** draft | reviewed | actions done

## Summary

## Impact

<!-- Who saw what, for how long, and how much error budget it used. -->

## Root causes

<!-- Each claimed cause links to an entry in Evidence. -->

## Trigger

## Resolution

## Detection

<!-- How it was found, how long that took, and what would have found it sooner. -->

## Evidence

<!--
One entry per claimed cause: log lines, trace ids, a replay of the stored history through the core,
a failing test. Also what would disprove the cause, and whether anyone checked. A cause without
evidence is a hypothesis; say so.
-->

| Claimed cause | Evidence | What would disprove it | Checked? |
|---|---|---|---|

## AI assistance

<!-- Fill this in every time, so the team measures its incident tools instead of trusting vendors. -->

- Tool or skill used (for example `incident-rca`):
- Was its first hypothesis right?
- Wrong actions it proposed, and whether anyone acted on them:
- Time it saved or cost, roughly:

## Action items

| Action | Kind (prevent / detect / mitigate) | Priority | Owner | Issue |
|---|---|---|---|---|

## Lessons learned

- **What went well:**
- **What went wrong:**
- **Where we got lucky:**

## Timeline

<!-- Times in UTC: detection, each decision, mitigation, resolution. -->

## Supporting information
