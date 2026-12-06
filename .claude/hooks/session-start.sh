#!/usr/bin/env bash
# Cloud sessions start from a fresh clone: make sure the claw-core submodule is there.
# SessionStart can't block; anything on stderr is shown to the user only.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
if [ ! -e src/claw-core/README.md ]; then
  GIT_LFS_SKIP_SMUDGE=1 git submodule update --init --depth 1 >/dev/null 2>&1 \
    || echo "session-start: claw-core submodule init failed; run: npm run setup" >&2
fi
echo "claw-tools: $(python3 claw-tools/game_audit.py --version 2>/dev/null || echo missing)"
exit 0
