# GAME_BASELINE: CLAWGames arcade

Profile: full (the arcade shell). The 43 claw-core minigames are recorded in HundredBlockDash's baseline, since that code is shared.
Engine/kit: claw-core (three r128, cannon, planck), no build step; Capacitor 8 wrapper (`com.clawengineering.clawgames`)
Audience: general. Party mode is all-ages; drinking mode is adults-only and comes out of the App Store build (release gap 4). No accounts, ads, analytics or tracking (`privacy.html`). Read `security-privacy.md` (claw-game-baseline) before adding any data collection.
Last audit: 2026-12-15, `game_audit.py`: 0 FAIL / 2 WARN / 1 ACCEPTED (stacked on the release PRs #114–#118)

## Budgets
- Target: 60 fps on iPhone 15 in Tiny Planet and the 3D minigames (heaviest scenes)
- Pixel ratio cap: 2 (claw-core renderer)
- Initial payload: not measured yet; first interactive: not measured yet
- Max live entities/particles: per game, pooled in claw-core

## Theme
- Tokens: none yet. `css/app.css` custom properties (`--line`, `--radius`, `--pop`, ...) act as the shell's tokens; the audit counts ~6000 colour literals, mostly inside games.
- `claw_color.py check`: not run (no tokens file yet)
- CVD screenshot review: not done (Playwright browsers can't run in the cloud session)

## Manual checks (record evidence: date + device or screenshot path)
| ID | Result | Evidence / notes |
|---|---|---|
| S4 safe areas | code only | `env(safe-area-inset-*)` in `css/app.css`; needs an iPhone look |
| S8 orientation | not checked | |
| S9 <= 2 taps to play | PASS (code) | Home → SOLO GAMES → a game card starts it |
| C2 pause menu order | partial | Real-time games show ⏸ PAUSED · CARRY ON (`Pause.js`, PR #117); no Restart/Settings/Quit on that card yet |
| C5 settings persist | PASS | `qa/settings.mjs` (19 checks, `claw.settings`), PR #114 |
| C6 win/fail/restart | not checked | |
| C9 state x input table | not done | |
| I1 touch + keyboard | not checked | |
| I2 target sizes | not checked | |
| V3 flashing <= 3/s | not checked | needs an iPhone pass on effects |
| V5 not color-only | partial | seat colours also carry a name or a 🤖 |
| V6 text size | not checked | |
| A1 audio on iPhone (silent switch on/off, after a phone call) | not checked | |
| A3 visual cues for critical sounds | not checked | |
| P5 60 fps on device | not checked | |
| P7 heap flat after 10 min | not checked | |
| X8 leaderboard validation (if online) | n/a | no shared leaderboard; rooms are phone-to-phone |
| L1 credits complete | PASS | `CREDITS.md` + `credits.html` (code libraries, fonts, the icon's crab), PR #116 and this PR |

## Accepted exceptions
- accept: X3 - every flagged `innerHTML` in `src/main.js` builds markup from built-in tables (seat colours, the character list, trophies); player names go in with `textContent`, and `Profiles.cleanName` drops markup characters; checked 2026-12-15. The two claw-core lines belong to HundredBlockDash's record.

Still open (not accepted): X4 Content-Security-Policy (add after testing rooms with it; release gap 8). X7 lockfile done: `package-lock.json` added 2026-12-19 (Caleb's OK), 95 packages, every one from registry.npmjs.org with an integrity hash.

## Accessibility features (for the game page / App Store labels)
- Sound on/off, separate music and effects volume (Settings)
- Vibration on/off (Settings)
- Calm motion (Settings), and the phone's Reduce Motion setting is followed
- Pauses when the phone locks or the app is hidden; real-time games wait on a PAUSED card
