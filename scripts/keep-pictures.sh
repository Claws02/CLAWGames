#!/usr/bin/env bash
# Put a folder of test pictures on the throwaway branch claude/qa-pictures (one commit, replaced per name),
# where a Claude session can fetch them: keep-pictures.sh <folder> <name>
set -e
src=$(realpath "$1"); name=$2; here=$(git config --get remote.origin.url); auth=$(git config --get http.https://github.com/.extraheader || true)
[ -d "$src" ] || exit 0
for i in 1 2 3 4 5; do
  t=$(mktemp -d); cd "$t"; git init -q; git remote add origin "$here"
  [ -n "$auth" ] && git config http.https://github.com/.extraheader "$auth"
  git config user.name 'github-actions[bot]'; git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
  if git fetch -q --depth 1 origin claude/qa-pictures 2>/dev/null; then git checkout -q -b p FETCH_HEAD; else git checkout -q --orphan p; fi
  rm -rf "$name"; mkdir -p "$name"; cp -r "$src"/. "$name"/; git add -A; git commit -q -m "Pictures: $name" || exit 0
  git push -q origin p:claude/qa-pictures && exit 0
  sleep $((RANDOM % 5 + 2))
done
