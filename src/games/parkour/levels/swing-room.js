// The Swing Room — the BONUS hub, through the gold door in the Toy Box. One floor of bonus courses: four rope
// courses, then the Happy Wheels courses (Spike Fall, Stunt Park, Saw Mill, Wrecking Yard, Spike Chase, Happy Havoc);
// at the far right, the green door to the Jungle (hard rope courses, open after B2)
// (jungle vines are real ropes: HOLD JUMP to hang on, let go to fly, pump ◀ ▶ with the swing). The green door at the
// left goes back out to the Toy Box; so does ✕. Like the Toy Box, kind 'hub': every door reachable.
export default {
    id: 'swing', kind: 'hub', order: 100, name: 'The Swing Room',
    brief: 'Bonus courses. Walk to a door and press ▲.',
    map: [
        '################################################################################',
        '#..............................................................................#',
        '#..............................................................................#',
        '#..............................................................................#',
        '#..............................................................................#',
        '#..............................................................................#',
        '#..............................................................................#',
        '#..............................................................................#',
        '#..............................................................................#',
        '#..S...........................................................................#',
        '################################################################################',
        '################################################################################',
    ],
    devices: [
        { type: 'sign', x: 38, y: 3.2, text: 'THE SWING ROOM · BONUS', big: true },
        { type: 'portal', id: 'door-back', x: 1, y: 9, to: 'back' },
        { type: 'portal', id: 'door-b1', x: 8, y: 9, to: 'b1' },
        { type: 'portal', id: 'door-b2', x: 14, y: 9, to: 'b2' },
        { type: 'portal', id: 'door-b3', x: 20, y: 9, to: 'b3' },
        { type: 'portal', id: 'door-b4', x: 26, y: 9, to: 'b4' },
        { type: 'portal', id: 'door-b5', x: 32, y: 9, to: 'b5' },
        { type: 'portal', id: 'door-b6', x: 38, y: 9, to: 'b6' },
        { type: 'portal', id: 'door-b7', x: 44, y: 9, to: 'b7' },
        { type: 'portal', id: 'door-b8', x: 50, y: 9, to: 'b8' },
        { type: 'portal', id: 'door-b9', x: 56, y: 9, to: 'b9' },
        { type: 'portal', id: 'door-b10', x: 62, y: 9, to: 'b10' },
        { type: 'sign', x: 68.5, y: 0.8, text: 'HOLD JUMP · ◀ ▶ PUMPS' },
        { type: 'vine', id: 'play-vine', x: 68.5, y: 1.5, len: 6 },
        { type: 'portal', id: 'door-jungle', x: 75, y: 9, to: 'jungle' },
    ],
};
