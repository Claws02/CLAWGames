# Status: CLAWGames

**Updated:** 2026-12-19 · **State:** Active
**One line:** Every HundredBlockDash minigame in one arcade app, plus solo games (Playroom Parkour, Sparkwright, Tiny Planet), quick board games and online rooms. Live on GitHub Pages.

This is the hand-off. Read it first; update it in the same PR as the work (see `CLAUDE.md`, Session protocol). History goes in [`LOG.md`](LOG.md).

## In flight

- Release push: [`RELEASE_READINESS.md`](RELEASE_READINESS.md) ranks the gaps between the arcade and the App Store. Gap 1, a Settings screen (sound, music and effects volume, vibration, calmer motion), is PR on `claude/arcade-settings`. Gap 2, a crash safety net, is PR on `claude/arcade-crash-net` (stacked on the Settings PR). Gap 3, privacy policy and credits pages, is PR on `claude/arcade-privacy-credits` (stacked on the crash net PR). Gap 6, pause when the app is hidden, is PR on `claude/arcade-pause-on-hide` (stacked on the privacy PR). Gap 8's baseline record (`GAME_BASELINE.md`, icon credit) is PR on `claude/arcade-baseline-record` (stacked on the app ID PR); the lockfile waits on Caleb's OK to run `npm install`. Next: the 1024 px icon (gap 7), which needs a sharp copy of the crab. App ID changed to `com.clawengineering.clawgames` (Caleb's OK, Dec 15) on `claude/app-id-clawengineering` (stacked on the pause PR). Support contact: clawengineering@gmail.com (on the privacy page). Quick Play without a solo option, and game time limits that don't count while the phone is locked: PR on `claude/quickplay-no-solo` (stacked on the baseline PR). **Caleb (Dec 16): all of these, plus the Porta Potty work below, are combined into one PR on `claude/clawgames-release-batch`; the separate PRs #114 to #121 are closed.**
- Little Big City: PR #113 on `claude/little-big-city-scaling`: the spawn-camping fix, and Caleb's pick to keep the career scaling (all three): new cities (Downtown → Beach Town → Snowy Peaks → Neon Night → Moon Base, a fresh start with +50% coins each), no 10.9× size cap in solo (30×, with a mall, a castle and an airport to swallow), and upgrades that go on past level 5.
- Porta Potty Racer: four new stages (Boardwalk Beach, Jungle Canopy, Neon Rooftops, Sky Islands) and three new vehicles (Turbo Throne, Monster Dunny, Sky Loo): PR on `claude/potty-maps-vehicles`, waiting on Caleb's review and merge. (Air control, the flying-first balance, the glide-roll flip and the Easter egg merged in PR #122.) Next: the garage redesign (one upgrade at a time, a big cart that changes, clear values, a stage map).
- The rope tool belt (auto-recipe search, real playtest log, level-design skill) is committed on a local branch, not pushed yet.

## Next up (ranked)

1. Real-device game night for the online audit (`docs/ONLINE_AUDIT.md` test sheet). None of the online play has been tried on real phones over real WiFi yet.
2. TURN relay for rooms on strict networks: paste credentials into `TURN_SERVERS` (see `docs/TURN.md`).
3. Room UX: a live score rail. Then TV mode where the TV runs the games (`docs/DESIGN.md` §13).
4. More online games. Easy conversions: High Noon, Grid Recall, Rhythm Forge, Pinball. Medium: Bowling, Block Party, Sack Race, Red Light Green Light, Rooftop Run, Yatzy.
5. Play Little Big City on a phone and in a two-phone room; tune stick and growth, and the career's pace (coins, upgrade prices, mission difficulty).
6. Porta Potty Racer on a phone: how the four new stages and three vehicles feel; tune `STAGES`, `VEHICLES`, `COSTS` and `GOALS` in `Sim.js` from that (`qa/potty-econ.mjs --check` keeps the grind at 6 to 13 runs a stage).
7. Upright text for the second player on a computer, game by game (claw-core screen mode, as Sumo has).
8. Playtest the Jungle rope courses J1 to J12 on a phone (merged in PR #101 and #102).

## Later / ideas

- Crab Royale mode (bottom third out each round); live TV games (Tug of War, Most Likely To) once `Room` has a live-round message.
- Accounts and friends across networks (needs a backend) and store packaging (`docs/DESIGN.md` §4, §11).
- Publishing goal: about 10 solid games before an app store account.

## Waiting on Caleb

- Merge the Settings screen PR after a one-minute look (test list in the PR), then the crash net PR, then the privacy and credits PR (in that order).
- Drinking mode: decided Dec 15, keep it for now and take it out of the App Store build at publish. The 21+ edition with drinking mode lives on the website only, behind a 21+ screen (Caleb, Dec 15); both pieces get built near publish.
- Pick the 10 games that lead the store listing (gap 10).
- Review and merge the Porta Potty Racer new stages and vehicles PR (pictures and a phone test list in the PR).
- Switch the GitHub default branch from `claude/main` to `main` (Settings > General > Default branch). `claude/main` is 332 commits behind `main`.
- TURN relay credentials, if rooms fail on a strict network.
- Try the computers and iPads changes on a real laptop and iPad (merged in PR #107).
- Phone test of Little Big City's new cities, 30× size and endless upgrades (PR #113; test list in the PR).
- Which unmerged branches to keep (listed in the repo-standard PR).

## Known issues

- `claude/main` has 5 commits that aren't on `main` (Safari share arrow, QR join and Pages deploy, an older CLAUDE.md). The QR join and share arrow look superseded by PR #92 (inferred, not diffed line by line).

## Read more

- [`OVERVIEW.md`](OVERVIEW.md): every game, how to play, where the online code lives, tests, and the full table of what shipped before this log.
- [`DESIGN.md`](DESIGN.md), [`ONLINE_AUDIT.md`](ONLINE_AUDIT.md), [`ADDING_A_GAME.md`](ADDING_A_GAME.md).
