// PUZZLE 1 · The Gatehouse — chapter 1 of The Stopped Clock.
//   The great clock stopped at midnight and its six golden cogs rolled away into the clockwork. The toy soldiers
//   locked the gatehouse behind them: every lever works the gates of its colour (striped gates the other way).
//   A  the drawbridge: a red lever on the lip of the drop takes the bridge away. Jump OVER it, cross, and the
//      far red lever opens the gate
//   B  the turnstile: green is ON and the striped gate shuts while it is. Climb to the rampart, get to the far side
//      of the lever and run back through it (off), then jump over it on your way down
//   C  the keep: yellow ON raises a striped step to the blue lever; the gates out want blue ON and yellow OFF again
//      (and jump over the yellow lever, or running past turns it back on)
export default {
    id: 'clock1',
    order: 201,
    puzzle: true,
    after: 'c4',
    name: 'The Gatehouse',
    theme: 'castle',
    icon: '🏰',
    brief: 'Chapter 1 · The clock has stopped! The toy soldiers locked the gatehouse. Levers flip as you run through them.',
    par: { seconds: 40 },
    needs: ['bridge', 'lv-red', 'lv-green', 'lv-yellow', 'lv-blue', 'step'],
    route: ['c1', 'lv-red', 'f1', 'c2', 'lv-green:off', 'f2', 'lv-yellow:on', 'lv-blue', 'c3', 'lv-yellow:off'],
    map: [
        '##################################################################################',
        '#..........................#..........................#..................#..#....#',
        '#..........................#..........................#..................#..#....#',
        '#..........................#..........................#..................#..#....#',
        '#..........................#..........................#..................#..#....#',
        '#..........................#..........................#..................#..#....#',
        '#..........................#..........................#..................#..#....#',
        '#..........................#..........................#..................#..#....#',
        '#..........................#..........................#..................#..#....#',
        '#..........................#........#.................#..................#..#....#',
        '#..........................#........#.................#..................#..#....#',
        '#.S........................#......#.#.................#..................#..#....#',
        '###########.......................#.#...########..................#####..........#',
        '###########.....................#.#.#...########.................................#',
        '###########.....................#.#.#...########...............................G.#',
        '##############.......#############################################################',
        '##############^^^^^^^#############################################################',
        '##################################################################################',
    ],
    devices: [
        { type: 'sign', x: 4.5, y: 8.5, text: 'THE GATEHOUSE' },
        { type: 'lever', id: 'lv-trap', x: 10, y: 11, color: 'red', extra: true },
        { type: 'door', id: 'bridge', x: 14, y: 15, w: 7, h: 1, color: 'red' },
        { type: 'lever', id: 'lv-red', x: 23, y: 14, color: 'red' },
        { type: 'door', id: 'gate-red', x: 27, y: 12, w: 1, h: 3, color: 'red' },
        { type: 'coin', id: 'c1', x: 17, y: 12 },
        { type: 'flag', id: 'f1', x: 29, y: 14 },
        { type: 'lever', id: 'lv-green', x: 45, y: 11, color: 'green', on: true },
        { type: 'door', id: 'gate-green', x: 54, y: 12, w: 1, h: 3, color: 'green', shut: true },
        { type: 'sign', x: 44, y: 6.5, text: 'STRIPED GATES SHUT WHILE THEIR COLOUR IS ON' },
        { type: 'coin', id: 'c2', x: 47, y: 10 },
        { type: 'flag', id: 'f2', x: 56, y: 14 },
        { type: 'lever', id: 'lv-yellow', x: 59, y: 14, color: 'yellow' },
        { type: 'door', id: 'step', x: 63, y: 13, w: 2, h: 1, color: 'yellow', shut: true },
        { type: 'lever', id: 'lv-blue', x: 68, y: 11, color: 'blue' },
        { type: 'door', id: 'gate-blue', x: 73, y: 12, w: 1, h: 3, color: 'blue' },
        { type: 'door', id: 'gate-yellow', x: 76, y: 12, w: 1, h: 3, color: 'yellow', shut: true },
        { type: 'coin', id: 'c3', x: 70, y: 9 },
    ],
};
