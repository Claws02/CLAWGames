# Rope courses from recipes (Playroom Parkour: the Jungle)

New rope courses are **recipes, not maps**. You write a list of sections; the generator tunes each one to a difficulty with
simulated kids, proves it with the checker's solver, caches the result, and writes the course. Don't hand-place rope
course tiles any more, and don't edit the generated files.

| File | What it is |
|---|---|
| `src/games/parkour/tools/rope/recipes.mjs` | **Edit this.** One recipe per Jungle course. |
| `src/games/parkour/tools/rope/sections.mjs` | The section kinds (geometry in one shared frame, knob, coin spot, what the checker must prove is needed). Add a kind here. |
| `src/games/parkour/tools/rope/stitch.mjs` | Lays sections end to end; `mini()` builds one section alone (for proofs and kid tests). |
| `src/games/parkour/tools/rope/build.mjs` | The generator: tune → prove → cache → write. |
| `src/games/parkour/tools/rope/proofs.json` | The cache (committed): kid rates and proofs per section, keyed to a hash of the engine. |
| `src/games/parkour/tools/kid.mjs` | The kid test (skilled + careless pretend kids), for any course: `node tools/kid.mjs j3`. |
| `src/games/parkour/levels/jungle-courses.js`, `jungle-room.js` | GENERATED: the courses and the Jungle hub (a door per recipe). |

## Add a Jungle course

1. Append a recipe to `RECIPES` (exactly three sections with `coin: true`; `after` is the course before it):
   ```js
   { id: 'j7', order: 127, after: 'j6', name: 'Croc Creek', icon: '🐊', theme: 'jungle',
     brief: 'One line for the door.',
     sections: [
       { kind: 'pump', tier: 4, coin: true },
       { kind: 'hammer', tier: 4 },
       { kind: 'chain', tier: 5, params: { n: 6, frayed: [1, 4] }, coin: true },
       { kind: 'door', tier: 4, flag: false },          // no flag before it: a longer leg
       { kind: 'chase', tier: 4, coin: true },
     ] },
   ```
2. From `src/games/parkour`: `node tools/rope/build.mjs j7 --dry`. First comes the **quick tier scan** (seconds, kid tests
   only): every section's tier and every recipe's coin count, all at once. A miss there names the tiers that kind *can* do
   (`this kind can do tier 2/3`); fix them all, then the slow proofs run. One block per recipe: each section's chosen knob, its kid
   rates, its proof time, then the whole run (skilled and careless). A `FAIL` line says what went wrong: no knob value
   puts that kind in that tier (it prints every value's score: pick another tier or kind), the solver can't finish it,
   its coin can't be reached, or a part can be skipped. Nothing is written until every recipe passes.
3. `node tools/rope/build.mjs j7` writes `levels/jungle-courses.js` and the hub (a new door appears by itself).
4. Ship it like any course: `node tools/check.mjs j7 --write-tapes` (0 errors, 0 warnings), `node tools/kid.mjs j7`,
   `node qa/parkour.js` (it plays every Jungle course on its ★★★ route).

`node tools/rope/build.mjs --scan <kind>` prints one kind's kid rates and tier at every knob value (seconds, no proofs).

## The frame

Every section shares one frame, so any section follows any other: pegs hang at row 3, pads stand with their top at
row 12, spikes on row 24, the map is 26 rows. A section starts with its own pad, 11 wide (the flag stands on it at +2),
and ends where the next pad starts; the course ends on an 11-wide pad with the toy chest. The mini course for a section is
its pad, the challenge, the landing pad (reaching it ends the leg, as reaching the next flag does in a course), then a pit
(overshooting the pad is a fall there too) and the chest. So a section proven alone is the same stretch in a course.

## Tiers: what "hard" means

Each section is kid-tested alone: 120 skilled and 120 careless pretend kids (`tools/kid.mjs`), started at random moments
of every loop. A **typical kid** scores 0.6 × skilled + 0.4 × careless. A tier is a band of that score:

| Tier | Typical-kid score | Feels like |
|---|---|---|
| 1 | 0.72 – 1 | a teaching swing |
| 2 | 0.60 – 0.78 | b2–b3 |
| 3 | 0.50 – 0.66 | b4's hard stretches |
| 4 | 0.40 – 0.56 | a real test |
| 5 | 0.28 – 0.46 | brutal |

The generator tries every knob value of the kind, keeps those in the band (nearest its middle first), and takes the first
that the solver also proves. A leg (flag to flag) multiplies its sections; the whole run multiplies every leg.

## What is proven, and what isn't

Proven by the generator, per section: the solver reaches the landing pad (and the coin); taking away each part listed in
the kind's `core` puts the landing pad out of reach, searched to the end (`undecided` if the search runs out: shown, not
failed). Proven by `check.mjs`, per course: reach, coins, ghost replay, par, flags, traps (the usual layers).

