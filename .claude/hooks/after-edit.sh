#!/usr/bin/env bash
# After every edit: format the file, type-check its project, then lint the file. Exit 2 sends the
# errors back to the agent. The type check is incremental; linting one file takes under 2 s.
set -uo pipefail
input=$(cat)
read_input() {
  printf '%s' "$input" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const i=JSON.parse(s);process.stdout.write(String(process.argv[1]==="cwd"?i.cwd??"":i.tool_input?.file_path??""))}catch{}})' "$1"
}
dir=$(read_input cwd)
root=$(git -C "${dir:-${CLAUDE_PROJECT_DIR:-.}}" rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0
bin=node_modules/.bin
[ -x "$bin/tsc" ] || exit 0

file=$(read_input file_path)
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
