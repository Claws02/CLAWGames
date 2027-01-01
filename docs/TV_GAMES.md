# TV games: every multiplayer game played the way Sumo Spheres is

**Asked (Caleb, Dec 23 2026):** make every CLAWGames game's multiplayer work like Sumo Spheres, with the TV as the screen for the most part. Where a game can't, prove why, then find another way to the same outcome.

## How Sumo Spheres works on the TV

A TV room (`TvHost.js`, 📺 MAKE THIS THE BIG SCREEN; who runs it and the card before each round: [`TOGETHER.md`](TOGETHER.md)) hosts with no seat of its own. When a game the TV runs comes up and everyone is ready, `TvLive.play()` starts it on the TV exactly as one shared phone would run it, one seat per player, with claw-core's screen mode on (`MinigameLayout.setScreen`: every seat upright, a zone grid past four). Each phone turns into a touchpad (`Pad.js`): its touches go to the TV as Room `PAD` messages (down and up at once, moves at most every 33 ms) and are replayed there as pointer events inside that player's zone. The game never knows the touches came from a phone. The round ends in the usual `RESULT`.

Before this work, Sumo was the only game the TV ran. Every other TV round was a phone game: each phone played its own copy and the TV showed who was ready and the scores.

## The test

`qa/tvsweep.js` (CI: `.github/workflows/tv.yml`, on GitHub's browsers) runs every multiplayer game on a 1280×720 TV with 2 phones, and with 4 where the game seats four. Each phone touches at random (taps, drags, holds) through the real touchpad and room code (loopback transport). It records whether the game came up on the TV with the pads up, how many touches reached the game's layer on the TV for each seat, whether the game ended, page errors, and a picture of the TV mid-game (in the log as `PIC` lines; uploads can't be fetched from Claude's sessions).

**Dec 23 (runs 51435901175 and 51439755035):** all 66 games came up on the TV at 2 seats, and all 32 four-seat games at 4. Every seat's touches reached the game. No page errors. The pictures showed 13 games drawing their second player upside down (below). That proves the relay, the start and the picture; it doesn't prove a game plays well. Nothing here has run on a real TV or real phones.

## Live-room games (Dec 28)

Four games were built for a TV and a room of phones from the start, and also run with no TV: Capture the Pearl, Blind Crew, Floor Is Lava, Something Fishy. They don't use the touchpad: each phone draws its own screen. See [`LIVE_ROOMS.md`](LIVE_ROOMS.md).

## Game by game

| Group | Games | On the TV |
|---|---|---|
| **Action games, upright (31)** | Sumo Spheres, Bumper Cars, Tag, Snowball Fight, Turf War, Lily Pad Leap, Light Cycles, Musical Chairs, Red Light Green Light, Block Party, Rooftop Run, Sack Race, Balloon Pump, Pancake Stack, Mini Golf, Loot Catch, Steady Hand, Odd One Out, Grid Recall, Snap Strike, Sweeper, Coin Rush, Sky Fall, Penalty, Hot Potato, High Noon, Boot Hill Barrage, The 4:15 to Perdition, Rift Dive, Go-Kart Grand Prix, Water Balloon Toss | **The TV runs them now** (PR 1), as it runs Sumo. Each seats what it seats on one phone (2 or 4); Sumo seats 12. Every seat reads upright in the sweep's pictures. |
| **Action games, second player upside down (13)** | Mine Cart Mayhem, Vault Heist, Shape Snap, Speed Boat, Clear Out, Little Big City, Orb Deflect, Rhythm Forge, Bowling, Claw Pinball, Puck, Tree Climb, Chomp Champs | **The TV runs them** (PR 1b, with claw-core #51). At two players they drew the second player's half turned round for the far end of a phone; on a TV (screen mode) each now draws that half upright and takes its touches the right way up. |
| **Board games (12)** | Yatzy, Shut the Box, Pig, Dots and Boxes, Mancala, Tide Lines, Big Grid, Hot Dice, Claw Race, Kelp Maze, Animal Stack, Brainrot Tower | **The TV runs them with a change** (PR 2). See below. |
| **Board games, words upside down (2)** | Four in a Row, Memory Match | **The TV runs them** (PR 1b), the board-game way, with the second player's words upright (claw-core #51). |
| **Two thumbs (1)** | Tank Clash | **The TV runs it** (PR 3): the phone's pad takes two fingers, each its own pointer on the TV (move on the left, fire on the right). |
| **A pick that must stay hidden (1)** | Shell Game | **The TV runs it** (PR 1b, claw-core #51): on a TV a pick dims all three buttons until the reveal. Proof below of why it couldn't as it was. |
| **Secrets (2)** | Liar's Dice, Code Breaker | **Can't** as one screen (proof below). **Other way, done (PR 4):** the TV shows the table, each phone shows only its own dice or code. |
| **Phone-only (4)** | Trivia, Higher or Lower, Stop the Clock, Sparkwright Sprint (archived Dec 31: off the TV and out of the arcade; the controller code stays, unused) | **Can't through the touchpad** (proof below). **Other way, done (PR 6):** the question, card, clock or run is on the TV; each phone is answer buttons, a STOP button or a controller. |

### Board games: why the touchpad alone fails, and the change

- A board is one shared picture that whoever is up taps anywhere on. The touchpad maps each phone to its own zone (half the TV at two), so a player can only reach their half of the board.
- A touchpad is blind: on a phone you see the piece under your thumb; on a TV you can't see where your thumb is until it lands.
- The table games turn the board round to face whoever is up (`.flip`), which is upside down on a TV everyone watches from the front.
- The table games take a tap from anyone (on one phone, people take turns by honour). With every phone live, anyone could play anyone's turn.

**The change:** in board games, the player whose turn it is gets the whole board. Their touch shows a cursor in their colour on the TV; they aim, and lifting the finger taps there (drag games, Animal Stack and Brainrot, pass the drag through live). Taps from the others are ignored. The board stays upright on the TV.

### Shell Game: proof, and the other way

Every player picks a cup at the same moment, and "your pick is secret until you have all locked in" (ShellGame.js). On the TV, a pick is a touch on a button in that player's zone, and the button changes when it's pressed, on the one screen everybody is watching. So the TV shows each pick before the reveal. **Other way:** on the TV the buttons don't show a pick until the reveal (just LOCKED IN), and the phone shows its own pick.

### Liar's Dice and Code Breaker: proof, and the other way

Liar's Dice needs each player to see their own five dice and nobody else's. Code Breaker needs each player to set and keep a code the other can't see. A TV is one picture the whole room sees: any pixel that shows your dice or your code shows it to everyone, so no layout on the TV keeps the secret. (On one phone the games manage with HOLD TO PEEK while the other looks away; on a TV the other player can't look away from their own screen.) **Other way, same outcome:** the TV shows the table (cups, bids, the reveal; the guess rows and their marks), and each phone shows only its owner's dice or code plus the buttons for their go. **Done (PR 4):** Room `PRIV` sends a card from the TV to one phone only (kept and sent again every tick, so a phone that blinks off gets it back), drawn on that player's pad from data, never as HTML (`board/Secret.js` is how a game asks). Liar's Dice on the TV: both cups stay shut, no HOLD TO PEEK, each player's dice go to their phone every round, bids through the board-game cursor. Code Breaker on the TV: nobody can set a code where everyone can see it, so both codes are dealt at random, each shown only on its owner's phone, and the guessing starts at once (my default; on one phone you still set your own). After a win the other player goes on from their phone (or taps FORFEIT on the TV); the winner's phone says to keep the code hidden, and if the phone still playing leaves the room for a minute the win is called (`Secret.gone`). A phone on an older build can't show a secret, so the TV doesn't deal these two to a room with one.

### Phone-only games: proof, and the other way

Trivia, Higher or Lower and Stop the Clock exist only as one-player rounds (`onlineOnly`: each phone plays the same questions alone for a score). There's no version of them where several people share one screen, so there's nothing for the touchpad to drive: on the TV the sweep could only start one player's solo round. Sparkwright Sprint is a relay: one player at a time runs the level on the whole screen with ◀ ▶ held and JUMP pressed together. **Other way:** for the three quiz games, the TV shows the question, the card or the clock, and each phone becomes big answer buttons (the Jackbox pattern); for Sparkwright, the runner plays on their phone and the TV shows their run and the race board.

**Done (PR 6):** the quizzes: the TV shows the question and four answers (Trivia), the card (Higher or Lower) or the target and the clock (Stop the Clock), with a strip of every player along the bottom (✓ once they've answered, never what); each phone shows its player's buttons, sent from the TV in the same private card as the secrets (`PRIV` with `ask`), and the press comes back as new Room message `ANS`. The scoring is each game's own, timed from when the buttons light, less each phone's lag. Stop the Clock hides the countdown bar and the ✓s, which would give the time away. Sparkwright Sprint: the run is on the TV, and whoever is up drives it with their phone as a controller (◀ ▶ JUMP TOOL, and 1-6 and ✕ for the parts tray), each button a key pressed on the TV through new Room message `KEY`, only for the player whose go it is. The other phones are told whose shift it is. A phone on an older build can't do these, so the TV deals them only when every phone can.

### Twelve players

Caleb asked (Dec 23) for more games that seat twelve. Sumo Spheres did already. Four more do now (claw-core #52, screen mode only, so phones and HundredBlockDash keep their four): **Bumper Cars** (the rink grows with the room, past four seats), **Tag** (each player starts on their own stretch of the edge), **Musical Chairs** (one chair fewer than players, round after round), **Snowball Fight** (the yard is copied side by side, one copy for every four players, each with its own walls), **Block Party** (a line of twelve smaller dancers, the camera further back) and **Sack Race** (twelve narrower lanes, the camera higher). `TvLive.SCREEN` lists them; the TV seats up to 12 in each. Side-on games give each player a strip of the screen's width, so at twelve a phone's pad maps to a twelfth of the TV.

**Eight more (Dec 28, Caleb: "start the 8 games"):** Coin Rush, Turf War, Sky Fall, Sweeper, Light Cycles, Red Light Green Light, Rooftop Run and Lily Pad Leap. With the seven above and the quizzes, 18 games seat a full room on the TV. These play on **wide arenas**: past four seats the lawn, yard, pad or pond widens with the room, so each player keeps the ground they'd have at four and the picture fills a 16:9 TV. Every figure has its name over it, the score strips stand in two rows along the top and bottom, and a phone's drag needs only as far a push as it does on a shared phone. The three played in rounds (Light Cycles, Lily Pad Leap, Rooftop Run) are three rounds with a point for every player you outlast, so twelve players don't end on nine zeros. `qa/tvtwelve.mjs` plays all eight at every size with no browser.

## What every TV game still has to live with

- **Who tapped first.** The TV judges a touch by when it arrives. A phone on cellular through the relay arrives later than one on the same Wi-Fi as the TV, so in Snap Strike, High Noon, Shape Snap, Grid Recall and Rhythm Forge it can lose a race it won. **Fix (PR 3, done):** the TV times every phone once a second while a game runs (Room `PING`/`PONG`; a phone's lag is half its quickest round trip of the last eight). In those five games (`TvLive.FAIR`) each touch is held until it has the slowest phone's lag, capped at 200 ms, so everyone plays with the same lag. A phone slower than that cap still loses its excess.
- **Screen mirroring delay.** AirPlay or Cast can add 100–300 ms between the TV room's screen and the TV (estimate, `DESIGN.md` §13 risks; not measured). Everyone sees the same delay, so it's fair, but it can feel slow. A TV with its own browser opening the site, or a laptop on HDMI, avoids it.
- **Landscape TVs.** Most face-off arenas were drawn for a phone held upright, so on a 16:9 TV they fill the middle third and leave the sides empty (the pictures). Side-on games (Block Party, Sack Race, Balloon Pump, Pancake Stack) fill it. Widening an arena for a TV is per-game work in claw-core; the eight games added Dec 28 have it past four seats, with the pieces in `StageKit` (`wideArena`, `arenaCam`, `nameTags`) for the next ones.
- **Big rooms.** 25 games seat 2 and most others 4; a TV room holds 12. **Done (PR 5):** a room bigger than a game takes turns. The TV seats the players who've played the fewest games on it (longest ago first, then at random); the rest see YOU'RE WATCHING THIS ONE on their phone and who's playing, score nothing that round and are marked 👀 in the result. Points and drinks are worked out among the players, as if the room were just them. Which games a big room gets: a game the room fits, a game where only one sits out, or a game that seats four or more (so 4-seat games for a room of 5 to 12, never a 2-player game for eight). A game every phone can play at once (a phone game) goes to the phones instead, where nobody waits.

## Order of work

1. PR 1: the TV runs the 31 upright action games, dealt first on the TV's wheel. This survey and its CI job.
   PR 1b: the 13 action games with an upside-down second player, upright on a TV, plus Four in a Row, Memory Match and Shell Game (claw-core #51 first). It also fixes every player starting on the near side of the arena on a TV (Snowball Fight, Bumper Cars, Tag and others: `seatEdge` said 'bottom' for every seat).
   PR 1c: Bumper Cars, Tag, Musical Chairs, Snowball Fight, Block Party and Sack Race seat 12 on a TV (claw-core #52 first).
2. PR 2: board games (cursor, whole board for whoever's up, upright): 12 now, Four in a Row and Memory Match with PR 1b.
3. PR 3: Tank Clash's two-finger pad and equal timing for the who-tapped-first games (`claude/tv-two-thumbs`). Shell Game's hidden picks came in PR 1b.
4. PR 4: Liar's Dice and Code Breaker with private phones (`claude/tv-secrets`).
5. PR 5: big rooms take turns in 2- and 4-seat games (`claude/tv-turns`).
6. PR 6: Trivia, Higher or Lower, Stop the Clock on the TV; Sparkwright Sprint on the TV with the phone as a controller (`claude/tv-quiz`). With it, every multiplayer game runs on the TV.