Not proven: that it's fun. The kid test is a model: it pumps in rhythm, waits for hazards, hurries in the chase. It is
good at ranking sections and catching unfair ones (a section skilled kids can't do), not at predicting a real child's
exact rate. Play the new course on a phone before calling it done.

## Section kinds

| Kind | The challenge | Knob (easy → hard) | Params |
|---|---|---|---|
| `hop` | one vine to a close ledge | reach | snap |
| `pump` | a gap only a pumped swing crosses | reach | snap |
| `chain` | rope to rope over the spikes | gap | n, frayed (indices), snap |
| `beams` | spiky beams between the vines: fly low | beam width | n, low |
| `door` | a door that opens and shuts on the next ledge | frames open (of 240) | period |
| `rail` | catch a vine on a rail, ride it over the pit | period | run |
| `swap` | two rail vines: swap as they pass | period | |
| `hammer` | a hammer swings between two vines | swing size | period |
| `ball` | a wrecking ball swings through the gap | period | amp |
| `saw` | a buzzsaw rides up and down the gap | period | |
| `boost` | a boost pad throws you up into a vine | reach | |
| `chase` | the spike chase sweeps after you along a vine chain | speed | n, gap |
| `barrels` | a small island with a barrel between vines | island width | |

`hop`, `boost` and easy `pump` can't reach tier 3 (skilled kids always make them): use them in easier recipes, or
with a fixed `knob`.

**Not in the library yet: `bumper`** (fling onto a pinball bumper that pops you into the next vine). Every layout tried so
far let a pumped fling reach the next vine without the bumper, so the generator refused it (`'bump' can be skipped`).

## Add a section kind

Add it to `KINDS` in `sections.mjs`: `about`, `knob: { name, values }` (easy → hard), and `build(p)` returning `span`,
`tiles`, `devices` (local ids), `core`, `coin`, `sign`. Keep every device inside the section's span plus the landing pad
(a hazard that reaches the next section isn't tested by this one's proof). Then `--scan` it: if skilled kids get stuck
at every value, it's the geometry, not the knob. The design rules in `src/games/parkour/CLAUDE.md` (vines, doors,
hammers, balls, saws, the chase) are where the numbers come from.

## Lessons

- **The mini course must end the way a course does.** A fling that overshoots a landing pad with a wall behind it lands
  against the wall; in a course it falls into the next pit. Ending the leg at the landing pad's flag and putting a pit
  after it made the kid rates honest.
- **The kid hurries in the chase.** A kid that pumps a big swing while the spikes come never makes it; skilled kids let
  go once the swing will carry them (≈ 30°).
- **Careless kids never beat the chase.** Chase sections score on skilled kids alone: keep them for the hard courses.
- **Coins go where the flight already goes.** A coin under a hammer or high over a chase can't be reached by any route
  that finishes: the generator says so (`the coin can't be reached`).
- **Scan before you prove.** The first build ran one recipe's proofs, hit one tier miss, fixed it, reran: 5–8 minutes a
  miss. The quick scan found the next three (doors and swaps top out at tier 3) in 9 seconds for all six recipes.
- **The cache is the speed.** A section proven once costs nothing in the next course; changing `World.js`, `Rules.js`,
  `Solver.js`, the kid test or the stitcher re-proves everything (the hash changes), which is the recheck rule.
- **Keep a chain to five vines.** Two six-vine chains (J3, J6) passed every section proof and then failed the course: the
  solver ran out on the last gap. Five vines with two frayed proved straight away.
- **Some kinds can't be hard.** A boost pad scores ~0.80 at every reach (tier 1–2 only), spiky beams top out at tier 4,
  rails at 2, doors and swaps at 3. The scan prints what each kind *can* do; use it instead of guessing.
- **Parallel is free.** Proofs and checks run one process per group of courses (`build.mjs j4 j5 j6 --dry &` …): the
  proof cache and the tape writer both merge with what's on disk. Nine courses proved in ~12 minutes on 4 cores.
- **Section proofs don't prove the course.** Five of nine new courses passed every section proof and still failed
  `check.mjs` once (J5, J6, J11 here): a swap rail failed from its own flag (even at period 300: use swaps sparingly), a
  door with no flag after a tier-5 ball and a hammer with no flag after the chase made legs the search couldn't finish, and
  a tier-5 pump's coin couldn't be reached on a ★★★ run of the whole course. Flags before doors and after chases; coins
  on doors and tier ≤ 4 pumps. Check courses in parallel, one or two per process.
