#!/usr/bin/env bash
# Before the agent says it is done: if code changed, the fast gate (`pnpm gate:fast`, the same set
# the pre-push git hook runs) must pass. The full gate (`pnpm gate`) stays a once-per-milestone step.
# After three red runs in a row in one session, let the agent stop so it writes the handoff instead
# of looping.
set -uo pipefail
input=$(cat)
field() { printf '%s' "$input" | sed -n "s/.*\"$1\" *: *\"\([^\"]*\)\".*/\1/p"; }
dir=$(field cwd)
root=$(git -C "${dir:-${CLAUDE_PROJECT_DIR:-.}}" rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0
[ -x node_modules/.bin/tsc ] || exit 0

if git diff --quiet HEAD -- '*.ts' '*.tsx' 'package.json' 'pnpm-lock.yaml' 2>/dev/null \
  && [ -z "$(git ls-files --others --exclude-standard -- '*.ts' '*.tsx')" ]; then
  exit 0
fi

session=$(field session_id | tr -cd 'A-Za-z0-9_-')
blocks="${TMPDIR:-/tmp}/claude-before-stop-${session:-none}"
if output=$(node scripts/gate.ts fast 2>&1); then
  rm -f "$blocks"
  exit 0
fi
count=$(($(cat "$blocks" 2>/dev/null || echo 0) + 1))
if [ "$count" -ge 3 ]; then
  rm -f "$blocks"
  echo "Gate still red after 3 tries. Write the handoff in the plan and stop." >&2
  exit 0
fi
echo "$count" >"$blocks"
printf 'gate fast failed:\n%s\n' "$(printf '%s\n' "$output" | tail -40)" >&2
exit 2
