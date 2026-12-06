#!/usr/bin/env bash
# After an Edit/Write: syntax-check the JS file that was touched (a few ms).
# PostToolUse exit 2 shows stderr to Claude; the edit already happened, so this is feedback, not a block.
f=$(jq -r '.tool_input.file_path // empty' 2>/dev/null)
case "$f" in
  *.js|*.mjs)
    case "$f" in */vendor/*|*/www/*|*/node_modules/*) exit 0 ;; esac
    [ -f "$f" ] || exit 0
    if ! out=$(node --check "$f" 2>&1); then
      echo "post-edit: syntax error in $f" >&2
      echo "$out" | head -8 >&2
      exit 2
    fi ;;
esac
exit 0
