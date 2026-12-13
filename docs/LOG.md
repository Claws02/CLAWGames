# Work log: CLAWGames

Newest first. One entry per piece of work, written in the same PR as the work:
what was done, how it was checked, and what's left. Plans live in [`STATUS.md`](STATUS.md).

## 2026-12-13 · Computers and iPads

- **Did:** The arcade now fits and plays on a laptop and an iPad. Menu screens (home, quick play grid, solo, trophies, players, golf, party, rooms and results) use the whole window with a centered column, so the scrollbar sits at the window edge; on wide screens (900 px and up) the grid shows more columns and the home screen is two columns (logo and PARTY on the left, everything else on the right). Game card previews open as a centered dialog from 700 px up. New `src/arcade/DeskKeys.js`, only on a computer (mouse or trackpad, `body.desk`): Escape goes back (or answers No on a confirm), and the keyboard becomes each seat's thumb. P1 is WASD + Space, P2 is arrows + Enter (swapped in side-on games, where P1 is on the right); with one human or in turn-based games either set drives that seat. Keys are relayed as touches into the seat's half of the screen, so every touch game works without game changes; Little Big City and Spark Sprint keep their own keys. Space and Enter also press GOT IT and WE'RE READY on the intro and ready up. The hold page shows a key chart instead of the phone diagram on a computer. Board games (Tabletop, Yatzy, Animal Stack) stop flipping the board between turns on a computer. Also fixed `scripts/build-artifact.js`, which failed on the current `main.js` (it now finds the end of the boot block by matching braces).
- **Verified:** `node --check` on the changed JS; `node scripts/build-artifact.js` builds. A preview build in a cloud browser at 1180×820 (iPad landscape), 820×992 (iPad portrait) and 1440×900 (laptop): home fits with no scrolling in landscape and on the laptop, two columns on wide screens and one column on the iPad portrait; Escape backs out of Seats; the grid is five columns; the card preview is a centered dialog; Claw Pinball vs a bot started from the keyboard alone (Space for GOT IT, Enter for WE'RE READY, Space to ready up) and the hold page showed the key chart. Not run here: `npm run smoke` and the qa probes (no local browser in this session), and the 3D games (the cloud browser draws no WebGL).
- **Left:** On a computer the second player's text in two-player games is still upside down (each game would need its own upright HUD check, as Sumo has in claw-core screen mode). Games where you tap a spot (Shell Game, Memory Match, Grid Recall, Four in a Row, Rhythm Forge lanes) use the mouse, not keys. Run `npm run smoke` and try it on a real laptop and iPad.

## 2026-12-13 · Porta Potty Racer

- **Did:** A new SOLO game: a side-view hill climb in a porta potty on a two-wheel cart (`src/games/potty/`). `Sim.js` is the physics (one rigid body, two sprung wheels, wheel torque that tips the nose up, air control, rocket), seeded hills for five stages (Fairground Field, Desert Dunes, Snowy Slopes, Moon Camp, Volcano Run), coins, fuel cans, big air and flip bonuses. `HubGame.js` is the garage (stages, five upgrades with five levels each: engine, wheels, suspension, fuel tank, rocket) and the race screen (GAS / BRAKE pedals, rocket button, fuel bar, TP streamer). Reaching a stage's flag opens the next one and pays a bonus. Progress is saved on the phone (`Store` key `potty`). Card clip.
- **Verified:** `qa/potty.js` POTTY PASS: with no upgrades the bot clears stage 1 and fails later ones; with every upgrade maxed it clears all five; roof landing ends a run; a can refills fuel; garage locks, buying, saving across a reload; GAS drives and BRAKE stops with real pointer presses; a full run opens stage 2 and banks the coins plus the flag bonus; leaving mid-run banks coins and cleans up. `npm run smoke` PASS, `qa/gamecards.js` PASS (33 solo cards), game audit 0 FAIL.
- **Left:** Feel on a real phone: pedal size, how fast the nose tips up, whether stage 1 is too hard without upgrades for a kid (the bot is a careful driver). Prices and hill heights are in `Sim.js` (`COSTS`, `STAGES`).

## 2026-12-13 · Little Big City (hole game)

- **Did:** Ported Caleb's uploaded "Little Big City / Endless Hole" page into the app as one engine (`src/games/hole/City.js`, seeded city, N holes, rival hole, traffic) with a canvas player (`hole/Play.js`, thumbsticks, split view). Three ways to play: a SOLO card (`hole/HubGame.js`, best size saved), a 2-player split screen in the arcade (P2 can be a bot), and Play Together on any number of phones (`HoleCity.js`, `net:'parallel'`: same city, 60 s, biggest hole wins). Holes can't eat each other for the first 10 s (countdown on screen); after that a hole 12% bigger swallows a smaller one. Card clips for both cards.
- **Verified:** `qa/hole.js` (engine, solo card, 2P vs bot, two phones on one seed) HOLE PASS; `npm run smoke` PASS; `qa/gamecards.js` PASS (now 34 solo cards: the SOLO card plus its arcade high-score card); `qa/rules.js`, `qa/mix.js` PASS; game audit 0 FAIL.
- **Left:** Feel on a real phone (stick size, growth speed), and a real two-phone online round.

## 2026-12-13 · Yatzy: the bonus dial and the bonus burst

- **Did:** Each player's bonus ring is now a dial: it fills round in their colour as the upper boxes add up toward 63, and the number and the totals count up to each new score (0.65 s). Reaching 63 bursts the ring (a pop, a gold glow, ten stars), and a +35 pops out above it and flies into that player's total, which takes it and pops. The card waits for the burst before turning to the next player. Reduced motion turns the animations off. `qaScore(p, card)` is a QA-only export that puts scores on a live card.
- **Verified:** `qa/yatzy.js` ALL OK, `npm run smoke` PASS, arcade audit 0 FAIL. A scratch Playwright run on a 390×844 phone put 18 then 67 on P1's card: the dial filled to 18/63 and then all the way, stars burst, the +35 flew to the chip, and the total went 67 → 102 with no page errors (screenshots checked).
- **Left:** Feel on a real phone (speed of the count-up and the burst).

## 2026-12-12 · Adopt the CLAW repo standard

- **Did:** Added `docs/STATUS.md` (this repo's hand-off), `docs/LOG.md`, the session protocol in `CLAUDE.md` and the `.claude/hooks/docs-check.sh` Stop hook, which stops a session once if it changed files but not these two docs. The old `docs/STATUS.md` (a guide to everything in the arcade plus the shipped table) is now `docs/OVERVIEW.md`; the new STATUS is the short hand-off. docs-check runs after the existing `stop-check.sh`.
- **Verified:** The hook was run against a scratch repo: clean tree passes, a code change without docs is stopped with the message, the second stop is let through, work plus docs passes. Links in moved files were checked with grep.
- **Left:** Default branch switch on GitHub (Caleb). Unmerged branches to review.

## Before this log

The table "What shipped" in [`OVERVIEW.md`](OVERVIEW.md) is the history up to PR #102 (Dec 12, 2026). Git log and PR descriptions have the rest.
