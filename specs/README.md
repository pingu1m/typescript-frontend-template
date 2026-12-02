# specs/

Approved specification packages: the human-owned meaning of the system. One file per domain.

Each package has: owner, status and version; the contract; every invariant with the evidence that
checks it (property, contract scenario, state model, journey); examples and counterexamples;
assumptions. On the frontend, a package also lists the screen and workflow invariants (what the user
must be able to do, and what must never happen), because that is where intent mismatch shows up.

Agents may draft changes here only when the owner approves the edit in the session; CODEOWNERS
requires the owner's review on the PR. To change behavior, open a **new behavior** PR that edits the
spec and the matching `contracts/` scenario together, and explain the change. Spec changes are the
main thing a human reviews in this repository.

`pnpm spec-evidence` fails when a package has no `replay-matches` invariant (every domain is
event-sourced) or when an invariant cites a test title or path that does not exist.
