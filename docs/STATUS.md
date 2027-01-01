# Status: CLAWGames

**Updated:** 2027-01-01 · **State:** Active
**One line:** Every HundredBlockDash minigame in one arcade app, plus solo games (Playroom Parkour, Tiny Planet, Little Big City), quick board games and online rooms. Live on GitHub Pages.

This is the hand-off. Read it first; update it in the same PR as the work (see `CLAUDE.md`, Session protocol). History goes in [`LOG.md`](LOG.md).

## In flight

- **Who is who, and everybody picks their player (Jan 1, branch `claude/together-who-is-who`):** a character and a colour of your own at the start of every online room, and your name on that colour everywhere, over the figures too. **Merge order:** claw-core's `claude/who-is-who` first, then this. **Next:** film the games again for the cards before each round (`[films:…]`, see [`TOGETHER.md`](TOGETHER.md)); a real game night.

- **Play Together rebuilt (Dec 31, branch `claude/together-captain`):** the captain's phone runs everything, the iPad or TV only shows things, and every game has a film, what it is and its controls before it starts. [`TOGETHER.md`](TOGETHER.md). This branch also carries the player-counting PR (#154), so there is one to merge. **Next:** a real game night (an iPad and iPhones); then the score labels that cover the play area at twelve players (claw-core).

