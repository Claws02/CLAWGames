# CLAWGames — design v0.1

**Status:** draft, rounds 1–2 of scoping answered (2026-10-09). Phase 0 in progress.
**One line:** every HundredBlockDash minigame, in one arcade app, played against friends or bots.

## Decisions taken

| Fork | Decision |
|---|---|
| Code source | **Shared core.** Minigames, engine and net live in one place. Both HundredBlockDash and CLAWGames use them. |
| Game selection | **All four:** Arcade grid, Spin the wheel, Party playlist, Vote/draft |
| Ways to play | **All four:** Same device, phones in the same room, online friends, bot difficulty tiers |
| Platform | **Web + Capacitor** (same setup as HundredBlockDash: web first, then iOS/Android) |
| Core home | **New repo `claws02/claw-core`**, mounted as a git submodule at `<app>/src/claw-core/` in both apps |
| Look & feel | **Bright party / cartoon** (Mario Party / WarioWare energy) |
| Progression | **Light stats + trophies.** Everything is unlocked, there's no economy, and stats are kept per game and per friend. |

---

## 1. What we inherit from HundredBlockDash

What's in the HundredBlockDash repo now:

| Asset | State |
|---|---|
| Minigames | 46 files in `src/minigames/`, 43 profiled in `MG_PROFILE` (`src/config/MinigameRegistry.js:507`) |
| Metadata | `MG_INFO` (icon, title, rules text) and `MG_PROFILE` (genre, control, wire, seats, live) |
| Genres | reflex · race · nerve · scramble · aim · push · brain |
| 3–4 player games | **Only 9** are `live` at 2–4 seats: sortrush, snapstrike, steadyhand, lootcatch, sumospheres, lightcycles, gridrecall, oddoneout, brainrot. The other 34 are 1v1. |
| Bots | Each game has `start(isBot, onWin, botSkill)`. `botSkill` is a 0–1 number. |
| Net | Trystero WebRTC P2P, `src/net/*`, 2–12 players. Each game has a `wire` tag: 22 snapshot, 7 exact, 6 events, 3 stamp, 5 none. |
| Build | No bundler: ES modules served static, vendored three.js + cannon.js, Capacitor 8 |
| QA | About 100 Playwright test scripts in `qa/` |

**Risk to watch first:** the 4-player library is thin, and that's by design. With 3–4 people at the table, only 9 games are playable. The registry says the other 34 are 1v1 **on purpose** ("what is left at two is left at two on purpose", `blockedReason` in `MinigameRegistry.js`), so they aren't waiting to be converted. Every mode filters by seat count, so a 4-player party keeps drawing from those 9. **Growing the 3–4 player pool means new games built for 3–4 from the start.** The 64 archived games are the cheapest source to look at first.

**How tied the games are to the board game:** loosely. The games import `GameState` (`state.mgActive` ×97, `state.players` ×48, plus a few `mgType` and `mgBag` reads), `MinigameManager`, `AudioManager` and the `Stage*` engine files. They don't touch board logic. That makes them extractable.

## 2. Architecture

```
claw-core/                     ← shared (see open question Q1 for where it lives)
  minigames/   *.js + registry (MG_INFO, MG_PROFILE)
  engine/      Stage, StageKit, StageSets, StageDirector, AudioManager, Fx, Physics, CharacterRig
  net/         NetSession, NetTransport, NetMinigame, NetSync, ReadyGate, protocol
  host/        MinigameHost.js  ← NEW: the only thing a game talks to
  vendor/      three, cannon

HundredBlockDash/   board game  → provides a BoardHost
CLAWGames/          arcade app  → provides an ArcadeHost
```

**The MinigameHost contract** (new). Today a game reads global `state`. Instead, the host gives each game what it needs:

```js
host = {
  seats: [{ id, name, color, kind: 'human'|'bot'|'remote', botSkill }],
  device: 'shared' | 'own',      // one screen vs one phone per player
  layer: HTMLElement,            // where the game mounts
  audio, haptics, stage,
  isActive(): boolean,           // replaces state.mgActive
  finish(result),                // { placements: [seatId...], scores?: {} }
}
```

