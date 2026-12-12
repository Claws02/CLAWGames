# Work log: CLAWGames

Newest first. One entry per piece of work, written in the same PR as the work:
what was done, how it was checked, and what's left. Plans live in [`STATUS.md`](STATUS.md).

## 2026-12-12 · Adopt the CLAW repo standard

- **Did:** Added `docs/STATUS.md` (this repo's hand-off), `docs/LOG.md`, the session protocol in `CLAUDE.md` and the `.claude/hooks/docs-check.sh` Stop hook, which stops a session once if it changed files but not these two docs. The old `docs/STATUS.md` (a guide to everything in the arcade plus the shipped table) is now `docs/OVERVIEW.md`; the new STATUS is the short hand-off. docs-check runs after the existing `stop-check.sh`.
- **Verified:** The hook was run against a scratch repo: clean tree passes, a code change without docs is stopped with the message, the second stop is let through, work plus docs passes. Links in moved files were checked with grep.
- **Left:** Default branch switch on GitHub (Caleb). Unmerged branches to review.

## Before this log

The table "What shipped" in [`OVERVIEW.md`](OVERVIEW.md) is the history up to PR #102 (Dec 12, 2026). Git log and PR descriptions have the rest.
