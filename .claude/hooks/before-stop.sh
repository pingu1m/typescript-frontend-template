#!/usr/bin/env bash
# Before the agent says it is done: if code changed, lint, types and tests must pass.
# The full gate (`pnpm gate`) stays a once-per-milestone step; this is the cheap check.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
bin=node_modules/.bin
[ -x "$bin/tsc" ] || exit 0

if git diff --quiet HEAD -- '*.ts' '*.tsx' 'package.json' 'pnpm-lock.yaml' 2>/dev/null \
  && [ -z "$(git ls-files --others --exclude-standard -- '*.ts' '*.tsx')" ]; then
  exit 0
fi

check() {
  local name=$1
  shift
  if ! output=$("$@" 2>&1); then
    printf '%s failed:\n%s\n' "$name" "$(printf '%s\n' "$output" | tail -40)" >&2
    exit 2
  fi
}
check lint "$bin/eslint" --max-warnings 0 .
check types "$bin/tsc" -p tsconfig.json
check types-tooling "$bin/tsc" -p tsconfig.node.json
check tests "$bin/vitest" run --reporter=dot
exit 0