**Migration path.** We don't rewrite 46 games in one go:
1. **Shim first.** `claw-core/host/GameStateShim.js` exposes the same `state.*` fields the games already read, filled in by whichever host is running. That means **zero edits to games** on day one, and CLAWGames can play all 43 almost straight away.
2. **Convert gradually.** Each game moves to `host.*` when someone next works on it. The shim gets smaller and is deleted at 0 uses.
3. **Results become placements.** `onWin(winner)` is a 1v1 result. Party scoring needs 1st–4th place. The shim maps 1v1 results to placements until each game reports a full ranking.

## 3. App flow

```
Splash → Home
  ├─ Quick Play      → pick players/bots → Arcade grid → game → result → again / back
  ├─ Party           → set up seats → choose a selection mode → N games → podium
  ├─ Spin the wheel  → (shortcut into Party: wheel picks each game)
  ├─ Play together   → Same device | Host room (code) | Join room | Friends (online)
  └─ Profile / Settings / Stats
```

### 3.1 Seat setup (every mode starts here)
- 1–4 seats. Each seat is **Human**, **Bot (Easy / Medium / Hard)** or **Remote** (a friend's phone).
- The player count decides which games you can pick: a game shows up only if `seats[0] ≤ n ≤ seats[1]`, and `live` is required when n ≥ 3. A 1-human game fills the second seat with a bot.

### 3.2 Game selection modes
| Mode | Behavior |
|---|---|
| **Arcade grid** | Cards grouped by genre tab. Filters: player count, control type (tap / thumb). Rows for favorites ★ and recently played. Games that don't fit the current seat count are greyed out, with a reason ("1v1 only"). |
| **Spin the wheel** | A wheel (or slot reel) of the eligible games. Each player gets **one veto per party**, and a veto re-spins. The animation ends on the game card, then a 3-second countdown. |
| **Party playlist** | Best of 3 / 5 / 7 or "first to N points". The playlist is chosen by hand, shuffled, or one game per genre. Each game pays out by placement (4 / 2 / 1 / 0 with 4 players, 3 / 0 with 2) and the standings rail updates between games. Podium screen at the end. |
| **Vote / draft** | Deal 5 eligible games. Players take turns banning one each (hidden ballots on own-phone, pass-the-phone on shared), and the app picks at random from what's left. |

The wheel and the draft can both feed the playlist: the playlist is the container, and those two are ways to fill each slot.

### 3.3 Ways to play
| Mode | Transport | v1? | Notes |
|---|---|---|---|
| Same device | none | ✅ | Split-screen, one-thumb zones (the "control law" in HundredBlockDash's `MINIGAME_CATEGORIES.md`). |
| Phones in same room | Trystero WebRTC P2P, room code / QR | ✅ | Reuses HundredBlockDash's net code. Games with `wire: none` can't sync across phones yet, so they're hidden in this mode until they get net support. **Verify** how far Phase C got (minigames across phones). The plan doc calls it a placeholder, but `NetMinigame.js` and `qa/netmg.js` exist. |
| Online friends | **needs a backend** | Phase 3 | Accounts, a friends list, presence and invites. Gameplay stays on P2P WebRTC, but across different networks it needs a **TURN relay** (about 10–20% of connections fail without one [inference, a common industry figure]). |
| Bot tiers | local | ✅ | Easy/Med/Hard map to `botSkill` ≈ 0.3 / 0.55 / 0.8 **[assumption, needs tuning per game]**. Audit that every game actually reads `botSkill`. A solo "Bot Ladder" climbs through tiers. |

## 4. Online friends: what it costs (candid)

This is the one feature that changes what the product is: it goes from a static app to a service.
- **Backend:** Supabase or Firebase (auth, `friends`, `invites`, presence) **[rec: Supabase, Postgres plus realtime presence]**, plus a hosted TURN service.
- **Store rules:** App Store guideline 5.1.1(v) requires in-app account deletion if you offer accounts **[fact]**. Sign in with Apple is required if you offer other third-party logins **[fact, 4.8, check current wording]**.
- **Kids:** a party-game audience skews young. If under-13s are a target, COPPA applies to accounts and friends lists **[fact]**. **[rec]** No free-text chat in v1. Use emoji reactions and preset quick-chat only.
- **Cheating:** P2P is host-authoritative, so a modded host can cheat. That's fine between friends, but **not** fine for ranked/global leaderboards. Keep v1 unranked.
- **Running cost:** no longer zero. TURN bandwidth is the main variable cost.

**Viability:** same device + same room + bots = **realistic** for v1. Online friends = **stretch**, so phase it after the arcade ships.

## 5. Phases

| Phase | Scope | Exit test |
|---|---|---|
| **0 · Extract** ✅ code done | claw-core split behind AppHost, HundredBlockDash switched to core with no behavior change. Core is now [claws02/claw-core](https://github.com/Claws02/claw-core), a submodule at `src/claw-core/` in both apps. | HundredBlockDash `npm run smoke` + full `qa/` suite still pass |
| **1 · Arcade shell** 🟡 v0 built | Home, seat setup, Arcade grid, Spin the wheel, bot tiers, same device | Every eligible game launches and finishes from the grid at 2 and 4 seats (Playwright). *v0: 5 games verified by `qa/smoke.js`; full sweep pending.* |
| **2 · Party** ✅ v1 | Playlist (3/5/7), Wheel, Shuffle, Draft, Host picks, standings, podium · Play Together (phones in a room) | `qa/party.js` (each picker, 3 seats) · `qa/together.js` (host + guest, 2 rounds, leave) |
| **2b · Same-room online** 🟡 built, not field-tested | 12-player rooms, TV host, 15 parallel games, ghosts, drinking mode | The game-night sheet in `ONLINE_AUDIT.md` passes on real phones |
| **3 · Online** | Accounts, friends, invites, TURN | Two networks, invite → game → result |
| **4 · Ship** | Store art, privacy, Capacitor builds | TestFlight / internal track |
| **ongoing** | New 3–4 seat games (or revived archived ones) | 4-player pool ≥ 20 |

## 6. Phase 0: how the core is mounted (as built)

- Core files live under `src/claw-core/{minigames,engine,config}/` and may import **each other and `../../AppHost.js` only**.
- Each app supplies `src/AppHost.js`. In HundredBlockDash it re-exports the real board modules (live bindings), so behavior is unchanged.
- At extraction, HundredBlockDash's AppHost exports **13 names**: `state, playerCount, setPlayerCount, Bot, DualRead, loadUIManager, PROP_KIT, createCharacterMesh, setBoardPaused, DISTRICT_BIOMES, HBD_BIOMES, MINIGAME_REWARD, MINIGAME_PLACE_COINS`. CLAWGames' ArcadeHost has to provide the same 13. Shrinking that list is the ongoing migration work. `createCharacterMesh` and `PROP_KIT` sit inside the 5.7k-line board `Renderer.js`, and should be the first names to move into core.
- `src/net/` stays in HundredBlockDash for now. It reaches into GameController, Commands and the UI, so pulling out `NetMinigame` is Phase 2 work.
- **Bonus content:** `minigames/archived/` holds **64 more retired games**. They don't run today (their imports are stale), but they're candidates for the arcade.

## 7. Open questions
- Name and mascot for the app. Should the HundredBlockDash characters appear as the playable roster?

## 8. Arcade v0: known gaps
- ~~Intro, ready and result cards in HBD's dark style~~. They're now party-themed by overrides in `app.css` scoped to `body.arcade`. The shared sheet itself still lives in HBD.
- **The empty-scenery stub:** stages that borrow board props get an empty `THREE.Group` per prop, so their roadside dressing is missing. The fix is to move `PROP_KIT` and its builders out of the board's `Renderer.js` into the core.
- **Bot difficulty is per table, not per seat.** The core asks for one `Bot.skill()`.
- **Tabletop mirror mode is off** (the DualRead stub), so every card is shown once, upright.
- **The minigame markup is duplicated** in `index.html` and HundredBlockDash's `index.html`. It belongs in a core-mounted fragment.
- Long names get clipped on wheel slices.

## 9. Party scoring (as built)
- Points by place: **2P 3/0 · 3P 4/2/0 · 4P 4/2/1/0**. Tied seats share the places they occupy, the same rule as the core's coin ladder.
- Seven 3–4 seat games report every seat's score, so they're ranked properly. For the rest only the winner is known, so the winner takes 1st and the others share the remaining places. A draw shares everything.
- The core's standalone `onComplete(winnerId, standings)` now passes `standings` through. That was a HundredBlockDash change with no effect on HBD.
- No game repeats within a party until the eligible pool runs out. A 7-game party at 4 seats can run out, since only 9 games seat 4.
- The final ranking goes by points, then game wins. Seats that are equal on both share the place, and the podium says "SHARED CROWN!".

### Party mixes (as built)
- **Every game has a genre and a length** (`src/arcade/Mix.js`): ⚡ QUICK under about a minute, ⏱ MEDIUM 1–3 minutes, 🐢 LONG 3 minutes and up. Lengths come from an estimate in minutes per game (a table of the known ones, else board games 3.5, a watchdog of 90 s or less 1, else 2), which also gives a party its running time.
- **A party deals from a mix:** 🎉 Everything, ⚡ Quick Fire, 🎲 Board Game Night (the table games, not the stacking ones), 🧠 Brain Teasers, 💥 Action Packed (no board games, nothing long), or ✏️ Custom (any genres × any lengths). Presets show how many games they'd deal at this table, empty ones are hidden, and an empty custom mix can't start. The setup hint gives the count and about how many minutes the party will take.
- **Rotation within the mix:** the mix filters first, then the table's rotation, so nothing repeats until every game in the mix has come round.
- **Balanced mixing:** after a long game, the next comes from the shorter ones when the mix has any.
- The mix is saved per phone. Quick Play's grid gets the same length chips under its genre tabs, and the TV room keeps a mix of its own for its wheel.

## 10. Play Together (as built)
- **Mechanism:** every phone plays the **same seeded challenge at the same moment, alone**, and scores are compared. These are claw-core's *parallel* games: **Snap Strike, Odd One Out, Steady Hand, Loot Catch, Tree Climb, Mini Golf, Balloon Pump, Pancake Stack, Shell Game**, and the time trials **Kart GP, Speed Boat, Rift Dive** (12). In a time trial every phone also broadcasts its racer (Room GHOST, ~9 a second, peer to peer) and draws the others as see-through ghosts on a bigger course; the TV shows the running order. That's all the library supports across phones today. Because nobody shares a screen, a room seats up to **12 players** (`Room.MAX_SEATS`); past four, the points ladder pays the top five (6-4-3-2-1). Sumo, Tank Clash and the other shared-arena games have no real-time cross-phone sync in either app.
- **Transport:** claw-core's `NetTransport` (Trystero WebRTC, Nostr then torrent signaling), namespace `claw-games`. `?net=local` uses a BroadcastChannel loopback for testing.
- **Session:** `src/net/Room.js`, host-authoritative. The protocol is HELLO / ROSTER / ROUND / READY / GO / SCORE / RESULT, plus CMD, CTL and HAT (the captain's phone) and GHOST (time-trial positions, phone to phone). Points use the Party ladder, and totals run for as long as the room is open.
- **Hosts:** a phone (HOST PLAYS TOO on: it takes seats; off: it runs the room only), or a big screen (an iPad, a TV, a laptop) that never plays. A phone can carry up to 4 players and is passed round each round. The big screen has no controls: the captain's phone runs the room. Who may do what, the card with the film before each round, and how the films are made: [`TOGETHER.md`](TOGETHER.md).
- **Drinking mode:** the host's 🍺 DRINKING MODE button switches the room on or off at any time (it starts from the host's 🦀 setting). Each result then carries the sips (one per player, split by place), the winner's handout and a house rule for last place, and every phone and the TV put up the full-screen DRINK card (`src/arcade/DrinkCard.js`). One-device games show the same card after every game, bots excluded.
- **Failure handling:** a phone that never reports is scored 0 after 90 s plus an 8 s grace period. A guest leaving mid-round is dropped from the wait. If the host leaves, the room closes for everyone.
- **Gaps** (the online audit, [`ONLINE_AUDIT.md`](ONLINE_AUDIT.md), is the plan to close these):
  - Nothing has been tried on real phones over real WiFi yet.
  - Messages are fire-and-forget: a phone that misses ROUND, GO or RESULT has no way to catch up.
  - A phone that reloads or drops loses its seat and points; there's no rejoin, no wake lock, no protocol version check.
  - There's no TURN relay (`RELEASE.turnServers` is wired but empty), so about 1 network in 10 can't connect peer-to-peer.
  - There's no live score rail during a round.
  - Late joiners are refused while a round is running.
  - The host can't kick a player.
- **Fixed on the way:** the shared loopback's `leave()` set `closed` before posting "bye", so peers never heard an explicit leave. It's a two-line fix, now in claw-core `main`.

## 11. Packaging
- `npm run build:web` copies the app into `www/` and fails if any shipped import points outside it. `npm run android` / `npm run ios` then works the same as in HundredBlockDash (Capacitor 8).
- **App ID:** `com.clawengineering.clawgames` (Caleb, Dec 15, matching HundredBlockDash's `com.clawengineering.<game>`; was the placeholder `com.clawgames.arcade`). It can't be changed once an app is published.
- Not done yet: icons and splash art (`resources/`), the native `android/` and `ios/` projects (`npx cap add`), and a privacy page. A privacy page is required because Play Together uses public signaling relays (HBD's RELEASE_AUDIT RA-02 covers the same issue).

## 12. Trophies (as built)
- **15 trophies**, each a rule over the stats that returns progress and a goal (`src/arcade/Trophies.js`). They cover first win, games played (10 and 50), variety (10 different games, every game), beating each bot tier, Hard bots in 10 different games, a win in every genre, 3 wins over bots in a row, 10 wheel picks, finishing a party, winning a party, and a Play Together round.
- **A "win" means a human seat won.** Bot trophies need a bot at the table, so beating a friend doesn't count as beating a bot. A loss to a bot resets the streak; draws and human-only games don't.
- **Earned is permanent.** The date a trophy was earned is stored, so changing a rule later never takes one away, and nothing is announced twice.
- **Stats are per phone, in `localStorage`.** Saves from before trophies existed are upgraded when they load. Per-friend stats (the design's "per friend") aren't built yet, because seats have no identities beyond Player 1–4.
- A toast announces each new trophy after the game's result. The home screen shows `earned / 15` and opens the list, earned trophies first, locked ones with a progress bar.

## 13. TV mode: the TV shows everyone playing (planned 2026-11-21)

**One line:** a spare phone or tablet runs TV mode, is screen-mirrored (AirPlay / Cast) to the TV, hosts the room and never plays. The phones are the controllers, and **the TV shows every player playing every game**, not only the scores around it.

### Decisions taken

| Fork | Decision |
|---|---|
| The TV device | **A spare phone or tablet, mirrored.** TV screens are laid out for that first: landscape is two columns at any width, and a phone on its side shrinks the join card so the players stay in view. (The laptop-cast setup from #35 still works; it's no longer the target.) |
| Who runs the room | As built in #35: the TV hosts with no seat, and the first phone in is the captain. |
| What runs the games | **The TV runs them**, as one shared device runs them today, one seat per player. Each phone is a controller for its seat. For the parallel games, each player's playfield becomes a tile on the TV. |
| Phone during a game | **Generic touchpad + mini status**: the phone maps 1:1 onto its seat on the TV, in its seat colour, with a strip for score/place and a buzz when hit. Custom per-game pads come later. |
| Room size | 12, as built (#36). |
| Between rounds | Party mode on the TV, bots filling seats, joining between rounds (built), emoji reactions (built here). |

### The 12-player games

On a TV the controls live on the phones, so a game's arena can hold more players than one phone's touch zones allow. These go to **12 seats on the TV**:

| Kind | Games |
|---|---|
| Party arena | Musical Chairs, Tag |
| Brawl | Sumo Spheres, Snowball Fight, Block Party, Turf War |
| Race / survival | Sack Race, Rooftop Run, Light Cycles |
| Others | Balloon Pump, Pancake Stack, Shell Game |
| Parallel, as 12 tiles on the TV | Snap Strike, Odd One Out, Steady Hand, Loot Catch, Tree Climb, Mini Golf |

That's 18 games. A game isn't dealt when there are more players than it seats, the same rule every mode follows.

### Phases

| Phase | Scope | Exit test |
|---|---|---|
| **1 · TV room** ✅ | Built in #35, #36 and #39. Added here: emoji reactions from the phones, floated up the TV from the sender's row; character faces on the TV's player rows; TV layout for a mirrored tablet or phone. | `qa/tvreact.js` · the existing online probes still pass |
| **2 · TV runs a game** 🟡 2a done | **2a (built, CLAWGames only):** Room `LIVE`/`PAD` and HELLO `caps`; `src/arcade/TvLive.js` runs the game on the TV and replays each phone's touches as pointer events in that seat's zone (the pad fitted into the zone, nothing rotated), shows the rules for 4.5 s, skips the hold page, and holds each phone's READY until the ready board is up; `src/arcade/Pad.js` is the phone's pad (one per player on a shared phone); a live round ends in the usual RESULT, standings turned into places. Sumo Spheres is on the TV's wheel at 2–4 players. `qa/tvlive.js` plays it end to end. **2b (built, claw-core branch `claude/tv-screen-12`, not merged yet):** `MinigameLayout.setScreen` (every seat upright; a zone grid for 5–12), StageKit HUDs and StageDirector cards follow it, the manager seats up to 12 and uses the ready board at two, Sumo Spheres takes 12. TvLive turns it on for the game and off after, and gives seats 5–12 the room colours. `qa/tvlive-12.js`: twelve phones play Sumo on the TV. Until claw-core is merged and pinned, CLAWGames runs the same code capped at 4 (feature-checked). Originally: a **live-round message** in Room (phone input → TV, about 30/s, straight to the host). The touchpad page with a status strip and haptics. claw-core: the seat cap goes from 4 to 12 (`MinigameManager.chooseParticipants`), room colours for 5–12, and a "screen" surface that draws every seat upright. **Sumo Spheres** end to end first. | Sumo played headless, TV + 2 phones; latency measured on real hardware |
| **3 · Every game on the TV** 🟡 | Dec 23 (Caleb: every game's multiplayer like Sumo): the TV runs 31 action games (13 more draw their second player upside down, next) at the seats they have on one phone (`TvLive.seatsOn`), and the wheel deals them first. Board games, secrets, two thumbs and the phone-only games each need a change or another way: [`TV_GAMES.md`](TV_GAMES.md). | `qa/tvsweep.js`: every game comes up on the TV at 2 and 4 seats and every seat's touches reach it |
| **3b · The 12-player games** | The other 17 games, one at a time, each to 12 seats on the TV (spawns, arrays, colours, camera, bots), with HBD unchanged at 2–4. | A headless round of each at 2, 4 and 12 |
| **4 · Party on the TV** | Best of 3/5/7 with standings and the podium on the TV; bots fill empty seats in TV-run games. | |
| **later** | Custom phone pads for the most-played games; more games at 12. | |

### Risks
- **Latency.** Touch → WebRTC → TV → screen mirror (mirroring alone can add 100–300 ms). Measure it on real hardware in Phase 2 before building on it.
- **The tablet's GPU.** One device draws a 12-player 3D arena and mirrors it. Frame time on a mid-range tablet is part of Phase 2's exit test.
- **Twelve-way mesh.** Trystero connects every peer to every peer (78 links at 13 devices). Live input should go to the host only, never be broadcast.
- **claw-core is shared.** Every seat-cap and game change lands in claw-core first; HundredBlockDash has to keep playing at 2–4.
