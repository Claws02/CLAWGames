# GAME_BASELINE: Funnel Vision

Profile: full
Engine: three.js 0.188 (trimmed copy in `vendor/`), own fixed-step rules, HTML screens. Not built on claw-kit: CrazyGames' first download counts, and the kit brings physics and app plumbing this game doesn't use
Audience: general, all ages. No accounts, names, tracking or outside requests
Last audit: 2026-12-28, `python3 claw-tools/game_audit.py crazygames/funnel-vision --profile full`: 0 FAIL

## Budgets
- 60 fps on iPhone 15 (not measured on a device). Lowers its own resolution when frames run slow; "Simple graphics" in settings
- Download about 200 KB zipped (CrazyGames' limit for phones is 20 MB)

## Theme
- Own palette in `style.css` `:root`. Contrast worked out for the 17 text and background pairs in use: 16 are 5.7 or better; the "Tap again to erase" warning is 4.2 at bold 16 px and up, on a button that also says it in words
- Never colour-only: film zones carry x1/x2/x4/x8, the truck and storm bars are labelled, debris marks are shapes on the ground as well as red

## Manual checks
| ID | Result | Evidence |
|---|---|---|
| C1 backgrounding | PASS (code) | Hidden tab and `pagehide` pause the chase and save; coming back waits on the pause card |
| C2 pause menu | PASS (jsdom, Chromium) | Resume, Restart, Settings, Quit to garage |
| C9 state x input | PASS (code) | The stick and probe only reach the rules while a chase is running |
| V3 flashing | PASS (code) | Lightning at most once in 3 seconds, centred on the strike; a quarter as bright with "Less motion" |
| I2 target sizes | PASS (Chromium, touch) | Every button at least 43 px on phone and tablet frames |
| A1 audio on iPhone | not checked | Needs a real iPhone |
| P5 60 fps on device | not checked | Needs a real phone; CI draws in software |

## Accepted exceptions
- accept: V2 - `palettes.js` and `models.js` are the art itself: six regions' light and the vehicles' paint, not interface colours. Interface colours are tokens
- accept: X4 - the portal serves the page inside its own frame and injects its own scripts; a policy written here could block them. The game makes no outside request (checked in CI at every size) and never writes HTML from text
- accept: X6 - the one match is the SVG namespace name, which is never fetched

## Accessibility features
- One stick, or arrows/WASD, or a gamepad; no fast tapping anywhere
- "Less motion" setting, and the system's reduced motion setting, turn off shake and most camera swing
- Separate music and sound volume; every warning sound also has words or a mark on screen
- Pauses by itself when you switch away
