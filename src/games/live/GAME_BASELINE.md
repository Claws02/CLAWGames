# Live-room games: baseline record

Capture the Pearl, Blind Crew, Floor Is Lava, Something Fishy. Profile: **embedded** (the arcade is the host app). Audience: everyone.

## Automated
`python3 claw-tools/game_audit.py src/games/live --profile embedded` (Dec 28, 2026): 0 FAIL.

| Rule | How it's met |
|---|---|
| Pause | The host's page going to the background pauses the whole room (`Host.js`), and every phone says so. A player's phone going away lets go of its controls; its seat is kept and it can come back. One player can't pause twelve others. |
| Input | Touch and keyboard (arrows or WASD, Space). Every button is over 48 px. Nothing rewards tapping fast: LEAP and DASH recharge on a clock. |
| Visual | Crews have a shape as well as a colour; players have their initial and name. No flashing: cracks and stars move slowly, and reduced motion stills them. |
| Security | Phones get only what their player may see. Names are drawn on the canvas or set with `textContent`. The host checks every input (type, range, whose turn). |

## Needs a real room (not done yet)
- [ ] iPhone 15, 60 fps in Capture the Pearl with 12 players
- [ ] Safe areas on a notched phone
- [ ] Sound after the first tap on iOS
- [ ] Blind Crew: can a crew of four hear its navigator over two other crews?
- [ ] Something Fishy: do the clue times feel right with 12?
