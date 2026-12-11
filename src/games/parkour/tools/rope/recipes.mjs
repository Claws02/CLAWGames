// ROPE COURSE RECIPES: the Jungle's courses. Edit this, then run `node tools/rope/build.mjs <id>` (see docs/ROPE_RECIPES.md).
//
// A recipe: id (j1, j2 …), order, after (the course that opens it), name, icon, theme ('jungle' or 'canopy'), brief,
// par (optional: the generator works it out), and sections, in run order. A section:
//   kind    one of tools/rope/sections.mjs KINDS: hop pump chain beams door rail swap hammer ball saw boost chase barrels
//   tier    1 easy … 5 brutal (how often a typical kid gets through it: see TIERS in build.mjs), or knob: a fixed value
//   params  the kind's own settings (chain: n, frayed, snap; beams: n; door: period …)
//   coin    true on exactly three sections
//   flag    false: no flag on this section's pad (it joins the leg before: a longer run without a checkpoint)
//   sign    override the section's sign
// The first section's pad is the start. All of these are HARD: tiers 3–5 (a rail never gets harder than tier 2: it's the breather), more sections and longer legs as they go.
export const RECIPES = [
    {
        id: 'j1', order: 121, after: 'b2', name: 'Monkey Business', icon: '🐵', theme: 'jungle',
        brief: 'Hard from the first vine: pump, swing through the door, ride the rail, and mind the barrel!',
        sections: [
            { kind: 'pump', tier: 3, coin: true },
            { kind: 'chain', tier: 3, params: { n: 4 } },
            { kind: 'door', tier: 3, coin: true },
            { kind: 'rail', tier: 2 },
            { kind: 'barrels', tier: 3, coin: true },
        ],
    },
    {
        id: 'j2', order: 122, after: 'j1', name: 'Snake Pit', icon: '🐍', theme: 'jungle',
        brief: 'Spiky beams, a rail vine, a swinging hammer and frayed ropes over the pit.',
        sections: [
            { kind: 'beams', tier: 4, coin: true },
            { kind: 'rail', tier: 2 },
            { kind: 'hammer', tier: 3, coin: true },
            { kind: 'chain', tier: 4, params: { n: 5, frayed: [1, 3], snap: 220 } },
            { kind: 'saw', tier: 4, coin: true },
        ],
    },
    {
        id: 'j3', order: 123, after: 'j2', name: 'Thunder Falls', icon: '⛈️', theme: 'jungle',
        brief: 'Doors, a wrecking ball, two rails to swap, and five vines without touching down, two of them frayed.',
        sections: [
            { kind: 'door', tier: 3 },
            { kind: 'ball', tier: 4, coin: true },
            { kind: 'swap', knob: 300, coin: true },    // a slow rail (420) left a respawn waiting too long: the checker's search ran out
            { kind: 'pump', tier: 4 },
            { kind: 'chain', tier: 4, params: { n: 5, frayed: [1, 3], snap: 220 }, coin: true },
        ],
    },
    {
        id: 'j4', order: 124, after: 'j3', name: 'Lumberjack Line', icon: '🪓', theme: 'jungle',
        brief: 'Hammers, beams, a wrecking ball and saws, then the spike chase: don\'t stop!',
        sections: [
            { kind: 'hammer', tier: 4 },
            { kind: 'beams', tier: 4, coin: true },
            { kind: 'ball', tier: 4 },
            { kind: 'saw', tier: 5, coin: true },
            { kind: 'pump', tier: 4 },
            { kind: 'chase', tier: 3, coin: true },
        ],
    },
    {
        id: 'j5', order: 125, after: 'j4', name: 'Lost Temple', icon: '🗿', theme: 'canopy',
        brief: 'The chase, wrecking balls, a door with no flag before it, rails and barrels in the dark.',
        sections: [
            { kind: 'chase', tier: 4, coin: true },
            { kind: 'ball', tier: 5 },
            { kind: 'door', tier: 3, flag: false },
            { kind: 'pump', tier: 5, coin: true },
            { kind: 'swap', tier: 3 },
            { kind: 'barrels', tier: 4, coin: true },
            { kind: 'hammer', tier: 5 },
        ],
    },
    {
        id: 'j6', order: 126, after: 'j5', name: 'King of the Jungle', icon: '🦁', theme: 'canopy',
        brief: 'The rope finale: everything, harder, with long stretches between flags.',
        sections: [
            { kind: 'chain', tier: 5, params: { n: 6, frayed: [1, 3, 5], snap: 200 }, coin: true },
            { kind: 'beams', tier: 5, params: { n: 4 } },
            { kind: 'ball', tier: 5, flag: false },
            { kind: 'saw', tier: 5 },
            { kind: 'chase', tier: 5, coin: true },
            { kind: 'hammer', tier: 5, flag: false },
            { kind: 'door', tier: 3 },
            { kind: 'pump', tier: 5, coin: true },
        ],
    },
];
