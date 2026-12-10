// The Puzzle Wing — the puzzle hub, through the purple door in the Toy Box. One floor of doors: the six
// chapters of The Stopped Clock (the great clock stopped at midnight; each chapter hides one of its golden cogs). The green
// door at the left goes back out to the Toy Box; so does ✕. A crate to push about at the right end.
// Like the Toy Box, kind 'hub': every door reachable.
export default {
    id: 'wing', kind: 'hub', order: 200, name: 'The Puzzle Wing', theme: 'castle',
    brief: 'The great clock has stopped. Find its six cogs: walk to a door and press ▲.',
    map: [
        '##################################################',
        '#................................................#',
        '#................................................#',
        '#................................................#',
        '#................................................#',
        '#................................................#',
        '#................................................#',
        '#................................................#',
        '#................................................#',
        '#..S.............................................#',
        '##################################################',
        '##################################################',
    ],
    devices: [
        { type: 'sign', x: 23, y: 3.2, text: 'THE PUZZLE WING', big: true },
        { type: 'sign', x: 23, y: 5.4, text: 'THE CLOCK STOPPED AT MIDNIGHT' },
        { type: 'sign', x: 23, y: 6.6, text: 'FIND ITS SIX GOLDEN COGS' },
        { type: 'portal', id: 'door-back', x: 1, y: 9, to: 'back' },
        { type: 'portal', id: 'door-p1', x: 8, y: 9, to: 'clock1' },
        { type: 'portal', id: 'door-p2', x: 14, y: 9, to: 'clock2' },
        { type: 'portal', id: 'door-p3', x: 20, y: 9, to: 'clock3' },
        { type: 'portal', id: 'door-p4', x: 26, y: 9, to: 'clock4' },
        { type: 'portal', id: 'door-p5', x: 32, y: 9, to: 'clock5' },
        { type: 'portal', id: 'door-p6', x: 38, y: 9, to: 'clock6' },
        { type: 'sign', x: 44.5, y: 5.5, text: 'PUSH ME' },
        { type: 'crate', id: 'play-crate', x: 44, y: 9, extra: true },
    ],
};
