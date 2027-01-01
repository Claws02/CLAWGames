#!/usr/bin/env bash
# Put what was filmed on the throwaway branch claude/game-videos-out, one commit on its own, so nothing old is carried along.
set -e
src=$(realpath "$1"); here=$(git config --get remote.origin.url); auth=$(git config --get http.https://github.com/.extraheader || true)
[ -d "$src" ] || exit 0
for i in 1 2 3 4 5 6 7 8; do
  t=$(mktemp -d); cd "$t"; git init -q; git remote add origin "$here"
  [ -n "$auth" ] && git config http.https://github.com/.extraheader "$auth"
  git config user.name 'github-actions[bot]'; git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
  if git fetch -q --depth 1 origin claude/game-videos-out 2>/dev/null; then git checkout -q -b p FETCH_HEAD; else git checkout -q --orphan p; fi
  cp -r "$src"/. .; git add -A; git commit -q -m "Takes" || exit 0
  git push -q origin p:claude/game-videos-out && exit 0
  sleep $((RANDOM % 7 + 2))
done
exit 1
