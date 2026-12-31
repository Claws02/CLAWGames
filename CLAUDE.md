# CLAWGames: notes for Claude

Start with `docs/STATUS.md` (where things stand, what's next); `docs/OVERVIEW.md` has every game and what shipped. Online work (Play Together, TV mode, `src/net/Room.js`) follows `docs/ONLINE_AUDIT.md`.
New Old Ink's Lair chambers: rules and ideas in `docs/PUZZLE_RULES.md`, step by step in `docs/LAIR_GUIDE.md`, layout lessons from Portal in `docs/PORTAL_LESSONS.md`. Proofs: `qa/lair.mjs`, `qa/lair-world1.mjs` (worlds 1–2), `qa/lair-world3.mjs`, `qa/lair-world4.mjs`.
New Reef Drop levels are recipes, not code: follow `docs/REEF_LEVELS.md` (`npm run reef:levels`, then `npm run reef:check`).
New Playroom Parkour rope courses (the Jungle) are recipes too: follow `docs/ROPE_RECIPES.md` (`npm run rope:build -- <id>`, then the course checker).
Sparkwright (engineer platformer + level checker) is archived in `src/arcade/archive/sparkwright/` (Dec 31): nothing in the app imports it. How to bring it back: `src/arcade/archive/README.md`. It has its own `CLAUDE.md`: read that before touching it.
Playroom Parkour (`src/games/parkour/`, physics platformer + course checker) has its own `CLAUDE.md`: read that before touching it.

## Shipping: every change must be playable from GitHub Pages

The app is published by GitHub Pages ("deploy from branch", `main`, root) at
**https://claws02.github.io/CLAWGames/**. Caleb merges PRs from his phone and
plays the result there, so a pushed change is only done when merging ONE PR
makes it live:

1. **Branch from the latest `origin/main`**, and merge `origin/main` back in
   before opening or updating the PR. A stale branch conflicts on the
   submodule pointer.
2. **If claw-core changed:** push the claw-core branch and open its PR first.
   Once it is merged, pin `src/claw-core` to **claw-core `main`**, never to a
   feature-branch commit. Pages builds the submodule from the pinned commit,
   and a squashed or deleted branch would strand it. If the core PR isn't
   merged yet, say so at the top of the CLAWGames PR: "merge claw-core #N
   first".
3. **Open the PR to `main`** (one PR per deliverable) with a "Play it"
   line: the Pages URL and how to reach the new thing in the app.
4. **Static files only.** Pages serves the repo as-is: no build step, so
   anything the browser loads must be committed (vendor/, assets/, css/).
   Paths must be relative (the site lives under `/CLAWGames/`).
5. **Before pushing:** `npm run smoke` and the game's own probe in `qa/`
   (with `npm run serve` on :8140).
6. **Phones cache Pages for 10 minutes.** `sw.js` (network-first, github.io
   only) stops a phone mixing old and new modules after a merge. Keep it, and
   never make a new cross-file named import a single point of failure (see
   the namespace import in `src/games/index.js`). After a merge, check the
   "pages build and deployment" run succeeded before saying it's live.

## Claude tooling (hooks, agents, checks)

- **Hooks** (`.claude/settings.json`, scripts in `.claude/hooks/`): SessionStart inits the claw-core submodule; every Edit/Write of a `.js`/`.mjs` gets `node --check`; Stop runs the checks for what changed since `origin/main` (Sparkwright level checker + baseline audit, arcade audit, colour check) and blocks finishing on a FAIL.
- **Agents** (`.claude/agents/`): `scout` (haiku, wide reading, read-only), `runner` (sonnet, runs this file's verify commands + audits, reports SHIP / FIX FIRST), `verifier` (opus, independent review of finished work).
- **claw-tools/** is the canonical copy of `game_audit.py` and `claw_color.py` (the claw-game-baseline and claw-color-system skills bundle copies; bump `__version__` in both when changing). Audit a game: `python3 claw-tools/game_audit.py <dir> [--profile full|minigame|embedded]`. Accepted exceptions live in that game's `GAME_BASELINE.md`.

## Session protocol (CLAW repo standard v1)

- **Start:** read `docs/STATUS.md` before anything else. It's the hand-off: state, what's in flight, next up.
- **Finish:** in the same branch/PR as the work, add a dated entry at the top of `docs/LOG.md`
  (did / verified / left) and refresh `docs/STATUS.md` (In flight, Next up, Waiting on Caleb).
  `.claude/hooks/docs-check.sh` stops the session once if code changed and these didn't.
- Long-range plans stay in their own docs (`docs/ROADMAP.md` etc.); STATUS links to them, it doesn't copy them.
- Dated one-off reports (audits, reviews) go in `docs/archive/` once they're acted on.
