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

1. **Pick the course's idea first.** A course is ABOUT one kind, its `signature`: it appears 3+ times in different
   layouts (teach it plainly → develop it with a variant → twist it with a height change), with 2–3 other kinds around it,
   each once. A finale can be a `'remix'`: 7+ sections, every one a different kind. Then append the recipe to `RECIPES`
   (exactly three sections with `coin: true`; `after` is the course before it):
   ```js
   { id: 'j13', order: 133, after: 'j12', name: 'Croc Creek', icon: '🐊', theme: 'jungle', signature: 'hammer',
     brief: 'One line for the door.', end: 14,                   // end: the goal pad's top
     sections: [
       { kind: 'hammer', tier: 3, top: 12, coin: true },          // teach: one hammer, level
       { kind: 'pump', tier: 4, top: 12 },                        // to a lower pad (the next top is 14)
       { kind: 'hammer', tier: 5, top: 14, params: { v: 'twin' } },  // develop: two hammers out of step
       { kind: 'saw', tier: 4, top: 14, coin: true },             // up 2 (the next top is 12)
       { kind: 'hammer', tier: 4, top: 12, coin: true },          // twist: a hammer on the way down to the goal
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

`node tools/rope/build.mjs --scan <kind> [v=twin] [top=12 land=10]` prints one layout's kid rates and tier at every knob
value (seconds, no proofs). `node tools/rope/build.mjs j7 --tiers` runs the tier scan and the variety check only.

## Variety: what the generator refuses

The first twelve courses were 73 sections from 11 fixed layouts, every pad at one height and every course a bit of
everything: they felt the same. So the scan now also runs `varietyCheck` over **every** recipe (a new course mustn't copy
an old one). A **layout** is kind + variant + which way the landing goes (`hammer:twin/down`). It fails when:

- a course repeats a layout, or uses a non-signature kind twice;
- the signature appears fewer than 3 times (a remix: fewer than 7 sections, or a kind twice);
- the course climbs or drops fewer than 2 times (a flat skyline);
- two courses share a signature, or share more than half their layouts (of the smaller course).

**Heights**: `top` is a section's pad (12 high … 16 low); its landing is the next section's `top` (or the recipe's `end`),
at most 2 higher. The challenge is drawn at its own pad's height, so only the landing changes, and the kid test tunes for
it (a landing higher up is harder). What the scan found: a rail or a spike chase can't land higher up (all or nothing),
a pump down is easy (tier 1–2), a door up reaches tier 4.

**Layouts** (`params.v`) and the tiers they reach (top 12, level, unless noted):

| Layout | What changes | Tiers |
|---|---|---|
| `hammer` `twin` | three vines, two hammers half a swing apart | 5 |
| `ball` `pair` | three vines, two balls swinging opposite ways | 4–5 (most heights: 5) |
| `saw` `twin` | two saws side by side, riding together, stopping lower | 4–5 |
| `beams` `saw` | a saw rises under the first beam: fly the slot | 5 |
| `chain` `zigzag` | every other vine hangs 2 lower | 2–3 |
| `barrels` `twin` | two islands, two barrels, three vines | 4–5 |
| `rail` `saw` | a saw rises in the middle of the ride | 2–3 |
| `chase` `down` | the vines step down to a lower landing | 2–3 |
| `drop` (`frayed`, `long`) | down the falls: each vine lower, to a pad 2–4 below | 1–3 |


## The frame

Every section shares one frame, so any section follows any other: pegs hang at row 3, pads stand with their top at
row 12 (or lower, to 16: the section is drawn that much lower, the ceiling-hung parts stretch to the ceiling), spikes
on row 24, the map is 26 rows. A section starts with its own pad, 11 wide (the flag stands on it at +2),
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
| `barrels` | a small island with a barrel between vines | island width | v |
| `drop` | down the falls: each vine hangs lower, to a lower pad | gap | v, n, frayed |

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

## Getting better at level design (what to study, and how it maps here)

| Skill | What it is | Where it shows up in the generator |
|---|---|---|
| Teach → develop → twist (Nintendo's *kishōtenketsu*) | a course introduces one idea safely, builds on it, then turns it | `signature`, 3+ layouts |
| Rhythm groups (Smith & Whitehead, *Launchpad*) | a level is a string of action/rest beats; vary the beat, not just the obstacle | tiers per section; a breather (tier 2–3) between brutal ones |
| Design patterns (Dahlskog & Togelius; Spelunky's room templates with mutations) | a small set of layouts, each with variants, beats many one-off rooms | `variants` per kind |
| Expressive range (Smith & Whitehead) | measure what a generator makes (variety, difficulty) instead of eyeballing it | `varietyCheck`, the layout overlap between courses |
| Quality-diversity search (MAP-Elites) | fill a grid of *different* good levels (e.g. difficulty × verticality) | next step: auto-recipes that fill empty cells |
| Pacing curves (the *Left 4 Dead* director) | tension rises and falls over a level, peaks at the end | next step: check each course's tier curve rises with a dip |
| Playtesting with real players | the only measure of fun | the kid test is a model; play it on the phone |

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
- **Section proofs don't prove the course.** Three of nine new courses passed every section proof and still failed
  `check.mjs` (J5, J6, J11): a swap rail failed from its own flag (even at period 300: use swaps sparingly), a
  door with no flag after a tier-5 ball and a hammer with no flag after the chase made legs the search couldn't finish, and
  a tier-5 pump's coin couldn't be reached on a ★★★ run of the whole course. Flags before doors and after chases; coins
  on doors and tier ≤ 4 pumps. Check courses in parallel, one or two per process.
