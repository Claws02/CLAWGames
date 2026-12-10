// PUZZLE 6 · The Clock Face — the last chapter of The Stopped Clock.
//   Five cogs found; the last one is in the clock's own face, and every trick you've learned guards it.
//   A  the escapement: green ON takes the bridge away. Turn its lever off coming back and JUMP over it going on.
//      The barrel's blast throws the yellow lever back off: set the barrel off first, then turn yellow on
//   B  the mainspring: the belt takes the crate onto the blue plate, which opens the red key's cellar. Then push
//      the crate on to the last wall and climb over: its bottom is a red lock, and bumping it wastes the key
//   C  the clock face: two crates up the last wall. The belt brings the bottom one; only then bump the red
//      lock over it (carrying the key), and the top crate drops into place
//   needs, proved room by room (a cropped copy of each room searched with and without the part; the checker's
//   whole-course search is too big): every part needed. cr-d by hand (the search ran out at 300k states): without
//   it the only lift is cr-c (top y18) and the next ledge, the closed lock and the wall, is at y15, 3 up: the hero
//   climbs 2.
export default {
    id: 'clock6',
    order: 206,
    puzzle: true,
    after: 'clock5',
    name: 'The Clock Face',
    theme: 'castle',
    icon: '🕰️',
    brief: 'Chapter 6 · The last cog is in the clock face itself. Everything you learned, all at once.',
    par: { seconds: 50 },
    needs: ['lv-green', 'bridge', 'lv-yellow', 'k-red', 'cr-b', 'pl-blue', 'cr-c', 'lk-top', 'cr-d', '>'],
    route: ['lv-green:off', 'c1', 'f1', 'pl-blue', 'k-red', 'c2', 'cr-b@57,18', 'c3', 'cr-c@91,18', 'lk-top'],
    map: [
        '####################################################################################################',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#..............................#........................................#',
        '#..........................#.......................................................................#',
        '#..........................#.......................................................................#',
        '#..........................#.......................................................................#',
        '#....................###.......................................####.........................#......#',
        '#....................###..................................#....####.........................#......#',
        '#....................###..................................#...#####.........................#......#',
        '#.S...........................................................#####.........................#...G..#',
        '##########.......################...####>>>>>>>>###################>>>>>>>>>>>>>>>>>>>>>>>>>########',
        '##########^^^^^^^################...################################################################',
        '####################################################################################################',
    ],
    devices: [
        { type: 'sign', x: 3.5, y: 12.5, text: 'THE CLOCK FACE' },
        { type: 'lever', id: 'lv-green', x: 6, y: 18, color: 'green', on: true },
        { type: 'door', id: 'bridge', x: 10, y: 19, w: 7, h: 1, color: 'green' },
        { type: 'lever', id: 'lv-yellow', x: 20, y: 18, color: 'yellow' },
        { type: 'barrel', id: 'br-a', x: 22, y: 18, extra: true },
        { type: 'door', id: 'gate-yellow', x: 27, y: 15, w: 1, h: 4, color: 'yellow' },
        { type: 'coin', id: 'c1', x: 13, y: 15 },
        { type: 'flag', id: 'f1', x: 29, y: 18 },
        { type: 'key', id: 'k-red', x: 34, y: 20, color: 'red' },
        { type: 'door', id: 'cage', x: 33, y: 19, w: 3, h: 1, color: 'blue' },
        { type: 'crate', id: 'cr-b', x: 39, y: 18 },
        { type: 'plate', id: 'pl-blue', x: 48, y: 18, color: 'blue' },
        { type: 'lock', id: 'lk-short', x: 58, y: 18, w: 1, h: 1, color: 'red', step: true, extra: true },
        { type: 'sign', x: 52.5, y: 12.5, text: 'ONE RED KEY' },
        { type: 'coin', id: 'c2', x: 44, y: 15 },
        { type: 'crate', id: 'cr-c', x: 65, y: 14 },
        { type: 'lock', id: 'lk-top', x: 91, y: 15, w: 1, h: 1, color: 'red' },
        { type: 'crate', id: 'cr-d', x: 91, y: 14 },
        { type: 'sign', x: 78.5, y: 12.5, text: 'TICK, THEN TOCK' },
        { type: 'coin', id: 'c3', x: 67, y: 12 },
    ],
};
