#!/usr/bin/env bash
# Before Claude ends a turn: run the checks for whatever changed since origin/main.
# Exit 2 = Claude keeps working and sees stderr. stop_hook_active guards against loops.
input=$(cat)
[ "$(echo "$input" | jq -r '.stop_hook_active // false' 2>/dev/null)" = "true" ] && exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

base=$(git merge-base HEAD origin/main 2>/dev/null || echo HEAD)
changed=$( { git diff --name-only "$base"; git diff --name-only; git ls-files --others --exclude-standard; } 2>/dev/null | sort -u)
[ -z "$changed" ] && exit 0

fail=0; report=""
add() { report="$report$1"$'\n'; }

# Sparkwright (archived): its own 6-layer level checker + the baseline audit (embedded in the arcade shell).
if echo "$changed" | grep -q '^src/arcade/archive/sparkwright/'; then
  if ! out=$(node src/arcade/archive/sparkwright/tools/check.mjs 2>&1); then
    fail=1; add "Sparkwright level checker failed:"; add "$(echo "$out" | tail -6)"
  fi
  out=$(python3 claw-tools/game_audit.py src/arcade/archive/sparkwright --profile embedded 2>&1)
  if [ $? -ne 0 ]; then fail=1; add "Sparkwright baseline audit has FAILs:"; add "$(echo "$out" | grep '| FAIL |')"; fi
fi

# Any other app code: baseline audit of the arcade shell.
if echo "$changed" | grep -v '^src/arcade/archive/sparkwright/' | grep -q -E '^(src|index\.html|css|sw\.js)'; then
  out=$(python3 claw-tools/game_audit.py . 2>&1)
  if [ $? -ne 0 ]; then fail=1; add "Arcade baseline audit has FAILs:"; add "$(echo "$out" | grep '| FAIL |')"; fi
fi

# Colour tokens: contrast + colourblind gate.
for t in $(echo "$changed" | grep -E '(^|/)tokens[^/]*\.json$'); do
  [ -f "$t" ] || continue
  if ! out=$(python3 claw-tools/claw_color.py check "$t" 2>&1); then
    fail=1; add "Colour check failed for $t:"; add "$(echo "$out" | grep FAIL | head -8)"
  fi
done

if [ $fail -ne 0 ]; then
  echo "stop-check: fix these before finishing (or record an accepted exception in GAME_BASELINE.md):" >&2
  echo "$report" >&2
  exit 2
fi
exit 0
