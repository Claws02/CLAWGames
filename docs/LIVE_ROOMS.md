# Live-room games: one game, a room of phones, with or without a TV

**Asked (Caleb, Dec 28 2026):** use the phones and the TV screen to our advantage; also work with no TV; everyone sees live scores and what the others are doing; everyone starts at the same time.

## What each screen is for

| | The TV shows everyone | Only your phone shows |
|---|---|---|
| Capture the Pearl | the whole reef, who has a pearl, which clams have been tried | which of **your** clams is the real one, a close-up of you |
| Blind Crew | the sea, the boats, rocks somebody has hit | the navigator: the map. Wheel, engine, hook: their control (and the hook's sonar) |
| Floor Is Lava | the whole floor | your star (a tile that will hold), shown before the cracks start |
| Something Fishy | whose turn, the clock, who has voted, the reveal | your word and your vote |

**No TV:** the phone that opened the room runs the game while its owner plays, and every phone carries what the TV would have shown: a small map of the reef, the crews' blind chart, the show itself.

**Always, on every screen:** the crews' scores, and a chip for every player with their score and what they're doing (OUT, TAGGED, PEARL!, NAV, VOTED). The last thing that happened is called across the middle.

## How it works

- `Room` runs an ordinary round: ROUND, READY, GO, RESULT. For a live-room game (`info.room` in `src/games/index.js`), GO starts `Host.js` on the host and `Phone.js` on every phone.
- **Host.js** steps the rules 60 times a second and sends each phone `sim.view(seat)` and `sim.board()` about 15 times a second (`Room.sendSim`). A secret goes only into the view of the seat it belongs to, so no other phone is ever sent it.
- **Same start:** nobody's game begins until every phone says its screen is up (9 s at most). The host then names one moment for GO, and each phone counts down to it on the host's clock (worked out from the least delay seen).
- **Screen.js** draws a frame from the last updates, 90 ms behind the host so movement is smooth, and sends the stick, buttons and sliders back (`Room.sendSimInput`).
- **Dropped phones** keep their seat. A crab stands still (or the computer plays it, in Capture the Pearl); a missing hand on a boat is taken by the computer; a missing player's clue is skipped. A phone that comes back is in the game again within a second or two.
- The host's screen going off pauses the room.

## Adding one

1. `src/games/live/<Name>.js`: `{ type, min, max, lerp, create({ n, seed, quick }) }`. `create` returns `step(dt)`, `input(seat, m)`, `away(seat, on)`, `done`, `view(seat)` (−1 is the TV), `board()` and `result()` (`{ scores, won, title }`). No DOM, so it runs in Node.
2. `views.js`: `{ how, say, sound, paint(g, s) }`. Draw with the kit in `paint.js`; `g.button`, `g.slider` and `g.stick` draw a control and make it work.
3. `defs.js`, and an entry in `src/games/index.js` with `info.room: { min, max }`.
4. `qa/live-sims.mjs` (rules at every player count), `qa/live-shots.mjs` (draws every screen to a PNG without a browser), and the matrix in `.github/workflows/tv.yml` (`qa/liverooms.js`: twelve phones, TV and no TV).

Rules of the house: nothing rewards tapping fast (abilities recharge); nobody sits out with nothing to do; crews have a shape as well as a colour.
