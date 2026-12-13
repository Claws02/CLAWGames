# Work log: CLAWGames

Newest first. One entry per piece of work, written in the same PR as the work:
what was done, how it was checked, and what's left. Plans live in [`STATUS.md`](STATUS.md).

## 2026-12-13 · Porta Potty Racer

- **Did:** A new SOLO game: a side-view hill climb in a porta potty on a two-wheel cart (`src/games/potty/`). `Sim.js` is the physics (one rigid body, two sprung wheels, wheel torque that tips the nose up, air control, rocket), seeded hills for five stages (Fairground Field, Desert Dunes, Snowy Slopes, Moon Camp, Volcano Run), coins, fuel cans, big air and flip bonuses. `HubGame.js` is the garage (stages, five upgrades with five levels each: engine, wheels, suspension, fuel tank, rocket) and the race screen (GAS / BRAKE pedals, rocket button, fuel bar, TP streamer). Reaching a stage's flag opens the next one and pays a bonus. Progress is saved on the phone (`Store` key `potty`). Card clip.
- **Verified:** `qa/potty.js` POTTY PASS: with no upgrades the bot clears stage 1 and fails later ones; with every upgrade maxed it clears all five; roof landing ends a run; a can refills fuel; garage locks, buying, saving across a reload; GAS drives and BRAKE stops with real pointer presses; a full run opens stage 2 and banks the coins plus the flag bonus; leaving mid-run banks coins and cleans up. `npm run smoke` PASS, `qa/gamecards.js` PASS (33 solo cards), game audit 0 FAIL.
- **Left:** Feel on a real phone: pedal size, how fast the nose tips up, whether stage 1 is too hard without upgrades for a kid (the bot is a careful driver). Prices and hill heights are in `Sim.js` (`COSTS`, `STAGES`).

## 2026-12-12 · Adopt the CLAW repo standard

- **Did:** Added `docs/STATUS.md` (this repo's hand-off), `docs/LOG.md`, the session protocol in `CLAUDE.md` and the `.claude/hooks/docs-check.sh` Stop hook, which stops a session once if it changed files but not these two docs. The old `docs/STATUS.md` (a guide to everything in the arcade plus the shipped table) is now `docs/OVERVIEW.md`; the new STATUS is the short hand-off. docs-check runs after the existing `stop-check.sh`.
- **Verified:** The hook was run against a scratch repo: clean tree passes, a code change without docs is stopped with the message, the second stop is let through, work plus docs passes. Links in moved files were checked with grep.
- **Left:** Default branch switch on GitHub (Caleb). Unmerged branches to review.

## Before this log

The table "What shipped" in [`OVERVIEW.md`](OVERVIEW.md) is the history up to PR #102 (Dec 12, 2026). Git log and PR descriptions have the rest.
