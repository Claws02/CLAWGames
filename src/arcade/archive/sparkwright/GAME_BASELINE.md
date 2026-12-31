# GAME_BASELINE: Sparkwright

Profile: embedded (runs inside the CLAWGames arcade shell; shell, CSP, credits and lockfile are audited at the repo root)
Engine/kit: plain ES modules, canvas 2D, inside CLAWGames
Audience: general, but a learning game can attract under-13s: no accounts, analytics or free-text names without a COPPA review first
Last audit: 2026-12-06, `python3 claw-tools/game_audit.py src/arcade/archive/sparkwright --profile embedded`: 0 FAIL / 2 WARN / 1 ACCEPTED

## Budgets
- Target: 60 fps on iPhone 15 (not yet measured on device)
- Level proof: `tools/check.mjs` 0 errors / 0 warnings (7 levels, 16.6 s on 2026-12-06)

## Theme
- Tokens: none yet (135 colour literals). Create product tokens with claw-color-system before the next visual pass.

## Manual checks
| ID | Result | Evidence / notes |
|---|---|---|
| C1 backgrounding | PASS (fixed 2026-12-06) | Held controls were stuck after an app switch (lost pointerup); now released on `visibilitychange`. `node qa/archive/sparkwright-background.js` passes, and fails without the fix |
| C2 pause menu order | not checked | The Field Manual pauses a shift; confirm there is a pause from any moment |
| C6 win/fail/restart | PASS | `qa/archive/sparkwright.js`: wrong build fails visibly, restart works, progress survives reload |
| C9 state x input | PASS (by design) | `core/World.js` is pure + deterministic; layer 5 of the checker replays tapes |
| V3 flashing | PASS (code review) | One local flash per fuse/burn event, no full-screen flash |
| I2 target sizes | PASS (code review) | Thumb buttons 72-84 px, small buttons 52x46 px |
| A1 audio on iPhone | n/a | Audio comes from arcade sfx events |
| P5 60 fps on device | not checked | Needs an iPhone 15 run |

## Accepted exceptions
- accept: X3 - innerHTML only holds authored level text and P1/P2 labels; runtime strings pass through esc(); Sparkwright has no player-entered text (reviewed 2026-12-06)

## Open warnings
- V1: particles and squash ignore prefers-reduced-motion (low risk: no screen shake or full-screen effects)
- L2: this file (resolved once committed)

## Accessibility features
- Two-thumb controls with large targets; keyboard play; maths shown as text after each test
