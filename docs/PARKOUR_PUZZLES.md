# Playroom Parkour: puzzle pieces and how to build puzzle courses

The Puzzle Wing (purple door on the Toy Box floor, open after c4) holds courses where the hard part is
**thinking**, not timing. They are the six chapters of one story, **The Stopped Clock**: the great clock
stopped at midnight and its six golden cogs rolled away into the works; each chapter's chest holds a cog.
All six are hard from the start: no teaching rooms, every chapter is three rooms, each built on
something you can't undo. This guide is the toolkit, the checker rules that prove a puzzle can't be
skipped, and the design lessons from building them.

| Chapter | Story | Rooms (the trick in each) |
|---|---|---|
| P1 The Gatehouse | levers and gates at the castle door | drawbridge (a trap lever), turnstile (a lever that starts ON), keep (jump over a lever on the way back) |
| P2 The Block Cellar | the building blocks | the lift (push the floor crate under the trapdoor BEFORE the lever), the ferry (a `once` lever holds the gate), lost and found (bridge first, then the crate) |
| P3 The Keymaker's Stair | boxes only a key opens | don't knock (a lock is the only step), the pit key (drop the crate in first), the cage (open it from its far side) |
| P4 The Fireworks Loft | blasts and glass | the fuse (crate off the loft onto a barrel), hard landing (smash the glass floor from the perch), two fuses (sealed levers flipped by a barrel chain) |
| P5 The Gear Works | belts carry everything | sorting belt (raise the bridge over the belt's spike pit, jump the lever coming back, the crate is the step), the ferry (hold a plate while the belt carries the crate), gear stack (bottom crate first, then a `once` lever) |
| P6 The Clock Face | everything at once | escapement (jump a lever; a barrel in a low tunnel undoes another), mainspring (a decoy lock that eats the only key), clock face (belt, then bump the lock holding the top crate) |

The story is told only by the hub signs, each course's `brief` and header, its signs and the clear
messages ("Cog n of 6 found!", and the clock starting again after the last). No cutscenes.

The camera **follows the player** in puzzle courses like any course, a little wider (13 tiles across) so a
lever and the door it works usually fit on screen together. Shut (`shut: true`) doors are drawn with
diagonal stripes, so you can tell before you flip anything which doors a lever raises and which it opens.

## The pieces (`core/Rules.js` DEVICES, logic in `core/World.js`)

Every piece has a **colour** (`red`, `blue`, `green`, `yellow`), and each colour has a shape so it reads
without colour vision: red ●, blue ■, green ▲, yellow ★.

| Piece | Fields | What it does |
|---|---|---|
| `lever` | `id, x, y, color`, `on`, `once` | Run through it to the right (▶, faster than `LEVER_V`) and it goes ON; to the left it goes OFF. `once`: flips only away from its start. A barrel blast flips it away from the barrel. |
| `plate` | `id, x, y, color` | A floor plate: ON while you or a crate stand on it. Needs floor under it. |
| `door` | `id, x, y, w, h, color`, `shut` | Solid unless its colour is ON. `shut: true` turns that round: solid only while the colour is ON. So a plain door over a pit is a **bridge that vanishes** when the colour goes on, and a `shut` door is a **bridge that appears**. A door closing around you lets you out (like gates). |
| `key` | `id, x, y, color` | Walk through it to carry it. Back to the flag drops keys picked up since that flag. |
| `lock` | `id, x, y, w, h, color`, `step` | A block that opens when you walk into its **side** carrying a key of its colour (uses the key). Standing on top never opens it, so a lock can be a step. `step: true` marks a lock that is meant to stay shut, used as a step (it doesn't count toward "keys ≥ locks"). |
| `crate` | `id, x, y` | A 1×1 toy block. Lean on it for `CRATE_WAIT` frames on the ground and it slides one tile (`CRATE_PUSH` frames); you follow it. It falls (`CRATE_FALL` frames a tile), rides belts (`CRATE_BELT`), presses plates, stacks, and is a step. A drop of ≥ `CRATE_SMASH` tiles smashes glass; a sliding crate sets off a barrel. Lost in spikes, water, fish or out of the map, it goes **POOF** and comes back to where it started (waits if something is standing there). |

A colour is ON when **any** lever of it is on or **any** plate of it is pressed.

Older pieces that make good puzzle tools: `barrel` (blast flips levers, smashes glass), `glass`
(a crate drop breaks it), belts `<` `>` (carry crates), spikes / pits (lose a crate → it comes home).

## ↺ and flags in a puzzle

- A flag saves the levers, keys and locks as they are when you touch it.
- ↺ (or a fall) puts levers, keys and locks back to the last flag and **sends every crate home**. So a
  puzzle can never be left unsolvable: ↺ always resets the room. That's why the traps layer is skipped
  for `puzzle: true` courses.
- Put a flag at the start of each room, after the last thing the previous room needed.

## The checker for puzzles

Mark the course `puzzle: true`. Then:

- **`needs`** lists every device a puzzle is built around. Each is taken away (a lever is *frozen* in
  its start state instead, since a lever that starts on is the same as one turned off) and the goal
  must go out of reach. This is the proof that the idea can't be skipped. Puzzle courses get a bigger
  needs search budget.
- **Every** lever, plate, key and crate must be in `needs` or marked `extra: true` (a decoy, a trap
  lever, a toy to play with), or it's a warning. So nothing in a puzzle is there by accident.
- **`route`** can name puzzle steps as waypoints, not only flags and coins: a lever id (`lv-red`, or
  `lv-red:on` / `lv-red:off`), a key, a lock (opened), a door (open), a plate (pressed by a crate; the
  search uses the crate's distance to it), or `crate-id@x,y` (that crate resting in that tile). Give the
  steps in order for anything longer than a room. Each segment is searched greedily: a step that is
  passed *on the way* to a bad state (a lever on for one frame, a lock the hero opens while climbing)
  counts, so add a `crate@x,y` step to force the order you mean (P6 room B), and test a section on its
  own by copying the course with `S` moved to the flag.
- **Flags**: from each flag the course must still be winnable with the saved state, and (puzzle
  courses) with every mix of levers flipped before the flag (all mixes up to 3 levers, singles
  beyond) and with each held key dropped. So a player who did things in a strange order before a flag
  isn't stuck.
- **Data checks**: ids required, colours valid, doors and locks cover empty tiles, a door has a lever
  or plate of its colour, there are at least as many keys of a colour as non-`step` locks.

```
node src/games/parkour/tools/check.mjs p7 --verbose
node src/games/parkour/tools/check.mjs --new --write-tapes
```

To see *how* a skip works, route the course without one device (scratch tool idea: compile with the
device removed, `route`, then `replay` and print the positions every 10 frames).

## Recipes (each one is in a shipped course)

| Idea | How | Where |
|---|---|---|
| Trap lever | a lever just before the bridge it takes away (plain door); `extra: true` | P1 A |
| Turnstile | a lever that starts ON in your way: run back through it ◀, then go on | P1 B, P6 A |
| Jump the lever | a lever you must NOT run back through: jump over it | P1 C, P5 A, P6 A |
| Stack two | push the floor crate under a trapdoor crate, THEN the lever (jump it on the way in) | P2 A, P5 C |
| `once` holds a gate | a lever that only goes on keeps a plate's gate open after the crate leaves it | P2 B |
| Crate across a pit | raise the bridge first (the lever is on the far side), then bring the crate | P2 C |
| A lock is the step | carrying the key, the only step up is a lock: jump onto it, don't walk into it | P3 A |
| Crate in the pit | key at the bottom of a pit too deep to climb: drop the crate in first | P3 B |
| Open from the far side | a lock pens a crate on a shelf: hop past and bump it from the other side | P3 C |
| Crate onto a barrel | push it off the loft onto glass over a barrel: the blast flips a sealed lever | P4 A |
| Hard landing | glass floor over the only way on: jump off the perch (a crate's the step up) | P4 B |
| Barrel chain | two sealed levers between two barrels; a `once` lever keeps the second blast from undoing it | P4 C |
| Belt over a pit | the belt carries the crate (your step up the wall) over a spike pit: raise the `shut` bridge first, from the far side | P5 A |
| Hold the plate | stand on a plate (its gate is on the belt's path) while the belt carries the crate through | P5 B |
| The barrel undoes it | a lever beside a barrel in a low tunnel (you can't jump it): set the barrel off first, then the lever, and run through before it's back | P6 A |
| Decoy lock | a lock (`step: true, extra: true`) that would spend the only key: climb over it on a crate | P6 B |
| Bump to drop | a lock holding a crate up high: bump it (with the key) only once the bottom crate is there | P6 C |

## Design lessons (what the checker caught)

- **Pits must be out of jump reach.** A pit the hero can just jump makes the crate or lever pointless:
  6 wide is borderline on the level, 7 is safe, and from a loft much more (P4: 11). When in doubt, add
  the device to `needs` and let the checker try.
- **A barrel you can reach is a launch pad.** Drop onto it and the blast throws you up and on, over a
  pit or a wall. Roof the pit or make it too wide for a blast, and route the course without the lever.
- **Watch for climbs that skip a step.** Standing on a crate plus coyote time reaches higher than you
  think; a low ceiling over the upper ledge forces the second crate.
- **Shafts need walls.** A crate you drop down a shaft: wall off the shaft so nobody falls round it.
- **Plain vs `shut`** is the usual mistake: plain = there while OFF (a bridge you can lose), `shut` =
  there while ON (a bridge you make). Draw it before you build it.
- A lever that starts ON with nothing else of its colour: freezing it in `needs` is the same as
  leaving it, so the checker uses freeze, not remove.
- **One colour per job across the whole course.** A colour left on in one room stays on: P5's first draft
  used yellow for room A's lever and room B's exit, so doing room A opened room B. A plate held by a crate
  stays on for good too.
- **The `needs` check and big courses.** A search that runs out of states proves nothing. For a puzzle
  course whose whole-course search is capped, the checker goes room by room (each leg from a flag as the
  route left it, to the next flag): one leg failing outright proves the need, every leg passing is a
  warning (skippable), and a capped leg is printed as `note  needs undecided`. Prove an undecided need by
  hand: crop the room out of the map (walls at its edges, `S` at its entrance, levers and held keys as you
  arrive), search it with and without the part on a big budget, and write down why in the course header.
- **Only parts that HELP go in `needs`.** A door that blocks the way, or a barrel in the way, is an
  obstacle: taking it away makes the course easier, so it always "fails" the check. List what opens it
  (the plate, the lever) and mark the obstacle `extra` with a comment (P6's barrel).
- **Lever-only puzzles never force backtracking.** A brute-force search over corridors, chamber chains and
  towers of levers and doors found none where you had to go back: real difficulty comes from what you
  can't undo (a `once` lever, a crate pushed off a ledge, a key spent, a lever you have to jump over, a
  one-way drop).
- **Don't trap the hero.** A crate that drops flush against a wall can't be pushed again (P2 C moved its
  crate down to the floor with room behind it); a plate in a dip needs a way back up (P5 B's shelf).
- **A lock's side band reaches up its whole face** (from 0.1 below its top). A hero standing on a crate
  beside a 2-high lock bumps it: make a decoy lock 1 high with plain wall above (P6 B).
- **Removing a lid only pre-solves it.** A glass lid or a lock holding a crate over a pit fails the
  `needs` check (take it away and the crate's simply already in): mark it `extra` with a comment and
  list the crate, which is the real need (P3 `lk-trap`, P4's glass).
- **A blast flips every lever in range.** Two barrels in chain range (3.1) both go off; the second blast
  can undo what the first did. Make the lever that has to end ON `once` (P4 C).
- **Loft jumps go far.** From 6 up, a 7-wide pit is easy: P4's bridge pit is 11 wide.
- Puzzle courses are big (78–100 wide): the camera follows you, 13 tiles across.
- Give each puzzle course 3 coins like every course: one on the way, one in a corner that needs the
  room solved, one that needs the trick done well.
- Par: same rule (≥ route and ★★★ route, ≤ 2.5× route). Puzzle routes are short because the
  checker knows the answer; ~1.5–2× the route leaves time to think.
