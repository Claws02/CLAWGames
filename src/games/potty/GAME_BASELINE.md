# GAME_BASELINE: Porta Potty Racer

Profile: embedded (runs inside the CLAWGames arcade shell; shell, CSP, credits and lockfile are audited at the repo root)
Engine/kit: plain ES modules, canvas 2D, inside CLAWGames (`Sim.js` pure physics, `Draw.js` art, `HubGame.js` screens and input)
Audience: general, and a cartoon racer can attract under-13s: no accounts, analytics or free-text names without a COPPA review first
Last audit: 2026-12-13, `python3 claw-tools/game_audit.py src/games/potty --profile embedded`: 0 FAIL / 0 WARN once this file is committed (before it: 1 WARN, L2)

## Budgets
- Target: 60 fps on iPhone 15 (not yet measured on device)
- Fixed 1/60 s physics step with 8 substeps; one canvas, DPR capped at 2

## Theme
- Own dark navy garage theme with Bebas Neue headings and Nunito body. No product tokens yet; move to claw-color-system tokens in the next visual pass.
- Never colour-only: brake and gas zones are labelled BRAKE and GAS, stars carry text ("Done" / "+pay"), locked stages show a lock and "locked" in the label.

## Manual checks
| ID | Result | Evidence / notes |
|---|---|---|
| C1 backgrounding | PASS (jsdom, 2026-12-13) | Hidden tab, `pagehide` and window blur pause the race and freeze the sim; held fingers are released. DOM harness checks the hidden-tab case |
| C2 pause menu order | PASS (code review) | Resume, Restart this stage, Sound on/off, Back to the garage. Restart and garage bank the run first |
| C6 win/fail/restart | PASS (jsdom) | Flag, tip-over and out-of-fuel all end on a result card with Garage and Again / Next stage |
| C9 state x input | PASS (code review) | Input only reaches the sim while racing and not paused; the tutorial swallows input until the first press |
| V3 flashing | PASS (code review) | One 0.2 s local flash on a fuel can; low-fuel pill blinks about 1.4 times a second; shake and the GO banner are skipped with reduced motion |
| I2 target sizes | PASS (code review) | Gas and brake are each half the screen (hint zones about 117-190 px); pause button 48 px; rocket 80 px; garage buttons at least 44 px |
| A1 audio on iPhone | not checked | Uses the arcade AudioManager sfx; needs an iPhone run |
| P5 60 fps on device | not checked | Needs an iPhone 15 run |

## Accepted exceptions
- accept: A2 - no music track; the game plays short sfx through the shared AudioManager, so the arcade's sound toggle (also in the pause menu) is the only volume control needed (2026-12-13)

## Open warnings
- none

## Accessibility features
- Whole-screen controls: right half is gas, left half is brake, both can be held at once; a first-race hint shows which is which
- Keyboard play: arrows or WASD to drive, Space or Shift for the rocket, P or Esc to pause
- Four vehicles with their strengths and weaknesses in words on each card, not only in pictures
- Pauses by itself when the app is switched away
- Reduced motion turns off screen shake and the GO banner
- All money and stats as text; no colour-only cues
