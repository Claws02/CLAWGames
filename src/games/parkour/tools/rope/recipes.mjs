// ROPE COURSE RECIPES: the Jungle's courses. Edit this, then run `node tools/rope/build.mjs <id>` (see docs/ROPE_RECIPES.md).
//
// A recipe: id (j1, j2 …), order, after (the course that opens it), name, icon, theme ('jungle' or 'canopy'), brief,
// signature (the kind the course is ABOUT: it appears 3+ times in different layouts, teach → develop → twist; 'remix'
// for a finale that uses each kind once), end (the goal pad's top, default 12), par (optional), and sections, in run order:
//   kind    one of tools/rope/sections.mjs KINDS: hop pump chain beams door rail swap hammer ball saw boost chase barrels drop
//   tier    1 easy … 5 brutal (how often a typical kid gets through it: see TIERS in build.mjs), or knob: a fixed value
//   top     this section's pad top, 12 (high) … 16 (low): the landing is the next section's top, at most 2 higher
//   params  the kind's own settings: v (a layout: hammer twin, ball pair, saw twin, beams saw, chain zigzag, barrels twin,
//           rail saw, chase down, drop frayed/long), chain: n, frayed, snap; beams: n …
//   coin    true on exactly three sections
//   flag    false: no flag on this section's pad (it joins the leg before)
//   sign    override the section's sign
// The generator refuses repeats: a layout (kind + variant + up/level/down) once per course, other kinds once, at least two
// climbs or drops, no shared signature, and no two courses sharing more than half their layouts (build.mjs varietyCheck).
export const RECIPES = [
    {
        id: 'j1', order: 121, after: 'b2', name: 'Monkey Business', icon: '🐵', theme: 'jungle', signature: 'pump',
        brief: 'Learn the big pump: swing level, then up to a high ledge, rope to rope down the cliff, through a door, and a last long pump down.',
        sections: [
            { kind: 'pump', tier: 3, top: 14, coin: true },
            { kind: 'pump', tier: 3, top: 14 },                 // up to the next pad
            { kind: 'chain', tier: 3, top: 12, params: { n: 4 } },
            { kind: 'door', tier: 3, top: 15, coin: true },
            { kind: 'pump', tier: 3, top: 15, coin: true },     // down to the goal
        ],
        end: 16,
    },
    {
        id: 'j2', order: 122, after: 'j1', name: 'Snake Pit', icon: '🐍', theme: 'jungle', signature: 'beams',
        brief: 'Spiky beams over the pit: fly low under them, up to a higher ledge, and at the end a saw rises under them too.',
        sections: [
            { kind: 'beams', tier: 4, top: 12, coin: true },
            { kind: 'rail', tier: 2, top: 12, params: { v: 'saw' } },
            { kind: 'beams', tier: 4, top: 14, coin: true },
            { kind: 'chain', tier: 4, top: 13, params: { n: 5, frayed: [1, 3], snap: 220 } },
            { kind: 'beams', tier: 5, top: 13, params: { v: 'saw' }, coin: true },
        ],
        end: 15,
    },
    {
        id: 'j3', order: 123, after: 'j2', name: 'Thunder Falls', icon: '⛈️', theme: 'jungle', signature: 'drop',
        brief: 'Down the falls three times: each vine lower than the last, one of them frayed, and pump back up in between.',
        sections: [
            { kind: 'drop', tier: 3, top: 12, coin: true },
            { kind: 'pump', tier: 3, top: 14 },                 // back up
            { kind: 'drop', tier: 3, top: 12, params: { v: 'frayed' } },
            { kind: 'ball', tier: 4, top: 15 },                 // up again
            { kind: 'drop', tier: 3, top: 13, params: { v: 'long' }, coin: true },
            { kind: 'door', tier: 3, top: 16, coin: true },
        ],
        end: 16,
    },
    {
        id: 'j4', order: 124, after: 'j3', name: 'Lumberjack Line', icon: '🪓', theme: 'jungle', signature: 'hammer',
        brief: 'Hammers: one, then two out of step, then one on the way down, with a saw between and the chase at the end.',
        sections: [
            { kind: 'hammer', tier: 3, top: 13, coin: true },
            { kind: 'hammer', tier: 5, top: 13, params: { v: 'twin' } },
            { kind: 'saw', tier: 4, top: 14 },
            { kind: 'hammer', tier: 4, top: 12, coin: true },
            { kind: 'chase', tier: 3, top: 15, coin: true },
        ],
        end: 15,
    },
    {
        id: 'j5', order: 125, after: 'j4', name: 'Lost Temple', icon: '🗿', theme: 'canopy', signature: 'door',
        brief: 'The temple doors: one level, one high up, one far below, with a wrecking ball, barrels and a hammer between.',
        sections: [
            { kind: 'door', tier: 3, top: 12, coin: true },
            { kind: 'ball', tier: 5, top: 12 },
            { kind: 'door', tier: 3, top: 14, coin: true },
            { kind: 'barrels', tier: 4, top: 12 },
            { kind: 'door', tier: 3, top: 12 },
            { kind: 'hammer', tier: 5, top: 15, coin: true },
        ],
        end: 15,
    },
    {
        id: 'j6', order: 126, after: 'j5', name: 'King of the Jungle', icon: '🦁', theme: 'canopy', signature: 'chain',
        brief: 'Rope to rope: frayed vines, a zig-zag chain, a long chain down the cliff, and the jungle\'s worst between them.',
        sections: [
            { kind: 'chain', tier: 4, top: 12, params: { n: 5, frayed: [1, 3], snap: 210 }, coin: true },
            { kind: 'beams', tier: 4, top: 12 },
            { kind: 'chain', tier: 3, top: 14, params: { v: 'zigzag', n: 5 } },
            { kind: 'saw', tier: 5, top: 14 },
            { kind: 'chain', tier: 4, top: 13, params: { n: 4 }, coin: true },
            { kind: 'ball', tier: 5, top: 15, params: { v: 'pair' }, coin: true },
        ],
        end: 15,
    },
    {
        id: 'j7', order: 127, after: 'j6', name: 'Croc River', icon: '🐊', theme: 'jungle', signature: 'saw',
        brief: 'Saws in the river: one, then two in a wave, then one on the way down to the bank.',
        sections: [
            { kind: 'saw', tier: 4, top: 13, coin: true },
            { kind: 'chain', tier: 3, top: 13, params: { n: 4 } },
            { kind: 'saw', tier: 5, top: 15, params: { v: 'twin' } },
            { kind: 'door', tier: 3, top: 15, coin: true },
            { kind: 'saw', tier: 5, top: 13, coin: true },
        ],
        end: 16,
    },
    {
        id: 'j8', order: 128, after: 'j7', name: 'Banana Heist', icon: '🍌', theme: 'jungle', signature: 'barrels',
        brief: 'Barrel islands: one, then two, then one up to a high ledge, with a hammer, a rail and the chase on your tail.',
        sections: [
            { kind: 'barrels', tier: 3, top: 12, coin: true },
            { kind: 'hammer', tier: 4, top: 12 },
            { kind: 'barrels', tier: 4, top: 14, params: { v: 'twin' }, coin: true },
            { kind: 'rail', tier: 2, top: 14 },                 // (a rail to a higher pad is all or nothing: keep it level)
            { kind: 'barrels', tier: 4, top: 14 },              // up to the next pad (on the way down a fling skipped the vine)
            { kind: 'chase', tier: 4, top: 12, coin: true },
        ],
        end: 12,
    },
    {
        id: 'j9', order: 129, after: 'j8', name: 'Gorilla Gauntlet', icon: '🦍', theme: 'jungle', signature: 'ball',
        brief: 'Wrecking balls: one, then two swinging opposite ways up to a high ledge, then one on the way down.',
        sections: [
            { kind: 'ball', tier: 4, top: 13, coin: true },
            { kind: 'pump', tier: 3, top: 13 },
            { kind: 'ball', tier: 5, top: 15, params: { v: 'pair' } },
            { kind: 'saw', tier: 4, top: 13, coin: true },
            { kind: 'ball', tier: 5, top: 13 },
            { kind: 'door', tier: 3, top: 16, coin: true },
        ],
        end: 16,
    },
    {
        id: 'j10', order: 130, after: 'j9', name: 'Midnight Canopy', icon: '🦉', theme: 'canopy', signature: 'chase',
        brief: 'The spike chase three ways: along the canopy, down the falls, and a fast one down to a hammer, in the dark.',
        sections: [
            { kind: 'chase', tier: 3, top: 12, coin: true },
            { kind: 'beams', tier: 5, top: 12, params: { v: 'saw' } },
            { kind: 'chase', tier: 3, top: 14, params: { v: 'down' } },
            { kind: 'pump', tier: 4, top: 16, coin: true },
            { kind: 'chase', tier: 4, top: 14 },                // (a chase to a higher pad: nobody makes it)
            { kind: 'hammer', tier: 4, top: 15, coin: true },
        ],
        end: 13,
    },
    {
        id: 'j11', order: 131, after: 'j10', name: 'Volcano Run', icon: '🌋', theme: 'canopy', signature: 'rail',
        brief: 'Rail vines over the lava: ride one past a rising saw, ride one down, and the worst hazards between rides.',
        sections: [
            { kind: 'rail', tier: 2, top: 12 },
            { kind: 'ball', tier: 5, top: 12, params: { v: 'pair' }, coin: true },
            { kind: 'rail', tier: 3, top: 14, params: { v: 'saw' } },
            { kind: 'chain', tier: 5, top: 14, params: { n: 5, frayed: [1, 3], snap: 210 }, coin: true },
            { kind: 'rail', tier: 2, top: 12 },
            { kind: 'saw', tier: 5, top: 15, params: { v: 'twin' }, coin: true },
        ],
        end: 15,
    },
    {
        id: 'j12', order: 132, after: 'j11', name: 'Jungle Legend', icon: '🏆', theme: 'canopy', signature: 'remix',
        brief: 'The finale: every hazard once, each in its hardest form, up and down the whole jungle.',
        sections: [
            { kind: 'hammer', tier: 5, top: 12, params: { v: 'twin' }, coin: true },
            { kind: 'beams', tier: 5, top: 12, params: { v: 'saw' } },
            { kind: 'ball', tier: 5, top: 14, params: { v: 'pair' } },
            { kind: 'drop', tier: 3, top: 14, params: { v: 'frayed' } },
            { kind: 'saw', tier: 5, top: 16, coin: true },
            { kind: 'barrels', tier: 4, top: 14, params: { v: 'twin' } },
            { kind: 'chain', tier: 5, top: 14, params: { n: 5, frayed: [1, 3], snap: 200 } },
            { kind: 'chase', tier: 4, top: 13, coin: true },
        ],
        end: 13,
    },
];
