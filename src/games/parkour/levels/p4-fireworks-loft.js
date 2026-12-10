// PUZZLE 4 · The Fireworks Loft — chapter 4 of The Stopped Clock.
//   The fourth cog is up in the loft where the fireworks are kept. A barrel's blast smashes glass, sets off
//   barrels near it and pushes levers AWAY from it (one to its right goes on, one to its left goes off).
//   A  the fuse: the red lever is sealed in and ON (the striped gate shuts while it is). Push the crate along the
//      low loft and off the end: it smashes the glass and lands on the barrel to the lever's right
//   B  hard landing: the way on is under the glass floor. Stepping down won't break it; jump off the perch
//      (the crate's the step up) and land hard
//   C  two fuses: the exit wants green OFF (the bridge) and yellow ON (the gate), and both levers are sealed in
//      beside the barrels. Land hard on the glass over a barrel (drop the crate, or jump off a loft yourself):
//      the middle barrel's blast pushes green off and yellow on, and sets off the other barrel, whose blast would
//      push yellow back off: yellow is a `once` lever (it only goes on), so it stays
//   needs, proved room by room (cropped rooms searched with and without each part): A's all searched. C's by hand
//   (the search ran out): without br-mid nothing reaches green (5 from br-right, blasts reach 2.6), so the bridge
//   never comes; green frozen on, the bridge missing, or yellow frozen off each leave an 11-wide pit or a shut gate.
export default {
    id: 'clock4',
    order: 204,
    puzzle: true,
    after: 'clock3',
    name: 'The Fireworks Loft',
    theme: 'workshop',
    icon: '🎆',
    brief: 'Chapter 4 · The fourth cog is in the fireworks loft. Blasts smash glass and push levers away from them.',
    par: { seconds: 32 },
    needs: ['cr-a', 'br-red', 'lv-red', 'cr-b', 'br-mid', 'lv-green', 'lv-yellow', 'bridge'],
    route: ['c1', 'lv-red:off', 'f1', 'c2', 'f2', 'lv-green:off', 'c3'],
    map: [
        '################################################################################################',
        '#.........................#..................#.............................................#...#',
        '#.........................#..................#.............................................#...#',
        '#.........................#..................#.............................................#...#',
        '#.........................#..................#.............................................#...#',
        '#.........................#..................#.............................................#...#',
        '#.........................#..................#.............................................#...#',
        '#.........................#..................#.............................................#...#',
        '#.........................#..................#.............................................#...#',
        '#......###############....#..................#..........###########..#######...............#...#',
        '#.........................#..................#.............................................#...#',
        '#.....############........#..................#.........###########....########.............#...#',
        '#.....#...................#..................#.........#.....................#.............#...#',
        '#....##...................#..................#........##....................##.............#...#',
        '#....##........###..#...............###......#........##.......###.##.#.....##.................#',
        '#...###........###..#...............###......#.......###......####.##.#....###.................#',
        '#.S.###........#.#..#...............###......#.......###......##.#.#..#....###...............G.#',
        '########################################...#####..############################...........#######',
        '########################################..........############################...........#######',
        '##############################################################################...........#######',
        '##############################################################################^^^^^^^^^^^#######',
        '################################################################################################',
    ],
    devices: [
        { type: 'sign', x: 3.5, y: 6.5, text: 'THE FIREWORKS LOFT' },
        { type: 'lever', id: 'lv-red', x: 16, y: 16, color: 'red', on: true },
        { type: 'barrel', id: 'br-red', x: 18, y: 16 },
        { type: 'glass', id: 'gl-red', x: 18, y: 14, w: 2, h: 1, extra: true },
        { type: 'barrel', id: 'br-decoy', x: 14, y: 16, extra: true },
        { type: 'crate', id: 'cr-a', x: 10, y: 10 },
        { type: 'door', id: 'gate-red', x: 26, y: 14, w: 1, h: 3, color: 'red', shut: true },
        { type: 'sign', x: 11.5, y: 14.5, text: 'A BLAST PUSHES A LEVER AWAY FROM IT' },
        { type: 'coin', id: 'c1', x: 13, y: 10 },
        { type: 'flag', id: 'f1', x: 28, y: 16 },
        { type: 'crate', id: 'cr-b', x: 31, y: 16 },
        { type: 'glass', id: 'gl-floor', x: 40, y: 17, w: 3, h: 1, extra: true },
        { type: 'sign', x: 40.5, y: 12.5, text: 'LAND HARD' },
        { type: 'coin', id: 'c2', x: 44, y: 18 },
        { type: 'flag', id: 'f2', x: 51, y: 16 },
        { type: 'lever', id: 'lv-green', x: 64, y: 16, color: 'green', on: true },
        { type: 'barrel', id: 'br-mid', x: 66, y: 16 },
        { type: 'lever', id: 'lv-yellow', x: 68, y: 16, color: 'yellow', once: true },
        { type: 'barrel', id: 'br-right', x: 69, y: 16, extra: true },
        { type: 'glass', id: 'gl-mid', x: 66, y: 14, w: 1, h: 1 },
        { type: 'glass', id: 'gl-right', x: 69, y: 14, w: 1, h: 1 },
        { type: 'crate', id: 'cr-left', x: 60, y: 10, extra: true },
        { type: 'crate', id: 'cr-right', x: 73, y: 10, extra: true },
        { type: 'door', id: 'bridge', x: 78, y: 17, w: 11, h: 1, color: 'green' },
        { type: 'door', id: 'gate-yellow', x: 91, y: 14, w: 1, h: 3, color: 'yellow' },
        { type: 'sign', x: 67, y: 6.5, text: 'A BLAST SETS OFF BARRELS NEAR IT' },
        { type: 'coin', id: 'c3', x: 83, y: 14 },
    ],
};