- **Ready for the business side (Dec 31, branch `claude/business-ready`):** one address setting (`src/site.js`), link previews and a direct link for all 86 games (`?play=<id>`, `play/<id>/`), SHARE on every result, private player counts, saves that can move house, the Host Pass and optional ads. Payments, ads and the save hand-off ship off; players are counted since the counting server went up (below). The shared code (`src/biz`, `qa/biz`) is written here and copied unchanged into the other three games: change it here, `node qa/biz/copies.mjs --write`, copy both folders, one pull request each. Read next: [`GO_LIVE.md`](GO_LIVE.md), [`SPIKE_RUNBOOK.md`](SPIKE_RUNBOOK.md), [`HOST_PASS.md`](HOST_PASS.md).
  **Next, each waits on Caleb's yes:** a domain and hosting off GitHub Pages; a Paddle sandbox account to try the Host Pass for real.
  **Names to check before spending on publicity (nobody has checked them):** CLAW Games itself, Light Cycles (a film's bikes; previews and shares already say "Neon Trails"), Chomp Champs, Little Big City, Brainrot Tower, Floor Is Lava, Yatzy, and ELEMENTAL and Snarlwood in their repos.

- **Player counts are live (Dec 31, branch `claude/business-counting`):** the counting Worker is on Cloudflare at Caleb's yes, with a private numbers page made for a phone. Each game is counted once its own pull request with the address in `src/site.js` is merged. Read next: [`cloudflare/count-worker/README.md`](../cloudflare/count-worker/README.md). Possible follow-ups: how many players come back after a week (it would need more kept on the device), a line for each minigame.

- **Sparkwright archived (Dec 31, branch `claude/archive-sparkwright`):** Caleb asked. The campaign and Sparkwright Sprint are out of the solo hub, the party grid, rooms and the TV; the code is whole in `src/arcade/archive/sparkwright/`. Bringing it back is one `git revert`: steps in [`src/arcade/archive/README.md`](../src/arcade/archive/README.md). Possible follow-up: clips for Sweeper, Coin Rush and Sky Fall, which have none, so `qa/gamecards.js` fails its first check (it did before this too).

- **One PR for all of Dec 28's TV work (branch `claude/tv-eight-more`, PR #151):** the three items below, in one merge. **Merge order:** claw-core PR #54 first (with a merge commit, so the commit pinned here is on its `main`), then #151.
- **Eight more 12-player TV games (Dec 28, branch `claude/tv-eight-more`):** Coin Rush, Turf War, Sky Fall, Sweeper, Light Cycles, Red Light Green Light, Rooftop Run and Lily Pad Leap seat 12 on the TV, on arenas that fill the screen. Next: a game night on a real TV.
- **Four live-room games for up to 12 (Dec 28):** Capture the Pearl, Blind Crew, Floor Is Lava and Something Fishy (Caleb picked them; no Team Tug, no spam tapping, not Crab Court or Crab Ball for now). One game the whole room is in at once, on the TV or, with no TV, from the phone that opened the room; everyone starts on the same GO and every screen shows everyone's live scores. How it works: [`LIVE_ROOMS.md`](LIVE_ROOMS.md). Next: a real room of people, then tune (list in `src/games/live/GAME_BASELINE.md`).

- **12-player TV games restored (Dec 28):** the six older ones are back; PR #147 had moved `src/claw-core` back to `fca518a`. Possible follow-up: a check that fails a PR whose claw-core pin is older than `main`'s.

- **Code Breaker after a win (Dec 27, branch `claude/tv-codebreaker-finish`):** the other player can finish cracking the code or forfeit; the win stands. Merged Dec 28 (PR #148). Next: try it on one phone and on a TV.

- **Every game on the TV, like Sumo Spheres (Dec 23, Caleb):** a stack of PRs, each on the one before: #138 (the TV runs the 31 upright action games, the sweep), #139 (board games), #140 (16 more upright, with claw-core #51), `claude/tv-twelve` (Bumper Cars, Tag, Musical Chairs, Snowball Fight, Block Party, Sack Race at 12, with claw-core #52), `claude/tv-two-thumbs` (Tank Clash, equal timing), `claude/tv-secrets` (Liar's Dice and Code Breaker, secrets on the phones), `claude/tv-turns` (big rooms take turns), `claude/tv-quiz` (the quizzes and Sparkwright Sprint: with it every multiplayer game runs on the TV). Next: real-device testing on a TV with phones; widening the other arenas for a 16:9 TV. Table, proofs and plan: [`TV_GAMES.md`](TV_GAMES.md). Merge order: claw-core #51, #138, #139, #140, claw-core #52, then tv-twelve (#141), tv-two-thumbs (#142), tv-secrets (#143), tv-turns (#144), tv-quiz.

- **Three fast minigames (Dec 21, branch `claude/fast-minigames`):** Caleb asked for faster-paced minigames for CLAWGames and HundredBlockDash. Sweeper, Coin Rush and Sky Fall live in claw-core (its PR #50); this PR only moves `src/claw-core` to that commit, so the arcade, the wheel and parties list them (quick, 2-4 seats). The bump also brings claw-core's load cover after GO! and the Speed Boat river map, which HundredBlockDash already runs. **Merge order:** claw-core #50 first, then this.

- **Combined PR (Dec 21, branch `claude/combined-clawgames-2026-12-21`):** Caleb asked for one PR to merge, so #129 (claw-core pinned to its main, d3f8513), #130 (crab app icon, no time limit for games with no clock, Code Breaker's vault) and #131 (Little Big City two-player walled city) are folded into it as merges. The originals stay open with a comment pointing to it; Caleb closes them. Phone checks owed are in each LOG entry.

- Online play across networks (Caleb, Dec 19: "works anytime, over different WiFi networks"). Merged Dec 19 (claw-core #49, CLAWGames #128): steadier matchmaking, the Cloudflare relay with a monthly cap, and the online CI job. Dec 23 (`claude/relay-on`): the relay is on, through Caleb's Cloudflare Worker `claw-turn.calebtlawson.workers.dev` (set up through the connector), with a daily `live` CI check. Dec 23 (`claude/online-12`): 12-player rooms proven in CI (`qa/netscale.js`, direct and relay-only, 10 of 10) after a fix for whole-room drops (3-minute reconnect, staggered re-sign-in, relay list cleaned), and a Trystero patch so a guest always gets back in after the relay drops (stale ready-made offers thrown away; 2-player 5/5, 12-player 10/10). Dec 24 (`claude/relay-rejoin`): a guest the host still shows away now asks for its seat again, and signs in afresh if the link went one-way; 12-player relay drops 40 of 40, slowest 31 s (were 23 of 137 stuck).

- Release push: [`RELEASE_READINESS.md`](RELEASE_READINESS.md) ranks the gaps between the arcade and the App Store. Merged Dec 16 in PR #122 (Caleb asked for one PR): Settings (gap 1), crash safety net (gap 2), privacy and credits pages (gap 3, contact clawengineering@gmail.com), pause when hidden (gap 6), App ID `com.clawengineering.clawgames`, the baseline record (gap 8), Quick Play without solo, and time limits that don't count while the phone is locked. Lockfile (gap 8) merged Dec 19 (#123). The 1024 px icon (gap 7), no time limit for games with no clock, and Code Breaker's vault: in the Dec 21 combined PR. Next: the CSP after testing rooms with it; the Xcode steps are Caleb's.
- Little Big City: two-player PvP in a walled city, in the Dec 21 combined PR (Caleb, Dec 20: longer, faster growth, a walled map so players have to eat each other). Merged before: PR #113 (cities, 30× cap, endless upgrades), PR #124 (faster growth in later cities).
- Porta Potty Racer: four new stages (Boardwalk Beach, Jungle Canopy, Neon Rooftops, Sky Islands) and three new vehicles (Turbo Throne, Monster Dunny, Sky Loo), merged Dec 19 in PR #125 (Caleb asked for the merge). Air control, the flying-first balance, the glide-roll flip and the Easter egg merged earlier in PR #122. Next: the garage redesign (one upgrade at a time, a big cart that changes, clear values, a stage map).
- The rope tool belt (auto-recipe search, real playtest log, level-design skill) is committed on a local branch, not pushed yet.

## Next up (ranked)

1. Real-device game night for the online audit (`docs/ONLINE_AUDIT.md` test sheet), including Wi-Fi against cellular once the relay is on. None of the online play has been tried on real phones over real WiFi yet.
2. HundredBlockDash and ELEMENTAL: put the Worker addresses in their games (their own sessions; addresses in `cloudflare/turn-worker/README.md`).
3. Room UX: a live score rail for the 17 phone games (the four live-room games have one). TV mode: the rest of [`TV_GAMES.md`](TV_GAMES.md)'s order of work.
4. More online games. Easy conversions: High Noon, Grid Recall, Rhythm Forge, Pinball. Medium: Bowling, Block Party, Sack Race, Red Light Green Light, Rooftop Run, Yatzy.
5. Play Little Big City on a phone and in a two-phone room; tune stick and growth, and the career's pace (coins, upgrade prices, mission difficulty).
6. Porta Potty Racer on a phone: how the four new stages and three vehicles feel; tune `STAGES`, `VEHICLES`, `COSTS` and `GOALS` in `Sim.js` from that (`qa/potty-econ.mjs --check` keeps the grind at 6 to 13 runs a stage).
7. Upright text for the second player on a computer, game by game (claw-core screen mode, as Sumo has).
8. Playtest the Jungle rope courses J1 to J12 on a phone (merged in PR #101 and #102).

## Later / ideas

- Crab Royale mode (bottom third out each round).
- More live-room games: Crab Court (Most Likely To as a silly trial: excuses, bets, bribes) and Crab Ball (six-a-side, drag to run, let go to kick). Designed, not picked (Caleb, Dec 28). Ask before building.
- Accounts and friends across networks (needs a backend) and store packaging (`docs/DESIGN.md` §4, §11).
- Publishing goal: about 10 solid games before an app store account.

## Waiting on Caleb

- Merge the Settings screen PR after a one-minute look (test list in the PR), then the crash net PR, then the privacy and credits PR (in that order).
- Drinking mode: decided Dec 15, keep it for now and take it out of the App Store build at publish. The 21+ edition with drinking mode lives on the website only, behind a 21+ screen (Caleb, Dec 15); both pieces get built near publish.
- Pick the 10 games that lead the store listing (gap 10).
- Phone test of the Porta Potty Racer new stages and vehicles (merged in PR #125; test list in the PR).
- Switch the GitHub default branch from `claude/main` to `main` (Settings > General > Default branch). `claude/main` is 332 commits behind `main`.
- Cloudflare setup for the relay (account, TURN key, usage token, Worker): `cloudflare/turn-worker/README.md`, then send the Worker address.
- Try the computers and iPads changes on a real laptop and iPad (merged in PR #107).
- Phone test of Little Big City's two-player walled city (PR on `claude/little-big-city-pvp`; test list in the PR).
- Which unmerged branches to keep (listed in the repo-standard PR).

## Known issues

- `claude/main` has 5 commits that aren't on `main` (Safari share arrow, QR join and Pages deploy, an older CLAUDE.md). The QR join and share arrow look superseded by PR #92 (inferred, not diffed line by line).

## Read more

- [`OVERVIEW.md`](OVERVIEW.md): every game, how to play, where the online code lives, tests, and the full table of what shipped before this log.
- [`DESIGN.md`](DESIGN.md), [`ONLINE_AUDIT.md`](ONLINE_AUDIT.md), [`ADDING_A_GAME.md`](ADDING_A_GAME.md).
