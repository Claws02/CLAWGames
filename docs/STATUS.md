# CLAWGames: where things stand

Last updated 2026-11-16. Live at **https://claws02.github.io/CLAWGames/** (GitHub
Pages from `main`). For the design and its history read [`DESIGN.md`](DESIGN.md); to
audit and harden the online version read [`ONLINE_AUDIT.md`](ONLINE_AUDIT.md).

## What shipped in the TV / party / online push

| PR | What |
|---|---|
| CLAWGames (Dec 6, scan to join + install helpers) | **Friends join by scanning the host's phone.** A phone host's Room screen now shows the join QR (the TV already had one) plus **SHARE INVITE LINK**; a seated guest shows it too. Opening `?join=CODE` lands on Play Together with the code (and any saved name) filled in and a glowing **JOIN**: **one tap** (not zero: a borrowed phone's saved name may be someone else's, and pass-the-phone players are added before joining), takes the code out of the address bar (so a Home Screen icon never carries an old room) and keeps it in the tab's sessionStorage so a reload mid-room rejoins by itself; leaving on purpose forgets it. **Install:** Android gets a one-tap **📲 INSTALL** button (the browser's own prompt, held from page load); iPhone/iPad keep the Share tip, now with iOS 26's extra ⋯ step, plus a **bouncing arrow** at Safari's Share button while a room waits (bottom bar on iPhone, top right on iPad and Chrome; gone when a round starts; ✕ dismisses it with the tip). Manifest gains 192 px and maskable icons. No page can install itself, from a QR or otherwise. Probe: `qa/joinqr.js` (24 checks); `qa/homescreen.js` unchanged and green. |
| CLAWGames (Nov 29, Playroom Parkour round 5: courses 17–20) | **Four new courses and four new toys, on a fifth floor of the Toy Box.** The new toys are built into the engine with physics tests (117 checks): **playground slides** (you can't stop on one; it speeds you up and flings you off its end, higher with a lip), **marble tubes** (walk into the mouth, zoom along it, uphill too, and shoot out of the far end), **Ferris wheels** (seats ride round and stay upright; they have sides, so you only get off by jumping), and **swinging hammers** (they bonk you back and up, never to the flag by themselves). **Slide Park**: a slide to learn on, sponges up to a slide that bridges a spike pit, a jack to a slide whose lip flicks you onto a higher ledge, a slide onto ice and a jump to the chest. **Marble Run**: a tube up a wall, a tube through a spike pit (a coin inside it), a tube that shoots you at a yo-yo, an ABC-block bridge to the last tube. **Funfair**: ride a wheel up and jump through the shelf over its top, step onto a backwards wheel and jump off it onto the next ledge, a big bumper pops you across a pit, a last wheel up to the chest. **Toy Workshop**: a hammer over a safe floor, a bridge with a gap under each of two hammers, a conveyor belt under two more, a jack up to a lip slide over the last pit. Every section was tested with kid-style input grids while designing (fixes found that way: wheel seats got sides, wheel exits became jump-up shelves, a hammer that could reach a waiting spot was removed, the bumper made big). The Toy Box's fourth floor now ends at a jack (left wall) up to the fifth: doors 17–20 left to right, then the coming-soon door |
| CLAWGames (Nov 28, Duck Pond, Magic Boxes, Grand Finale fixes) | **Courses 14–16 can be finished by a thumb on a phone.** Each section was tested with kid-style input grids. **Duck Pond**: a wobbly duck over the snappy-fish pond put you in the fish within ~0.3 s as it bobbed (the sign says don't stay, but there was no time to leave); now standing on a duck keeps you safe until it goes under (~1.25 s), and you can jump up out of a sinking one. The three ducks you hop between had different periods (they lined up now and then: 25/144 kid tries); now they keep time together (143/144). The hanging spikes ran right up to the bank and the duck never reached it, so the only way off was a jump the sign told you not to make; they now stop 3 tiles short (0 → every try). The jack-in-the-box had a 1-wide slot beside it that caught a full jump (3/36); it's flush with the wall now (36/36). The last hook hung below the top of your jump, and you had to let go onto a moving wobbly duck; the hook is higher, and you swing to an island with a flag and wait for the duck (~3 in 4 swings, then ~85 % on the ride). **Magic Boxes**: the boxes at the tower's and the far ledge's edge now have 2 tiles of floor past them; on the far ledge, the box you'd just come out of no longer sits between the flag and the next box (hopping over it often sent you back to the tower); the first upside-down spikes are 2 wide (a 3-wide strip left a 6-frame jump window); the lone box on the pillar is jumped to from a step at its own height (1/16 → 13/16). **Grand Finale**: the cannon floated under the ice shelf's edge, reachable only by letting go of ▶ at exactly the edge; it now sits at the end of the ice (slide in) and fires straight into the yo-yo (every flight that doesn't hold ◀). The plane's glide clipped the side of the landing block and fell into the spikes; the block is a tile lower and 6 longer, a sign says ◀ LETS GO OF THE PLANE, and every flying style except diving lands. The warp box moved 3 further on so the pogo can't be skipped |
| CLAWGames (Nov 28, Sticky Hands fixes + Toy Box door order) | **Sticky Hands can be finished, and the Toy Box doors follow the way you walk.** The green (pull) hooks hung just under each ledge, and the hop off one topped out a quarter tile short; the checker only got up by hopping mid-swing, a few frames before you settle. Holding ▶ toward the ledge, or swinging into the wall, also made the hand let go. Now a green hook drags you up the wall face instead of dropping you, its hop is a full jump (clears the ledge by ~0.7 from a still hang), and a JUMP pressed while it's still reeling you in hops you the moment you arrive (like a cannon's press while loading): 240/240 kid-style tries on each, was 0. The last hook hung so low that a full jump carried you over it (the hand ignores hooks below you); it's higher now, so it catches wherever the press lands in the jump. And instead of letting go onto a toy car moving over the spikes (1 in 20 kid tries), you swing down to a 5-wide ledge with a flag, wait for the car to pull up beside it, and ride it to the chest (~3 in 4 swings land on the ledge when you steer for it; the ride works every time). The first sign says JUMP HIGH (a quick tap doesn't reach the first hook). In the Toy Box you arrive on the second and top shelves at the right, so their doors now run right to left (5 → 8, 13 → 16, then the coming-soon door at the far end): the doors are numbered in the order you walk past them |
| CLAWGames (Nov 28, Toy Castle fixes) | **Toy Castle can be finished.** Three places stopped a player on a phone. The velcro chimney at the end was sealed at the bottom, so the only way up was the outside of one wall (the checker's route took 18 exact kicks); now you walk in under its left wall and kick up it like Bookshelf Climb's first chimney. The cannon floated a tile above the floor, so walking up to it took you underneath it; now it sits on the floor like Bounce House's (walk in, JUMP), and its shot lands on the high ledge whatever you press (unless you hold ◀ the whole way). The spikes under the ledge's end are gone, so letting go of ▶ on the drop is safe. The race over three spike strips had a 0.15 s jump window per strip (a jump from the very lip clipped the spikes); the spikes now sit at the bottom of 1-deep pits (0.5 s windows). The race gate stays open 5.5 s (was 4.5), the QUICK! gate 2.2 s (was 1.7). Each section was tested with grids of kid-style input, not just the checker's route |
| CLAWGames (Nov 27, Playroom Parkour fixes) | **No more stuck pits, a fair plane 2 in Paper Sky, ↺ goes back to your flag.** Paper Sky's second plane needed an almost frame-perfect JUMP at takeoff, and a miss dropped you into a pit you couldn't climb out of or fall out of. Now a gust of wind lifts the plane over the tower (the spike ceiling is higher, so only holding JUMP far too long hits it), and the pit has spikes (back to the flag). A second pit like it in Bounce House (under the swinging cannon) has spikes too. The checker has a new layer, **traps**: from every floor in a course you must be able to reach the goal, a floor the routes use, or something that sends you back to the flag. It found exactly those two pits. The ↺ button takes you back to your last flag (coins kept, not counted as a fall); before the first flag it restarts the course, and R still restarts |
| CLAWGames (Nov 27, Playroom Parkour round 4) | **4 more courses (16 in all), a step harder.** New toys: the **sticky hand** (JUMP again in the air fires it at a hook: swing, or a green hook reels you up), **rubber duck boats** (ride them over snappy-fish ponds; wobbly ducks sink if you stay), **warp toy boxes** (land on one, pop out of its twin, even upside down on the ceiling). Courses: Sticky Hands (a hook swing, two pull hooks up walls, a three-hook chain, a swing onto a toy car), Duck Pond (duck hopping, a wobbly duck, a duck under hanging spikes, a jack-in-the-box and a hook onto the last duck), Magic Boxes (a box through a wall, onto a tower, two upside-down ceiling walks), and **Grand Finale**, the expert remix (sponges → velcro chimney → ice → cannon → yo-yo → button + plane through a gate → pogo → warp box). The Toy Box has a fourth floor. Solver: sticky-hand moves (jump, release, press again), ride timing tracked from 10 tiles away |
| CLAWGames (Nov 27, Playroom Parkour round 3) | **4 more courses (12 in all), a step harder, with 4 new toys.** **Velcro walls** (stick, slide slowly, JUMP kicks you off: climb chimneys wall to wall), **paper planes** (walk into one and glide; hold JUMP to pull up at the cost of speed, ▶ to dive, ◀ to let go; updrafts lift you), **pogo sticks** (every landing bounces, higher with JUMP held; safe on spikes; water or a rack takes it away), **buttons and gates** (stand on a button, race through before its gate shuts). Courses: Bookshelf Climb (three velcro chimneys, ice and ABC blocks, a sponge drop), Paper Sky (three planes: a long glide, up over a tower and under a spike ceiling, a bubble then an updraft over the wall), Pogo Park (a spike field, a spike ceiling over pits, tick-tock blocks to the beat, a max bounce to the chest), Toy Castle (five gate races with a cannon and a velcro chimney). New hero poses: clinging to velcro, piloting a plane, on a pogo stick. The Toy Box has a third floor (a second jack-in-the-box by the left wall). Checker: remembers the pogo stick at flags, hub check via the start (26 searches, not 169) |
| CLAWGames (Nov 26, Playroom Parkour round 2) | **Playroom Parkour: your character plays now, and 4 more courses.** The hero is drawn from a sheet of poses rendered once from your own rigged character (claw-core `CharacterRig`): a run cycle paced by the ground covered, a crouch on hard landings, arms flung up on the way up, flailing on the way down, a tuck-and-somersault off big bounces and jack-in-the-boxes, superhero out of cannons, both gloves on a yo-yo string, back to you on ladders, doggy-paddling, skidding on ice, a wave when you stand still, a half-turn on gravity flips, and a cheer at the toy chest (COURSE CLEAR waits for it). Comic words (BOING! WHEEE! SPLOSH! POP! BONK!) and an OOF ghost where you fell. **4 new toys:** pinball bumpers (pop you up and away), bubbles (float inside, steer, JUMP pops, fans blow them), toy trains (loop round tracks, up hills), tick-tock blocks (red and blue take turns with the beat). **4 new courses, bigger and mixed:** Pinball Party (bumpers + ice + jack-in-the-box + sponges + updraft), Bubble Bath (bubbles + fan + bathtub swim + yo-yo + bubble tower), Train Set (trains that meet over spikes, a yo-yo off a moving train, ABC blocks, a hill train), Tick-Tock Clock (tick-tock bridge, clock-tower climb, pendulum yo-yos, a bubble up through the beat). The Toy Box has an upstairs (doors 5–8, a jack-in-the-box takes you up). The checker routes big courses waypoint to waypoint (`route`), climbs ladders, and proves all 8 |
| CLAWGames (Nov 26, Playroom Parkour) | **Playroom Parkour** in SOLO (`src/games/parkour/`, own `CLAUDE.md`): a pure physics platformer, your own character in a giant toy room. Four courses, one per physics family: **Bounce House** (sponges, jack-in-the-boxes, toy cannons), **Slick Tricks** (ice, belts, fans, a magnet), **Swing Set** (yo-yos, falling ABC blocks, toy cars, a ruler seesaw), **Topsy-Turvy** (balloon zone, gravity flips, a fish tank). Everything starts and ends in **the Toy Box** hub: finish a course and you're back at its door with the next one open (never kicked out). ★ finish · ★ par · ★ all 3 coins. Every course proven by a checker (reach, coins, checkpoints, replay, par, and that each mechanic can't be skipped) |
| CLAWGames (Nov 26, Workbench) | **Sparkwright v2 puzzles**: every shift is a work order built on a **Workbench** (multi-slot benches, parts with mass/cost/ratings). Parallel springs, motor + gearbox with torque ratings (strips), resistor power ratings (burns), fuse sizing; ★★★ design reviews; maths shown only after testing |
| CLAWGames (Nov 25, Home Base) | **Sparkwright campaign** in SOLO: a walkable **Home Base** hub with a door per shift; finish a shift and you're back at base with the next door open (never kicked out); Field Manual of earned formulas; saves via `Store`. Arcade sprint is now `sparksprint` |
| CLAWGames (main, Nov 25) | **Sparkwright**: an engineer platformer (`src/games/sparkwright/`, own `CLAUDE.md`). Fit springs, gearboxes, resistors and batteries into sockets; honest SI maths decides the route. 6 levels proven by a 6-layer checker (`node src/games/sparkwright/tools/check.mjs`). Arcade entry **SPARKWRIGHT SPRINT**; full campaign in SOLO → Sparkwright |
| CLAWGames #35 | **TV host mode**: a laptop tab cast to the TV hosts a room without a seat; room code + QR join link (`?join=CODE`); the first phone in is the **captain** and drives the wheel. **Pass the phone**: up to 4 players on one phone. **Drinking mode** (tap the 🦀 five times) |
| claw-core #38 | Balloon Pump, Pancake Stack, Shell Game playable across phones; Shell Game faster and a knockout |
| CLAWGames #36 | The full-screen **DRINK card** after every round in every mode; the host's **🍺 DRINKING MODE** switch in rooms and on the TV; **rooms of up to 12** |
| claw-core #39 | Kart GP, Speed Boat, Rift Dive as **time trials with live ghosts** on bigger courses |
| CLAWGames #39 | Room `GHOST` messages; the TV's live running order |
| CLAWGames #37 | **Stop the Clock**, **Higher or Lower** (online-only games) |
| CLAWGames #38 | **Trivia**: 167 questions, Massachusetts-flavoured general knowledge |
| CLAWGames #40 | **HOST PLAYS TOO** switch: a phone host can run the room without playing |
| CLAWGames #41 | **iPhone Add to Home Screen**: manifest, icons, the Share → Add to Home Screen tip |
| CLAWGames #60 | **Old Ink's Lair**: the first real puzzle chamber (The Drowned Stair); the old Coconut Trials archived |
| CLAWGames #59 | **Tiny Planet**: boardwalks with timing obstacles, checkpoints and three tiers; four skill courses in the Coconut Trials; a readable bank shot; towers beside buildings |
| CLAWGames #58 | **Tiny Planet**: the city of crabs (town steps, jump, the action button, boardwalk courses, full screen, pause and save), and **Old Ink's Lair** through the Trick Hut |
| CLAWGames #57 | **Tiny Planet**: a 3D solo game with a workshop of upgrades kept between runs. **Reef Drop**: 8 more pieces and 36 more reefs (114 in all) |
| CLAWGames #55 | **Quick board games** on a shared base (`src/games/board/`): Shut the Box, Pig, Dots and Boxes, Mancala, Liar's Dice |
| CLAWGames #76 | Five more quick board games: Tide Lines, Big Grid, Hot Dice, Claw Race, Kelp Maze |
| CLAWGames #77 | Claw Race rebuilt for 2–4 players (winding reef, reef squares, power-ups, characters); Kelp Maze coral reef; Tide Lines tide pool; Hot Dice picture scoring |
| CLAWGames #78 | **Party mixes**: Everything / Quick Fire / Board Game Night / Brain Teasers / Action Packed / Custom (genres × quick-medium-long), a party-time estimate, balanced mixing; length chips in Quick Play; a mix for the TV's wheel (`Mix.js`, `DESIGN.md` §9) |
| CLAWGames #79 | **Code Breaker** and **Chomp Champs** (tap to chomp your colour); Claw Race on a 48-square reef with safe islands, instant surprises and swaps you pick; Tide Lines' no-straight-back rule |
| CLAWGames #54 | **Reef Drop**: levels as recipes (`docs/REEF_LEVELS.md`), 8 new pieces and 24 new reefs (78 in all) |
| claw-core #42, CLAWGames #54 | **Shell Game race**: first right answer takes the round, wrong picks locked out, first to 3, on one screen and across phones (Room `PICK`/`CALL`, protocol 3) |

## How to play it

- **One device**: Party, Quick Play, Wheel, Mini Golf. 1–4 players, friends or bots.
- **Phones in a room** (Together): one phone hosts (**HOST PLAYS TOO** on or off), the
  rest join with the 4-letter code. Up to 12 players; a phone can carry several
  (+ ANOTHER PLAYER ON THIS PHONE) and is passed round each round.
- **On a TV**: open the site in Chrome on a laptop, Cast tab to the TV, Together →
  📺 HOST ON A TV. Phones scan the QR. The captain's phone (first in) spins.
- **Drinking mode**: 🦀 ×5 on the home screen (per device), or the host's 🍺 switch in a
  room. After every round: who drinks how many sips (one sip per player, split by
  place), the winner's handout, and a house rule for last place.

## Quick board games (two players, one phone)

Lay the phone flat between you; it turns to whoever's up, and player 2 can be a bot.
These are party games (the grid, wheel and parties) built on `src/games/board/` (`Tabletop.js`,
`Dice.js`; how to add one: `docs/ADDING_A_GAME.md`).

| Game | What | Files |
|---|---|---|
| Yatzy | the full 13-box card, three rolls a turn | `Yatzy.js` (before the shared base) |
| Shut the Box | tiles 1–12 each. Roll two dice, shut one tile: either die or the total; stuck when all three are shut. Each plays their whole box in turn; most tiles shut wins, the same is a draw. The bot knows its odds exactly | `ShutTheBox.js` |
| Pig | roll one die as often as you dare; a 1 loses this turn's pot; HOLD banks it; first to 100. The bot's hold target moves with the score | `Pig.js` |
| Dots and Boxes | 4×4 boxes; close a box to claim it and go again; most boxes wins. The bot takes boxes, plays safe lines, then gives away the shortest chain | `DotsBoxes.js` |
| Mancala | Kalah: 6 pits each, 4 seeds; last seed in your store goes again; last in your empty pit captures the pit opposite. The bot looks ahead (minimax, deeper with skill) | `Mancala.js` |
| Liar's Dice | 5 dice each under a cup (hold to peek); bid how many of a face are on the table or call LIAR; the loser loses a die; 1s not wild. The bot knows the odds of every bid | `LiarsDice.js` |
| Tide Lines | 3 shells each on 9 points joined across, down and diagonally: place them, then slide one along a line, never straight back to where it just came from; three in a row wins (40 slides: a draw; can't move: you lose). A tide-pool board; each shell carries its player's character. The bot searches ahead | `TideLines.js` |
| Big Grid | nine tic-tac-toes in one: the square you pick sends the other player to that board (won or full: anywhere); three boards in a row wins, a full grid goes to most boards. The bot searches 2–3 moves over a board/line score | `BigGrid.js` |
| Hot Dice | six dice: keep scorers, roll on or BANK; nothing scoring loses the turn; all six scoring rolls all six again; first to 3,000. The dice that can score glow, each scoring set is a tappable chip drawn in tiny dice, and a picture card shows every score (the straight drawn as 1-2-3-4-5-6). The bot's bank target moves with the dice left and the score | `HotDice.js` |
| Claw Race | **2–4 players** (bots fill seats; 3 racers each at two, 2 at three or four) round a winding 48-square reef on an 11×11 board: any roll comes out, a 6 rolls again, land on a rival to splash it home (not on a green 🏝 SAFE island, two a quarter). Currents +3, whirlpools −3, kelp tunnels +5; a 🎁 happens on landing: roll again, turbo +3, shield that racer (once), or swap with a rival racer you pick. A legend under the board. The bot rates every move on a copy of the game and picks its swaps | `ClawRace.js` |
| Kelp Maze | 7×7 coral reef: race your character to the far side; each go step or grow a coral wall with kelp fronds (6 each, in the planter's colour) that may never close off a way through; hop over the other crab. The bot races when ahead and walls when behind | `KelpMaze.js` |
| Code Breaker | each sets a secret 4-peg code from 6 colours (with symbols); take turns guessing the other's: ● right colour right spot, ○ right colour wrong spot; fewer guesses wins, and the second player always gets the same number of turns. Hold 👁 to peek at your own code. The bot guesses only codes that fit every mark (about 5 guesses) | `CodeBreaker.js` |

All eleven are tested by `qa/shutbox.js` and `qa/boardgames.js` (rules, then each vs a bot and two-player
through the real buttons). Ideas for more: a checkers-lite, a flip game, a connection game on hexes.

## Party action games of the arcade's own

| Game | What | Files |
|---|---|---|
| Chomp Champs | two players on one phone, each player's character a gobbler at their end of a round arena; balls pour in and roll about; tap your half to lunge and chomp what's in reach: your colour +1, the other −1, 🌟 gold +3, 💣 a bomb stuns you 2 s; 45 s, most points wins. Bot chomps when its jaws would catch something worth it | `ChompChamps.js`, `qa/chomp.js` |

## Solo games (one player)

One home-screen card, **SOLO GAMES** (`src/arcade/SoloHub.js`), opens the Prize Shelf, the solo
games, and the 15 arcade high-score games from Quick Play (the parallel games, on the
same high-score tables as Quick Play's "1"), each with its best on its card.

**Game cards (`GameCards.js`).** Every card in the solo hub and in the party "Pick a game" grid
leads with a clip of real play: a still, then a short silent loop while the card is on screen
(loaded lazily, a few playing at once, none with Save-Data or reduced motion). A tap opens a
preview sheet (the clip big, how to play, your best, PLAY). The clips are made by
`scripts/capture-clips.js` (bots on both seats for party games, a scripted player for solo
games; ffmpeg crops them square into `assets/clips/<id>.mp4` + `.jpg`, about 10–40 KB each)
and listed in `Clips.js`. Rerun it after changing how a game looks.

**Every day (`SoloStats.js`):**
- **TODAY**: three daily puzzles, picked from five by the date (Critter Square, Treasure Dig,
  Lighthouse Beams, Ice Floe, Rock Pool Paths). The same puzzles on every phone that day, gentle
  on Monday and Tuesday, medium Wednesday to Friday, hard at the weekend.
- A **streak**, and **tide passes**: solving all three earns one (two at most), and a missed day
  spends one so the streak survives.
- Each daily solved is a **claw token** for the **Prize Shelf** (`PrizeShelf.js`, `Prizes.js`), and
  there's one free drop a day. It's a capsule claw machine: steer the claw (its shadow shows where
  it lands) over sealed blue, silver or gold capsules; the colour sets the odds, never which plush.
  The nearer the middle, the firmer the grip; gold is slipperiest. A slip or a miss costs nothing:
  the token goes only when a capsule reaches the chute, then it wobbles, cracks and pops open.
  60 plushies with names and stories in six sets (Farm & Pets, Woodland, Garden & Pond, Ocean,
  Rare Wonders, Legends) in a lit display cabinet; a finished set pays tokens (and gold capsules).
  Repeats are sparkles (1/3/6 by rarity) for the shop: a token, a gold capsule, or the plush you
  pick. After five capsules in a row with nothing new, the next one is always new.
- **SHARE** after a daily hands a short result to the phone's share sheet (`Share.js`).
- 15 trophies for the solo games.

| Game | What | Files |
|---|---|---|
| Critter Square | every row and column holds each critter once; fences open towards the bigger one. Easy 4×4 / Medium 5×5 / Hard 6×6, one solution each | `CritterSquare.js`, `CritterLogic.js` |
| Ice Floe | slide the penguin; it only stops at rocks, edges and snow; stop on the fish. Par is the shortest route. The penguin leans into slides, bonks on rocks and gobbles the fish | `IceFloe.js`, `IceFloeLogic.js` |
| Rock Pool Paths | join each pair of critters; paths can't cross and every square is used | `Paths.js`, `PathsLogic.js` |
| Treasure Dig | three chests on a 7×7 beach; every hole reads the steps to the nearest one still buried. Polly the parrot calls each dig; 🚩 marks rule squares out for free | `TreasureDig.js` |
| Lighthouse Beams | light every boat exactly once; lighthouses never shine on each other; one answer each | `Lighthouse.js`, `LighthouseLogic.js` |
| Coral Merge | drop sea creatures into a tank (real 2D physics); two alike that touch merge into the next kind up; combos, a bubble power-up that lifts the pile | `Coral.js`, `CoralPhysics.js` |
| Kite Wind | tap to tug the kite up; rings build a combo; gulls and gusts. Every ring is placed within reach of the last, whatever the wind | `Kite.js`, `KiteLogic.js` |
| Playroom Parkour | **2D platformer, full screen**, your character (seat 1's pick, posed from a sprite sheet of the rigged figure: runs, jumps, swings, swims, cheers) in a giant toy room. ◀ ▶ and JUMP. **The Toy Box** is the hub: a door per course (locked, open, ✓, ★★★), walk up and press ▲; finish and you're back at that door with the next one open; ✕ in a course goes back to the Toy Box, only ✕ there leaves. Sixteen courses on four floors of the Toy Box (jack-in-the-boxes take you up a shelf at a time): Bounce House (sponges bounce you back from the height you fell, more with JUMP held; jack-in-the-boxes; a fixed and a swinging toy cannon), Slick Tricks (ice, belts with and against you, an updraft and a tailwind, a ceiling magnet), Swing Set (yo-yo swings, ABC blocks that fall behind you, a toy car and an elevator, a ruler seesaw you run across before it tips), Topsy-Turvy (balloon zone, flip arrows onto the ceiling, a fish tank to swim under a wall); then bigger, mixed courses with a new toy each: Pinball Party (pinball bumpers), Bubble Bath (bubbles you float in), Train Set (toy trains on looping tracks), Tick-Tock Clock (red and blue blocks that take turns with the beat); then a step harder: Bookshelf Climb (velcro walls), Paper Sky (paper planes), Pogo Park (a pogo stick), Toy Castle (buttons and gates); then Sticky Hands (a sticky hand and hooks), Duck Pond (rubber duck boats on snappy-fish ponds), Magic Boxes (warp boxes, upside-down ceiling walks) and Grand Finale (everything). 3 coins and a par time per course: ★ finish · ★ under par · ★ every coin. Saves with `Store` (`parkour`). Courses are proven by `tools/check.mjs` (reach, coins, checkpoints, replay, par, `needs`: take away each mechanic and the course must become impossible, and `traps`: no pit you can't get out of). ↺ in a course goes back to your last flag | `src/games/parkour/` (`core/World.js` engine, `core/Solver.js` + `core/Lint.js` checker, `Campaign.js`, `HubGame.js`), `qa/parkour.js` |
| Tiny Planet | **3D** (three.js, its own renderer, over the whole screen). A crab on a very small planet building a **city of crabs**: homes hold 1–3 crabs, and 5/10/20/35/50 crabs make a village, town, city, metropolis and the Crab Capital; each step grows the planet and opens something (towers, big homes, markets, stronger bubbles). **Two thumbs: the left half of the screen is a floating stick, a drag on the right half turns and tilts the camera** (Q/R on a desk); build buttons bottom left; **JUMP** and a context **action button** bottom right (shake a palm, mend, grow a home, pick up a rock and throw it at a falling star). A **boardwalk course** each day, in three tiers (one to three chillies; harder ones pay stardust): gaps, low bars to jump, tall logs to time, bridges that crumble, a spring, checkpoint flags; an obstacle puts you back at the last flag, stepping off the side just leaves the course. Towers fit right beside buildings, and a ring shows a tower's reach before you build. At night stand in a ring to catch a star (in the air: a perfect catch, double); the big red ones every fifth night can't be caught. Lost when the last home goes; the score is the biggest city. A goal tracker is the opening tutorial; tips show once. **Pause** saves; SAVE & LEAVE and CONTINUE. Each run pays **stardust** for the **workshop**: six upgrades, crab colours, planets that open with your biggest city (Store key `planet`). Next idea: more worlds with different puzzles | `Planet.js`, `PlanetLogic.js` (rules, no DOM; `autopilot()` is the bot the probes and the clip use) |
| Old Ink's Lair | **The puzzle game inside Tiny Planet**, entered by walking into the purple **Trick Hut** (the city waits, saved). Story: Old Ink the octopus has stolen the Tide Pearl; each chamber is a small puzzle planet and his gulls keep watch. The crab carries **up to 3 coconuts**: hold 🥥 and let go to throw (a dotted arc shows the flight), **walk into one to pick it up**, **jump on one to bounce** (twice a jump), they **float** and a **current carries them**, they **plug** a vent or **weigh down** a plate, they **hit** a bullseye. A gull circles, then dives where you stand and steals a coconut (nothing to steal: it pecks you back to the flag); jump on it or hit it with a coconut and it is stunned and drops it, and its back is a bounce. Water isn't a floor: it is a current that carries you onto Old Ink's urchins, back to the last flag. **World 1** is four chambers: Coconut Beach (pick up, jump, throw, bounce, plate), Bubble Stream (vents, a stream, urchins), The Gull's Roost (the gull: hit it, bounce on it, bait it onto the heavy plate) and then **The Drowned Stair** (`STAIR` in `LairLogic.js`), the world's boss chamber; one opens when the one before is cleared (all open while testing, `ALL_OPEN`); `qa/lair-world1.mjs` plays the first three. The Drowned Stair: vents share pressure, so only the first unplugged one blows; vent A is in a walled cove you can't throw into, but a coconut dropped in the water above it is carried in and plugs it; so vent B blows, over the stepping rocks, and lifts you over the cliff; up there three jobs (the tall step, a plate, a bullseye) and two coconuts, so the step is climbed off the gull. `qa/lair.mjs` proves the answer and searches that the other ways are shut. **Old Ink is a boss fight**: he slams where you stand (a red ring shows where; step out or jump), touching him is a hit too, and three coconuts on his head end him, but only in the 1.5 s after a slam lands (any other time an arm swats it away; he is shaken after each hit, and the next round is faster); coconut piles keep turning up; the plate's coconut holds the pearl's fence open, and the pearl can only be taken once he is down. The crab stands ON TOP of the stepping rocks (they have a height) and falls off their sides; the two rocks sit in a straight line across the current so only a jump crosses (a crab swept off one is carried past the next), and a dam of spring rocks at the west end stops a free ride along the cliff foot onto vent B's rock. The slide at the back of the shelf gets a rope ladder once the shelf's flag is reached, so it works both ways. A calm vent says so ("only one vent blows"); a bubble column shows where the lift is. Three stars (the pearl; no falls; under 120 s); a first clear pays 40 shells, each new star 8 stardust. Rule for the next chambers: one new thing to discover, a hazard used as a tool, one skill section, one 'don't waste it' decision, every shortcut shut by something natural (`docs/LAIR_PLAN.md`) **World 3** (the volcano): **Obsidian Slide** (a stepped lake of obsidian where you slide and can't jump; rules in `LakeGrid.js`), **Heavy Stone** (stones that cool lava into stepping rocks and press iron plates), **Cannon Ridge** (a cannon you aim with its wheel), and **The Hermit King** (boss; lava rises round the arena while he's up); `qa/lair-world3.mjs`. **World 4** (the storm, islands of cloud over the void): **Gust Garden** (wind that pushes coconuts in flight), **Thunderhead** (lightning, and a rod that opens a gate when struck), **Cloud Ferry** (ride drifting clouds), **The Eye of the Storm** (Old Ink's last fight); `qa/lair-world4.mjs`. The talking locals are archived (`archive/LairLocals.js`) and there's no arrival card. | `LairLogic.js` (rules, no DOM), `LairScreen.js` (the 3D, on Tiny Planet's renderer), `qa/lair-solve.mjs` (the player that solves it) |
| Art style (`Toon.js`) | **The game's own 3D look**: bright flat candy colours with a stepped (toon) shade, chunky rounded shapes, and a thick dark-ink outline in the same ink colour as the buttons and cards, so the 3D reads like part of the UI. The outline is an inverted hull; `prop()` merges many shapes into one mesh with vertex colours (two draw calls however many parts), `instanced()` does walls of boulders and fences of crystals the same way, `inkify()` outlines an existing group. Used so far by the lair (cliffs, gates, brick step, dam, urchins, gull, Old Ink, rocks, vents) and the player's crab (in the city too). The city's buildings, palms and shells are not yet in the style: next. Motion is subtle: things breathe, bob and blink, and react as the crab comes near | `Toon.js`, `LairScreen.js` |
| (archived) Coconut Trials | The first ten trials (six coconut puzzles, four skill courses), retired in favour of the lair; kept in `src/arcade/archive/` for their pieces: wall, pad, sweeper, beat-gate and bank-shot rules, and `autoplay()` | `archive/TrickLogic.js`, `archive/TrickScreen.js` |
| Pearl Diver | hold to dive, let go to float; pearls, jellyfish and an air meter; a sunset sea with a parallax reef, pearls in glowing clams | `PearlDiver.js` |
| Rebound | flick a pearl to pop every clam; 32 tanks in four worlds (moving bumpers, portals, breakable coral, urchins and switches), a daily tank, each par proven by a search | `Rebound.js`, `ReboundLogic.js`, `ReboundDaily.js` |
| Orbit Putt | putt a ball past planets and black holes into a wormhole that only catches slow balls; 12 levels | `Orbit.js`, `OrbitLogic.js` |
| Reef Drop | drop pearls through a moving reef: coral, oysters (two hits each), eels that zap, puffers that swell and burst (chain reactions), treasure chests (the shot scores double), springy jellyfish, whirlpool pairs, bubble lifts, ghost pieces that fade in and out, anglerfish whose lures pull the pearl in, bumper starfish, golden oysters (three hits, a pearl back), currents that push sideways, giant clams that open and shut, turning wheels, sliding rows. Shelly the hermit crab scuttles along the floor: a pearl in her shell comes back (×3); every piece stays clear above her (`CLEAR_Y`). Worlds 10–13 add sea urchins (a touch loses the pearl), sponges, sea mines, anemones that split the pearl in two, barnacles that lock oysters, kelp, magnet shells and flip portals; worlds 14–19 add bubble shields, sand dollars (every third gives a pearl back), pinball bumpers, seesaws, sharks, conveyor rails, and colour gates with their switches. A pearl that rests for a second sinks through, so none is ever stuck. 114 reefs in 19 worlds; new ones are recipes (`docs/REEF_LEVELS.md`) | `ReefDrop.js`, `ReefDropLogic.js`, `ReefDropLevels.js` (generated), `ReefBuild.js` |
| Mirror Lagoon | turn mirrors (four ways) so red and blue lighthouse beams light every lantern of their colour (purple needs both); bolted mirrors, coloured glass, rocks. 30 levels made by `scripts/mirror-levels.mjs`, each par from an exact search | `Mirror.js`, `MirrorLogic.js`, `MirrorLevels.js` |

The aim games (Orbit Putt, Reef Drop) share `AimScreen.js` (picker, pull-back aim, loop, done panel) and `AimSearch.js` (the beam search that proves each par).

## Online games (15)

Every one is played **alone on each phone from the round's seed** and scored, so they
all work at 12 players (see claw-core's README, "Playing across phones").

| Kind | Games |
|---|---|
| Score attack | Snap Strike, Odd One Out, Steady Hand, Loot Catch, Tree Climb, Mini Golf, Balloon Pump, Pancake Stack |
| Race | Shell Game: the first right answer on any phone takes the round, a wrong pick is locked out, first to 3 (a room with a shared phone plays the old streak) |
| Streak | Higher or Lower |
| Precision / quiz | Stop the Clock, Trivia |
| Time trials with ghosts | Kart GP, Speed Boat, Rift Dive |

Stop the Clock, Higher or Lower and Trivia are **online only** (`onlineOnly` in
`src/games/index.js`): not on the shared-screen grid, wheel or parties; Quick Play
for one has them.

## Where the online code lives

| File | Job |
|---|---|
| `src/net/Room.js` | The session: host-authoritative roster, rounds, scores, drinks, ghosts |
| `src/claw-core/net/NetTransport.js` | Bytes between phones: Trystero WebRTC (Nostr signaling, then torrent), `?net=local` loopback |
| `src/arcade/Together.js` | Phone screens: host/join, room, round card, pass the phone, results, drink card |
| `src/arcade/TvHost.js` | TV screens: lobby + QR, wheel, round status, running order, results, final scores |
| `src/arcade/Drinks.js`, `DrinkCard.js` | Drinking rules and the after-round card |
| `src/games/PhoneGame.js` + `StopClock.js`, `HigherLower.js`, `Trivia.js` | The arcade's own online games |
| `src/claw-core/minigames/SoloArena.js`, `engine/Ghosts.js` | Running a game alone for a score; ghosts |

## Tests

`README.md` lists every probe. The online ones, all on the `?net=local` loopback in
headless Chromium: `qa/together.js`, `qa/hostwatch.js`, `qa/tv.js`, `qa/tvreact.js`, `qa/tvlive.js`, `qa/tvlive-12.js`, `qa/drinking.js`
(12 phones), `qa/ghosts.js`, `qa/phonegames.js`, `qa/shellrace.js`. **None of the online play has been
tried on real phones over real WiFi yet**: that's the first job of the audit.

## How to continue

1. **Run the online audit** ([`ONLINE_AUDIT.md`](ONLINE_AUDIT.md)); the code half is done ([`ONLINE_AUDIT_REPORT.md`](ONLINE_AUDIT_REPORT.md), its roadmap is the fix order). Still to do: a real-device game
   night with the test sheet, to confirm the fixes below on iPhones and real WiFi.
2. **Reliability (P0): done in code, not yet on real phones** (audit roadmap PRs 1–4,
   `ONLINE_AUDIT_REPORT.md` §0). Rooms keep the screen awake, every round step is re-sent
   until it lands, a dropped phone keeps its seat and points and comes back by itself, a
   reloaded host reopens its room, late joiners queue for the next round, and an old build
   is told to refresh. Still open: a TURN relay (`RELEASE.turnServers` in `src/AppHost.js`
   is wired: paste credentials into `TURN_SERVERS`, see `TURN.md`). Shared-phone fairness,
   removing a player, score/ghost caps and the privacy note followed (roadmap PRs 5–8); the
   ghost leak fix is claw-core #41.
3. **Room UX (P1)**: a live score rail.
   **TV mode** is next: the TV runs the games and shows everyone playing, 18 games at up to 12 (`DESIGN.md` §13). Emoji reactions and faces on the TV are in, and the TV runs its first game itself (Sumo Spheres, phones as touchpads).
4. **More online games (P2)**: easy conversions are High Noon, Grid Recall, Rhythm
   Forge, Pinball; medium are Bowling, Block Party, Sack Race, Red Light Green Light,
   Rooftop Run, Yatzy. New modes: **Crab Royale** (bottom third out each round), and
   live TV games (Tug of War, Most Likely To…) once Room has a live-round message.
5. **Platform (P3)**: accounts and friends across networks (needs a backend), store
   packaging (`DESIGN.md` §4, §11).

## Shipping (from `CLAUDE.md`)

Branch from `origin/main`, one PR per deliverable with a "Play it" line, claw-core PRs
first and the submodule pinned to claw-core `main`, `npm run smoke` and the feature's
probe before pushing, and check the "pages build and deployment" run after a merge.
