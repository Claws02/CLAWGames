# Status: CLAWGames

**Updated:** 2026-12-19 · **State:** Active
**One line:** Every HundredBlockDash minigame in one arcade app, plus solo games (Playroom Parkour, Sparkwright, Tiny Planet), quick board games and online rooms. Live on GitHub Pages.

This is the hand-off. Read it first; update it in the same PR as the work (see `CLAUDE.md`, Session protocol). History goes in [`LOG.md`](LOG.md).

## In flight

- Online play across networks (Caleb, Dec 19: "works anytime, over different WiFi networks"). Three PRs, merge in order: steadier matchmaking (`claude/online-matchmaking`, after claw-core #49), the Cloudflare relay with a monthly cap (`claude/cloudflare-relay`), and the online CI job (`claude/online-ci`). The relay is off until Caleb sets up the Worker (`cloudflare/turn-worker/README.md`).

- Release push: [`RELEASE_READINESS.md`](RELEASE_READINESS.md) ranks the gaps between the arcade and the App Store. Merged Dec 16 in PR #122 (Caleb asked for one PR): Settings (gap 1), crash safety net (gap 2), privacy and credits pages (gap 3, contact clawengineering@gmail.com), pause when hidden (gap 6), App ID `com.clawengineering.clawgames`, the baseline record (gap 8), Quick Play without solo, and time limits that don't count while the phone is locked. Lockfile (gap 8): PR on `claude/arcade-lockfile`. Next: the 1024 px icon (gap 7), which needs a sharp copy of the crab; the CSP after testing rooms with it.
- Little Big City: PR #113 on `claude/little-big-city-scaling`: the spawn-camping fix, and Caleb's pick to keep the career scaling (all three): new cities (Downtown → Beach Town → Snowy Peaks → Neon Night → Moon Base, a fresh start with +50% coins each), no 10.9× size cap in solo (30×, with a mall, a castle and an airport to swallow), and upgrades that go on past level 5.
- Porta Potty Racer: real air control (PR #111) and a flying-first balance with gaps and a long grind per stage (PR on `claude/potty-flight-balance`; tuned with `qa/potty-econ.mjs`). Next: the garage redesign (one upgrade at a time, a big cart that changes, clear values, a stage map).
- Porta Potty Racer: PR on `claude/potty-egg-glide`: glide roll flipped (gas = nose up, brake = nose down), stage cards fit without side scrolling, and the brake-hold thank-you Easter egg (100 000 coins first time, 5 000 after).
- The rope tool belt (auto-recipe search, real playtest log, level-design skill) is committed on a local branch, not pushed yet.

## Next up (ranked)

1. Real-device game night for the online audit (`docs/ONLINE_AUDIT.md` test sheet), including Wi-Fi against cellular once the relay is on. None of the online play has been tried on real phones over real WiFi yet.
2. Turn the relay on: Worker address in `TURN_CREDENTIALS_URL` once Caleb's Cloudflare setup is done (`cloudflare/turn-worker/README.md`).
3. Room UX: a live score rail. Then TV mode where the TV runs the games (`docs/DESIGN.md` §13).
4. More online games. Easy conversions: High Noon, Grid Recall, Rhythm Forge, Pinball. Medium: Bowling, Block Party, Sack Race, Red Light Green Light, Rooftop Run, Yatzy.
5. Play Little Big City on a phone and in a two-phone room; tune stick and growth, and the career's pace (coins, upgrade prices, mission difficulty).
6. Porta Potty Racer after the v2 phone test: tune flight lift, prices (`COSTS`) and star goals (`GOALS`) in `Sim.js` from how it feels; add product colour tokens.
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
- Phone test of Porta Potty Racer v2 (merged in PR #109; test list in the PR).
- Switch the GitHub default branch from `claude/main` to `main` (Settings > General > Default branch). `claude/main` is 332 commits behind `main`.
- Cloudflare setup for the relay (account, TURN key, usage token, Worker): `cloudflare/turn-worker/README.md`, then send the Worker address.
- Try the computers and iPads changes on a real laptop and iPad (merged in PR #107).
- Phone test of Little Big City's new cities, 30× size and endless upgrades (PR #113; test list in the PR).
- Which unmerged branches to keep (listed in the repo-standard PR).

## Known issues

- `claude/main` has 5 commits that aren't on `main` (Safari share arrow, QR join and Pages deploy, an older CLAUDE.md). The QR join and share arrow look superseded by PR #92 (inferred, not diffed line by line).

## Read more

- [`OVERVIEW.md`](OVERVIEW.md): every game, how to play, where the online code lives, tests, and the full table of what shipped before this log.
- [`DESIGN.md`](DESIGN.md), [`ONLINE_AUDIT.md`](ONLINE_AUDIT.md), [`ADDING_A_GAME.md`](ADDING_A_GAME.md).
