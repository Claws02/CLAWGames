# Release readiness: what stands between CLAWGames and the App Store

Audit of 2026-12-15 (`main` 65d902f). The bar: `claw-game-baseline` MUSTs, plus what an
App Store submission needs. Updated as gaps close; each fix is its own PR.

## How it was checked

- `python3 claw-tools/game_audit.py .` on the arcade: **0 FAIL**, 6 WARN (no GAME_BASELINE.md,
  no WebGL context-loss handler, no global error handler, innerHTML lint, no CSP, no lockfile).
- 18 node logic suites in `qa/*.mjs` (aim games, coral, critter, daily, drinks, Little Big City
  career, ice floe, kite, all four lair worlds, lighthouse, party points, Tiny Planet, Porta Potty
  economy, Rebound): **all pass**.
- Code read for settings, pause, privacy, credits, store files. Remote names in rooms are escaped
  before they reach the page (checked `Together.js`, `TvHost.js`).
- **Not checked:** the 44 Playwright probes and `npm run smoke` (no browser in the cloud
  session), anything in 3D, and anything on a real phone. "Is it fun" needs Caleb.

## Ranked gaps (top blocks release first)

| # | Gap | Why it blocks | Fix | State |
|---|---|---|---|---|
| 1 | **No Settings screen.** No way to turn sound off, set music vs effects volume, turn vibration off or calm the motion. | Baseline MUST (audio, haptics toggle, reduce motion). First thing a player and an App Store reviewer look for. | Settings screen (⚙️ on home) | PR `claude/arcade-settings` |
| 2 | **No crash safety net.** No global error handler, no WebGL context-loss handler. | A thrown error leaves a frozen screen with no way out; iOS drops the 3D context when backgrounded, leaving Tiny Planet / 3D minigames black. Baseline MUST. | A RESTART banner for app errors; a restart offer when the 3D context doesn't come back | PR `claude/arcade-crash-net` |
| 3 | **No privacy policy or credits.** The room screen has a one-line privacy note; no full policy page, no CREDITS file (three.js, cannon, planck, trystero, QR code, two OFL fonts, generated clips and portraits). | App Store Connect requires a privacy policy URL; baseline legal MUST. | `privacy.html` + `credits.html` (+ `CREDITS.md`), linked from Settings | PR `claude/arcade-privacy-credits` |
| 4 | **Drinking mode and the age rating.** Drinking mode (🦀 ×5, the 🍺 room switch, the after-round DRINK card) counts as alcohol content in Apple's age-rating questions, and App Review guideline 1.4.3 rejects apps that "encourage consumption of ... excessive amounts of alcohol". | Pushes the store rating up (Apple's ratings go 4+/9+/13+/16+/18+), and drinking-game apps report rejections under 1.4.3. | **Decided (Caleb, Dec 15):** keep it in for now; take it out of the App Store build at publish time. A 21+ edition stays on the website only (Caleb, Dec 15). | decided |
| 5 | **Online play never tried on real phones** (`ONLINE_AUDIT.md`), and no TURN relay for strict networks. | Rooms are a headline feature; a failed join is a 1-star review. | One game night with the test sheet; TURN credentials (`TURN.md`) | waiting on Caleb |
| 6 | **Pause when the app is hidden.** Locking the phone stops the drawing but not the clock or timers: Lighthouse and Rock Pool Paths counted locked minutes in your solve time, Yatzy and Animal Stack bots and end cards ran on, Chomp Champs restarted the moment the phone unlocked, and Parkour and Prize Shelf kept a held button pressed. | Baseline MUST. Unfair times, missed result cards and a hero that runs off on return. | `src/arcade/Pause.js`: a clock and timers that stand still while hidden, a PAUSED card for real-time games, a hook to let go of held controls. Rebound and Orbit Putt / Reef Drop need nothing (they stop with the drawing and have no clock). Stop the Clock, Higher or Lower and Trivia keep the real clock on purpose: they're online rounds, and pausing would let a player look an answer up. | PR `claude/arcade-pause-on-hide` |
| 7 | **App icon and native project.** Icons stop at 512 px; the store needs 1024 × 1024. No `ios/` project yet (`npx cap add ios` needs a Mac with Xcode). | Can't submit without them. | 1024 icon done Dec 20 (`assets/icons/icon-1024.png`, drawn from `icon.svg`); Caleb runs the Xcode steps | icon done; Xcode later + Caleb |
| 8 | **No arcade GAME_BASELINE.md**, no lockfile, no Content-Security-Policy. | Baseline record and supply-chain hygiene. | `GAME_BASELINE.md` added (manual rows, one accepted X3 with its reason, accessibility list); the app icon's crab credited. Lockfile `package-lock.json` added Dec 19 (Caleb's OK); CSP after testing rooms with it | record and lockfile done; CSP later |
| 9 | **Two probes were already failing** (`qa/hosttools.js`, `qa/tvlive-12.js`, noted in PR #92). | A red test hides new breaks. | Run on a machine with Playwright and fix | later |
| 10 | **"10 solid games" isn't measured.** The arcade has 43 minigames plus its own solo, board and party games; nobody has picked the 10 that carry the store listing. | The listing, screenshots and first-run should show the best ones. | Caleb picks the 10 (a 5-minute list) | waiting on Caleb |

Out of scope here: HundredBlockDash and claw-core minigame code (shared with HBD, which has its
own release task). The bot turn-skipping and the falling-into-the-map bugs belong to HBD.

### A 21+ edition with drinking mode (decided: website only, not built yet)

Apple has no 21+ rating (18+ is the top), so "21+" would be a line in the description, not a store gate.

**Decided (Caleb, Dec 15): option 1, website only.** To build near publish: a build switch that leaves drinking mode out of the App Store version, and a "21 or older" screen on the website before drinking mode turns on.

1. **Web edition (chosen):** the App Store app ships without drinking mode; the GitHub Pages site keeps it behind a "21 or older" screen. Cheapest, and no App Review risk.
2. **A second App Store app, rated 18+:** a separate app ID and listing to keep up, and it can still be rejected under 1.4.3.
3. **One app with drinking mode unlocked inside:** the whole app would need the alcohol rating and still faces 1.4.3, so it undoes the point of taking it out.

## Publishing steps only Caleb can do

1. Apple Developer Program membership (paid, in his name or CLAW Engineering's).
2. On a Mac: `npm run ios` (Capacitor adds `ios/`, opens Xcode), signing with his team, an archive upload.
3. App Store Connect: the app record, age-rating questions, the App Privacy answers, the privacy
   policy URL (`https://claws02.github.io/CLAWGames/privacy.html` once gap 3 merges; its contact is clawengineering@gmail.com), screenshots, description, price, and the submission itself.
4. Pick the 10 games that lead the listing (gap 10). At publish: build the App Store version without drinking mode; the website keeps it behind a 21+ screen (gap 4).
5. GitHub: switch the default branch from `claude/main` to `main`.
