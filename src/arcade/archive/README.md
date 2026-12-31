# Archive

Things that were playable and have been retired, kept for the pieces worth reusing.

## Sparkwright (`sparkwright/`, `qa/archive/sparkwright*.js`, `qa/archive/tvrelay.js`)

The engineer platformer, whole: the solo campaign (Home Base and six shifts, `HubGame.js`) and
the party race **Sparkwright Sprint** (`Sparkwright.js`, id `sparksprint`), with its levels,
level checker, docs and card clips (`sparkwright/clips/`). Archived Dec 31 2026 because Caleb
asked. Nothing in the app imports it.

Still works from here, with no arcade: `node src/arcade/archive/sparkwright/tools/check.mjs`
(the level checker), `node src/arcade/archive/sparkwright/tests/devices.test.mjs`, and the
campaign on its own page, `sparkwright/preview.html`. Players' saves (`claw.sparkwright`, the
Sprint's high scores) were left on their devices, so progress is there if it comes back.

**Bring it back**

1. `git revert 5072c23` on a new branch. That one commit is the whole archive: the revert moves
   the folder, clips and probes back and lists the game again. The docs were a separate commit.
   (If the pull request was squash-merged, that commit isn't on `main`: revert the squashed one.)
2. If that conflicts, by hand: move `sparkwright/` to `src/games/` and fix the `../` imports in
   `HubGame.js` and `Sparkwright.js`; move the clips to `assets/clips/` and add both ids to
   `Clips.js`; then copy back from `git show 5072c23` the `sparksprint` entry and `memorable`
   line in `src/games/index.js`, the import and `GAMES` entry in `SoloHub.js`, and the
   `sparksprint` ids in `TvModes.js` (`RELAY`) and `DeskKeys.js`.
   Move the three probes back to `qa/`, put `qa/tvrelay.js` back in `.github/workflows/tv.yml`,
   add `sparksprint` to the list in `qa/solo.js`, and add 2 to the card counts in
   `qa/gamecards.js`, `qa/aimgames.js` and `qa/dailygames.js`.
3. Run `node qa/sparkwright.js`, `node qa/tvrelay.js`, `node qa/gamecards.js`, `npm run smoke`.

## The first Coconut Trials (`TrickLogic.js`, `TrickScreen.js`, `qa/archive/trick.mjs`)

Ten puzzle planets entered through Tiny Planet's Trick Hut: six coconut puzzles (stepping
stone, raft, weight, bullseye, bank shot, mid-air trick shot) and four skill courses
(sweeper arms, rafts, sinking stones, gates on a beat, springs, checkpoint flags). Retired
in favour of Old Ink's Lair (`LairLogic.js`), where each chamber is one real puzzle.

Worth lifting from here: the wall / moat / pad / sweeper / beat-gate rules, the bank-shot
reflection, `autoplay()` (a player that looks a second ahead and proves a course can be
finished), and the scene pieces in `TrickScreen.js`.

`node qa/archive/trick.mjs` still passes. Nothing in the app imports these files.

## The lair's talking locals (`LairLocals.js`)

Grandpa Turtle (World 1), Pip the seahorse (World 2) and Hermie the hermit crab
(World 3): one to three a chamber, each by a new thing, talking you through it in a
comic speech bubble that opened as you walked up. Retired ("archive the turtle
directions"); the chambers now teach by their layout, the picture signs that are
left, and the 💡 hints. The file keeps each chamber's lines (`LOCALS`, by chamber id)
and the screen code that drew the three characters and their bubbles (`BUILD`,
`UPDATE`), with a note on where it went. Nothing in the app imports it.

The arrival card (the chamber number, name and piece icons sliding in on the right) was
removed at the same time, not archived: it was built from the chamber data, so it can be
rebuilt from `git log -S lairPieces` if it is ever wanted again.
