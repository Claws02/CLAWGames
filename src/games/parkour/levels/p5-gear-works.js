// PUZZLE 5 · The Gear Works — chapter 5 of The Stopped Clock.
//   The fifth cog fell into the works, where belts carry everything along whether you like it or not.
//   A  the sorting belt: the crate is the step up the wall, and the belt takes it there over a spike pit. The
//      yellow lever past the pit raises the striped bridge: turn it on and JUMP over it coming back, or race the crate
//   B  the ferry: the blue gate under the works is only open while you stand on the blue plate. Stand there,
//      push the crate onto the belt and wait: it rides to the green plate, which opens the way out up top
//   C  the gear stack: two crates up the last wall. The belt brings the bottom one to the wall; only then the
//      red lever (it only goes on) drops the top one onto it
//   needs, proved room by room (a cropped copy of each room searched with and without the part, up to 300k
//   states; the checker's whole-course search is too big): every part needed.
export default {
    id: 'clock5',
    order: 205,
    puzzle: true,
    after: 'clock4',
    name: 'The Gear Works',
    theme: 'workshop',
    icon: '⚙️',
    brief: 'Chapter 5 · The fifth cog fell into the works. Belts carry crates (and you). Think about WHEN.',
    par: { seconds: 60 },
    needs: ['cr-a', 'bridge', 'lv-yellow', 'cr-b', 'pl-blue', 'pl-green', 'cr-c', 'cr-d', 'trap', 'lv-red', '>'],
    route: ['c1', 'lv-yellow:on', 'cr-a@29,16', 'f1', 'c2', 'pl-green', 'f2', 'cr-c@77,16', 'lv-red:on', 'c3'],
    map: [
        '####################################################################################',
        '#.......................................................#..........................#',
        '#.......................................................#..........................#',
        '#.......................................................#..........................#',
        '#.......................................................#..........................#',
        '#.......................................................#..........................#',
        '#.......................................................#..........................#',
        '#.......................................................#..........................#',
        '#.......................................................#..........................#',
        '#..................................................................................#',
        '#..................................................................................#',
        '#..................................................................................#',
        '#........................................################..........................#',
        '#.......#####.......................#....################...####..............#....#',
        '#.......#####.................#.....#...................#...####..............#....#',
        '#......######..==.............#...#.#==.................#..#####..............#....#',
        '#.S....######.................#...#.#...................#..#####..............#..G.#',
        '#############>>>>>>>>>>...>>>>###########>>>>>>>>>>>>>>>########>>>>>>>>>>>>>#######',
        '#######################^^^##########################################################',
        '####################################################################################',
    ],
    devices: [
        { type: 'sign', x: 3.5, y: 11.5, text: 'THE GEAR WORKS' },
        { type: 'crate', id: 'cr-a', x: 11, y: 12 },
        { type: 'door', id: 'bridge', x: 23, y: 17, w: 3, h: 1, color: 'yellow', shut: true },
        { type: 'lever', id: 'lv-yellow', x: 26, y: 16, color: 'yellow' },
        { type: 'coin', id: 'c1', x: 18, y: 13 },
        { type: 'flag', id: 'f1', x: 32, y: 16 },
        { type: 'plate', id: 'pl-blue', x: 39, y: 16, color: 'blue' },
        { type: 'crate', id: 'cr-b', x: 40, y: 16 },
        { type: 'door', id: 'gate-blue', x: 48, y: 14, w: 1, h: 3, color: 'blue' },
        { type: 'plate', id: 'pl-green', x: 55, y: 16, color: 'green' },
        { type: 'door', id: 'gate-green', x: 56, y: 9, w: 1, h: 3, color: 'green' },
        { type: 'sign', x: 44.5, y: 9.5, text: 'WAIT FOR THE BELT' },
        { type: 'coin', id: 'c2', x: 39, y: 10 },
        { type: 'flag', id: 'f2', x: 61, y: 12 },
        { type: 'crate', id: 'cr-c', x: 62, y: 12 },
        { type: 'lever', id: 'lv-red', x: 70, y: 16, color: 'red', once: true },
        { type: 'door', id: 'trap', x: 77, y: 13, w: 1, h: 1, color: 'red' },
        { type: 'crate', id: 'cr-d', x: 77, y: 12 },
        { type: 'sign', x: 69.5, y: 9.5, text: 'BOTTOM BLOCK FIRST' },
        { type: 'coin', id: 'c3', x: 80, y: 11 },
    ],
};
