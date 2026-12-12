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
        brief: 'Learn the big pump: swing level, pump down for a breather, through a door, rope to rope, then pump UP to the goal.',
        sections: [
            { kind: 'pump', tier: 3, top: 13, coin: true },     // teach: level
            { kind: 'pump', tier: 2, top: 13 },                 // a breather: down to a lower pad
            { kind: 'door', tier: 3, top: 15, coin: true },
            { kind: 'chain', tier: 4, top: 15, params: { n: 4 } },
            { kind: 'pump', tier: 4, top: 15, coin: true },     // the peak: up to the goal
        ],
        end: 13,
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
            { kind: 'pump', tier: 2, top: 14 },                 // back up (a breather)
            { kind: 'drop', tier: 3, top: 12, params: { v: 'frayed' } },
            { kind: 'ball', tier: 4, top: 15 },                 // up again
            { kind: 'drop', tier: 3, top: 13, params: { v: 'long' }, coin: true },
            { kind: 'door', tier: 3, top: 16, coin: true },
        ],
        end: 16,
    },
    {
        id: 'j4', order: 124, after: 'j3', name: 'Lumberjack Line', icon: '🪓', theme: 'jungle', signature: 'hammer',
        brief: 'Hammers: one, then a saw, one more up to a high ledge, the chase, and two hammers out of step to finish.',
        sections: [
            { kind: 'hammer', tier: 3, top: 13, coin: true },    // teach: one hammer
            { kind: 'saw', tier: 5, top: 13 },
            { kind: 'hammer', tier: 3, top: 14, coin: true },    // a breather: one hammer, up to a higher pad
            { kind: 'chase', tier: 4, top: 12 },
            { kind: 'hammer', tier: 5, top: 12, params: { v: 'twin' }, coin: true },   // the peak: two hammers, down to the goal
        ],
        end: 15,
    },
    {
        id: 'j5', order: 125, after: 'j4', name: 'Lost Temple', icon: '🗿', theme: 'canopy', signature: 'door',
        brief: 'The temple doors: one level, one up high, one far below, with barrels and a hammer between and a wrecking ball last.',
        sections: [
            { kind: 'door', tier: 3, top: 14, coin: true },
            { kind: 'barrels', tier: 3, top: 14 },
            { kind: 'door', tier: 3, top: 14, coin: true },     // up to a high ledge
            { kind: 'hammer', tier: 4, top: 12 },
            { kind: 'door', tier: 3, top: 15 },                 // down to the deep one
            { kind: 'ball', tier: 5, top: 16, coin: true },     // the peak
        ],
        end: 16,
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
        brief: 'Wrecking balls: one, a breather, a saw, one up to a high ledge, a door, and two swinging opposite ways to finish.',
        sections: [
            { kind: 'ball', tier: 4, top: 13, coin: true },
            { kind: 'pump', tier: 2, top: 13 },                 // a breather, down
            { kind: 'saw', tier: 4, top: 15 },
            { kind: 'ball', tier: 5, top: 15 },                 // up to a higher pad
            { kind: 'door', tier: 3, top: 13, coin: true },     // a breather before the end, down to the deep pad
            { kind: 'ball', tier: 5, top: 15, params: { v: 'pair' }, coin: true },   // the peak: two balls (higher up, and down to the goal, nobody made it)
        ],
        end: 15,
    },
    {
        id: 'j10', order: 130, after: 'j9', name: 'Midnight Canopy', icon: '🦉', theme: 'canopy', signature: 'chase',
        brief: 'The spike chase three ways, in the dark: along the canopy, down the falls, down again, then beams with a saw under them.',
        sections: [
            { kind: 'chase', tier: 3, top: 12, coin: true },
            { kind: 'hammer', tier: 4, top: 12 },
            { kind: 'chase', tier: 3, top: 14, params: { v: 'down' } },
            { kind: 'pump', tier: 4, top: 16, coin: true },
            { kind: 'chase', tier: 4, top: 14 },                // (a chase to a higher pad: nobody makes it)
            { kind: 'beams', tier: 5, top: 15, params: { v: 'saw' }, coin: true },   // the peak
        ],
        end: 15,
    },
    {
        id: 'j11', order: 131, after: 'j10', name: 'Volcano Run', icon: '🌋', theme: 'canopy', signature: 'rail',
        brief: 'Rail vines over the lava, with a frayed chain, two wrecking balls and twin saws between the rides.',
        sections: [
            { kind: 'rail', tier: 2, top: 12 },
            { kind: 'chain', tier: 4, top: 12, params: { n: 5, frayed: [1, 3], snap: 210 }, coin: true },   // level: a chain that drops lets you skip a vine
            { kind: 'rail', tier: 3, top: 12, params: { v: 'saw' } },
            { kind: 'ball', tier: 5, top: 14, params: { v: 'pair' }, coin: true },
            { kind: 'rail', tier: 2, top: 13 },                 // a breather
            { kind: 'saw', tier: 5, top: 15, params: { v: 'twin' }, coin: true },   // the peak
        ],
        end: 15,
    },
    {
        id: 'j12', order: 132, after: 'j11', name: 'Jungle Legend', icon: '🏆', theme: 'canopy', signature: 'remix',
        brief: 'The finale: every hazard once, getting harder all the way to two hammers at the very end.',
        sections: [
            { kind: 'drop', tier: 3, top: 12, params: { v: 'frayed' } },
            { kind: 'barrels', tier: 4, top: 14, params: { v: 'twin' }, coin: true },
            { kind: 'chase', tier: 3, top: 14 },                // a breather (as breathers go)
            { kind: 'saw', tier: 5, top: 14 },
            { kind: 'beams', tier: 5, top: 16, params: { v: 'saw' } },
            { kind: 'chain', tier: 4, top: 16, params: { n: 5, frayed: [1, 3], snap: 210 } },   // a breather between the brutal ones
            { kind: 'ball', tier: 5, top: 16, params: { v: 'pair' }, coin: true },
            { kind: 'hammer', tier: 4, top: 16, params: { v: 'twin' }, coin: true },   // last, level to the goal (up, or at tier 5, the checker's search ran out from the earlier flags)
        ],
        end: 16,
    },
];
