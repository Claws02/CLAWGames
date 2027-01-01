# CLAW Games

Every HundredBlockDash minigame in one arcade app: pick from a grid, spin the wheel, or run a best-of party with a podium. Play friends on one device, on their own phones in the same room, or against Easy, Medium or Hard bots.

Where things stand and what's next: [`docs/STATUS.md`](docs/STATUS.md). Every game and what shipped: [`docs/OVERVIEW.md`](docs/OVERVIEW.md). Auditing the online version: [`docs/ONLINE_AUDIT.md`](docs/ONLINE_AUDIT.md). Design and roadmap: [`docs/DESIGN.md`](docs/DESIGN.md). Adding a game: [`docs/ADDING_A_GAME.md`](docs/ADDING_A_GAME.md).

## Run it

The minigames live in **[claw-core](https://github.com/Claws02/claw-core)**, which HundredBlockDash and this app share. It's a git submodule at `src/claw-core/`. The runtime assets the core needs (three.js, cannon.js, Trystero, the fonts and the minigame stylesheet) are committed under `vendor/`, `assets/fonts/` and `css/`; `npm run sync` refreshes them from a HundredBlockDash checkout next to this one.

```bash
npm run setup         # = git submodule update --init
npm run serve         # http://127.0.0.1:8140
npm run smoke         # plays 5 games end to end in headless Chromium
node qa/party.js      # a 3-game party with each picker (wheel, shuffle, draft, host picks)
node qa/mix.js        # party mixes: lengths, presets, the pool follows the mix, balanced mixing, time estimate, Quick Play length chips, the TV's mix
node qa/party-points.mjs   # party scoring rules, no browser
node qa/together.js   # two phones in one room over the loopback transport
node qa/hostwatch.js  # a phone host with HOST PLAYS TOO off: runs the room, never plays
node qa/tv.js         # a TV host, a passed phone with two players and a second phone, drinking mode on
node qa/tvreact.js    # TV on a tablet: faces on the player rows, emoji reactions from phones, tablet/phone layouts
node qa/tvlive.js     # the TV runs Sumo Spheres, two phones are touchpads: ready, a drag moves only that ball, result agrees
node qa/tvlive-12.js  # twelve phones play Sumo on the TV: upright ready board, 12 balls, one drag moves one ball (needs claw-core screen mode)
node qa/drinks.mjs    # drinking-mode rules (sips by place, house rules, the crab tap), no browser
node qa/ghosts.js     # time trials (Kart GP, Speed Boat, Rift Dive): a TV and three phones racing with live ghosts
node qa/live-sims.mjs   # live-room games: the rules, whole games at 2-12 players (plain Node)
QA_GAME=pearlraid QA_MODE=phones node qa/liverooms.js # live-room games: twelve phones, with a TV (QA_MODE=tv) or without
node qa/phonegames.js # online-only games (Stop the Clock, Higher or Lower, Trivia): lists, same seed same challenge, scores
node qa/shellrace.js  # Shell Game race: a wrong pick locked out, first right answer takes the round, first to 3 (same screen and two phones)
node qa/netfaults.js  # lost ROUND / GO / RESULT recovered, START WITHOUT a phone that never readies, forged ROSTER and stale SCORE ignored
node qa/rejoin.js     # phones and the host dropping off and reloading: same seats, same points, REOPEN ROOM
node qa/latejoin.js   # wake lock, joining mid-round, an older version told to refresh, the 13th player told it's full
node qa/hosttools.js  # shared phones keep memorable games off SURPRISE ME/the wheel, removing a player, score and ghost caps, TURN config, privacy note
node qa/homescreen.js # iPhone Add to Home Screen tip, web-app meta, manifest and icons
node qa/critter.mjs   # Critter Square rules: one solution per puzzle at every level, the checker, no browser
node qa/critter.js    # Critter Square screen: levels, fences, a clash, hints, solving, best times, CONTINUE, small-phone fit
node qa/lighthouse.mjs  # Lighthouse Beams (one answer per puzzle, the rules) and Treasure Dig rules; dailies from the date, no browser
node qa/rebound.mjs  # Rebound physics and mechanics (movers, portals, coral, urchins, gates); all 32 tanks and 12 daily tanks within par, no browser
npm run reef:check   # every Reef Drop reef: winnable with 5+ pearls, clear of Shelly, nothing stuck; one line (add a range and --sheet for a contact sheet)
node qa/aimgames.mjs # Orbit Putt, Reef Drop (Shelly, jellyfish, wheels), Mirror Lagoon (colours, glass, bolts): the rules and every level within par, no browser
node qa/gamecards.js # clip cards: every card has a clip, lazy loading, the preview sheet, PLAY (solo, arcade, party), reduced motion
node qa/aimgames.js  # the five new games on a small phone: real pull-and-release shots, levels cleared on screen, Mirror by taps, Rebound worlds and daily
node qa/sologames.js # SOLO GAMES hub: Treasure Dig, Lighthouse Beams, Pearl Diver, Rebound by tapping; dailies, streak, a trophy
node qa/daily.mjs    # daily systems: three dailies a day by the date, the weekday difficulty, claw tokens, tide passes, the shelf; no browser
node qa/icefloe.mjs  # Ice Floe (par is the shortest route) and Rock Pool Paths (every pool solvable) rules, no browser
node qa/coral.mjs    # Coral Merge physics: falling, merging, chains, the treasure burst, the bubble, game over, determinism, no pulsing pile; no browser
node qa/kite.mjs     # Kite Wind: every ring within reach of the last, gulls clear of rings, a pilot flies 12 × 100 s; no browser
node qa/planet.mjs   # Tiny Planet rules: the walk round the sphere, building, the city's steps, jump and perfect catches, the action button, rocks, the boardwalk, towers, markets, saving, how the autopilot gets on; no browser
node qa/lair.mjs     # Old Ink's Lair, the Drowned Stair (World 1's boss chamber): the answer played through, Old Ink, and searches (14,508 throws, 1,890 wading tries, ...) showing the other ways are shut; no browser
node qa/lair-world1.mjs  # World 1's teaching chambers (Coconut Beach, Bubble Stream, The Gull's Roost) played through, and what each must teach
node src/arcade/archive/sparkwright/tools/check.mjs   # Sparkwright's level checker: the archived game (src/arcade/archive/), nothing imports it; no browser
node qa/archive/trick.mjs   # the retired Coconut Trials (src/arcade/archive/): still passes, nothing imports them; no browser
node qa/planet.js    # Tiny Planet in the browser: full screen, a finger drag walks, the buttons, the boardwalk, pause / save & leave / continue, the Trick Hut and Old Ink's Lair (coconuts picked up and thrown with the real button, hints, the answer played on screen), the end, the workshop kept after a reload
node qa/dailygames.js # Ice Floe, Rock Pool Paths, Coral Merge, Kite Wind, Prize Shelf by tapping; TODAY, a tide pass, SHARE
node qa/trophies.js   # trophy rules, persistence, old saves, the screen, a real game
node qa/yatzy.js      # Yatzy scoring rules, a game vs a bot, a two-player tabletop game
node qa/shutbox.js    # Shut the Box rules and the bot's odds, a game vs a bot, a two-player tabletop game
node qa/cbfinish.js   # Code Breaker after a win: the other player finishes or forfeits, on one phone and on the TV (rules: qa/codebreaker-finish.mjs)
node qa/boardgames.js # Pig, Dots and Boxes, Mancala, Liar's Dice, Tide Lines, Big Grid, Hot Dice, Claw Race, Kelp Maze, Code Breaker: rules, then each vs a bot and two-player, through the real buttons
node qa/parkour.js    # Playroom Parkour in the app: the Toy Box (four floors), real buttons, ↺ back to the flag, the posed hero, locked doors, all 16 courses on their ★★★ routes back to their doors, saves after a reload
node src/games/parkour/tools/check.mjs   # Playroom Parkour's course checker: reach, coins, checkpoints, replay, par, every mechanic needed, no pits you can't get out of, the hub; no browser
node qa/chomp.js      # Chomp Champs: what each ball is worth, exact scoring for fed balls, the bomb's stun, games vs the bot and two-player
node qa/pinball.js    # four fingers, nudge/tilt, saver, claw lock, multiball, missions, attacks, a full game vs the bot
node qa/pinball-lab.mjs [n]   # pinball balance: idle vs each bot tier, n simulated games each
node qa/animalstack.js   # drag/rotate/drop, the picture turning, turn clock, edge drop loses, a game vs the bot
```

There's no build step: the app is ES modules served as static files, with vendored three.js and cannon.js.

## How it fits together

- `src/claw-core/`: shared games, stage engine and game registry (the claw-core submodule). A change there is a commit in claw-core, then a pointer bump here and in HundredBlockDash; take the latest with `git submodule update --remote src/claw-core`.
- `src/AppHost.js`: the 14 names the core imports from its host (listed in claw-core's README). This is CLAWGames' side of the contract.
- `src/host/`: the arcade's `state`, bot tiers and a generated biome-data snapshot.
- `src/games/`: games only the arcade has (Yatzy, Shut the Box, Pig, Dots and Boxes, Mancala, Liar's Dice, Tide Lines, Big Grid, Hot Dice, Claw Race, Kelp Maze, Code Breaker, Chomp Champs, Pinball, Animal Stack). Quick two-player board games build on `src/games/board/` (`Tabletop.js`: the flat-on-the-table frame that turns to whoever's up, timers, cleanup, end card; `Dice.js`: dice and the roll; `Pieces.js`: the players' characters as pieces). Animal Stack uses planck.js (`vendor/planck-esm.js`), loaded only when it starts. They register themselves into claw-core's tables at startup, so HundredBlockDash never gets them.
- `src/arcade/`: the shell screens (seats, grid, wheel, party, play together, trophies), stats, trophy rules and the game catalog.
- `src/net/Room.js`: the Play Together session protocol, running on claw-core's `NetTransport`.
- `src/arcade/TvHost.js`: the arcade on a TV. The TV tab hosts the room without a seat, while phones join by code (or `?join=CODE`) and play.
- `src/arcade/Drinks.js` and `DrinkCard.js`: drinking mode (tap the 🦀 five times, or the room's 🍺 switch): sips by place each round, a house rule for last place, and the full-screen card that says who drinks.
- `src/games/PhoneGame.js`: the frame for the online-only games (Stop the Clock, Higher or Lower, Trivia), each played alone on every phone from the round's seed.
- `src/arcade/HomeScreenTip.js`, `manifest.webmanifest`, `assets/icons/`: iPhone Add to Home Screen.

## On the TV (e.g. a Vizio with Chromecast built in)

1. On a laptop, open the site in Chrome, then use ⋮ → Cast… → your TV → **Cast tab**.
2. On the laptop tab, go to **Together → 📺 MAKE THIS THE BIG SCREEN**. It shows the room code. (An iPad on its own works too: no laptop, no TV.)
3. Each phone scans the QR code on the TV (or opens the site and goes to **Together**), adds everyone sharing that phone (**+ ANOTHER PLAYER ON THIS PHONE**) and JOINs (12 players max).
4. The first phone in is the **captain** and runs everything from there: pick any game, SURPRISE US or the wheel, start, skip, end, start over, players, drinks, sound and closing the room. The big screen only shows things. How it works: [`docs/TOGETHER.md`](docs/TOGETHER.md).

The site has to be served over HTTPS (or localhost) for the phones' peer-to-peer connection, e.g. GitHub Pages.
