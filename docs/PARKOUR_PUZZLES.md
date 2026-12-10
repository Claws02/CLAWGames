# Playroom Parkour: puzzle pieces and how to build puzzle courses

The Puzzle Wing (purple door on the Toy Box floor, open after c4) holds courses where the hard part is
**thinking**, not timing: P1–P4 teach one idea each, P5–P6 are mixed puzzle courses. This guide is the
toolkit, the checker rules that prove a puzzle can't be skipped, and the design lessons from building
the first six.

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
  search uses the crate's distance to it). Give the steps in order for anything longer than a room.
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
| Lever opens a door | lever before a plain door of its colour | P1 red |
| Lever on a high spot | lever on a block you climb to; the door below | P1 blue |
| Run it the other way | a lever that starts ON with a `shut` door: you must run through it ◀ | P1 green |
| Crate as a step | crate below a ledge 2+ up; push it under | P2 |
| Push from the far side | plate between you and the crate: go round, push it back onto the plate | P2 |
| Stack two | a ceiling over the upper ledge stops a jump+coyote skip; push one crate off onto the other | P2 |
| Key and lock | key on the way, lock across the corridor | P3 |
| Lock as a step | a `step` lock under a high door: stand on it, don't open it | P3 |
| Barrel flips a lever | lever in a glass cabinet, barrel beside it | P4 |
| Crate smashes glass | push a crate off a ledge ≥ 3 above glass | P4 |
| Crate sets off a barrel | crate drops onto a barrel; the blast flips a lever that raises a `shut` bridge | P4 |
| Trap lever | a lever that turns a plain bridge off (it vanishes) placed just before it; `extra: true` | P5 |
| Belt delivery | crate on a shelf, belt carries it to a plate under a door | P5 |
| Crate in a pit | key at the bottom of a deep pit: push a crate in first as the step back out | P5 |
| One crate, two jobs | push it off a block into a pit too deep to jump: it lands on the plate (holds a door open) and is your step back out | P6 |
| Swap bridges | red off is bridge 1, red on is bridge 2: cross 1 first, then a crate sets off the barrel that flips the lever | P6 |

## Design lessons (what the checker caught)

- **Pits must be out of jump reach.** A pit the hero can just jump makes the crate or lever pointless:
  6 wide was jumpable with a run-up in P4, 7 needed in P6. When in doubt, add the device to `needs`
  and let the checker try.
- **A barrel you can reach is a launch pad.** Drop onto it and the blast throws you up and on: over
  P4's pit and P6's pit 2 it carried the hero across without the lever. Put a roof over the pit (rows
  5–7, so you can't climb onto it either) and make the pit too wide for a blast (P4 7 with the barrel
  4 below the ledge; P6 12). Test it: route the course without the lever.
- **Puzzle pits are tile-exact.** A crate that lands against a wall can't be pushed away from it (you
  can't get behind it): put the plate right under where the crate drops (P6 room B).
- **Watch for climbs that skip a step.** Standing on a crate plus coyote time reaches higher than you
  think (P2's stack); a low ceiling over the upper ledge forces the second crate.
- **Shafts need walls.** A crate you drop down a shaft: wall off the shaft so nobody falls round it.
- **Plain vs `shut`** is the usual mistake: plain = there while OFF (a bridge you can lose), `shut` =
  there while ON (a bridge you make). Draw it before you build it.
- A lever that starts ON with nothing else of its colour: freezing it in `needs` is the same as
  leaving it, so the checker uses freeze, not remove.
- Teaching rooms are small (24×14, the camera shows the whole room). Puzzle courses are wider, but
  each room fits on screen: puzzle courses draw up to 24 tiles across.
- Give each puzzle course 3 coins like every course: one on the way, one in a corner that needs the
  room solved, one that needs the trick done well.
- Par: same rule (≥ route and ★★★ route, ≤ 2.5× route). Puzzle routes are short because the
  checker knows the answer; ~1.5–2× the route leaves time to think.
