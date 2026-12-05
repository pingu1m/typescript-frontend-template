#!/usr/bin/env bash
# After every edit: format the file, type-check its project, then lint the file. Exit 2 sends the
# errors back to the agent. The type check is incremental; linting one file takes under 2 s.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
bin=node_modules/.bin
[ -x "$bin/tsc" ] || exit 0

file=$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).tool_input?.file_path??"")}catch{}})')
[ -n "$file" ] && [ -f "$file" ] || exit 0

case "$file" in
  *.ts|*.tsx|*.js|*.cjs|*.json|*.css|*.html|*.yml|*.yaml) "$bin/prettier" --write --log-level silent "$file" ;;
esac

case "$file" in
  */scripts/*|*/e2e/*|*.config.ts) project=tsconfig.node.json ;;
  *.ts|*.tsx) project=tsconfig.json ;;
  *) exit 0 ;;
esac
mkdir -p node_modules/.cache
if ! output=$("$bin/tsc" -p "$project" --incremental --tsBuildInfoFile "node_modules/.cache/$project.tsbuildinfo" --pretty false 2>&1); then
  printf '%s\n' "$output" | tail -40 >&2
  exit 2
fi
if ! output=$("$bin/eslint" --max-warnings 0 "$file" 2>&1); then
  printf '%s\n' "$output" | tail -40 >&2
  exit 2
fi
exit 0
