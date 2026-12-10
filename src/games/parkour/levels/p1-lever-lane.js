// PUZZLE 1 · Lever Lane — levers open the doors of their colour.
//   A  run through the red lever: the red door opens
//   B  the blue lever sits on a block: hop up and run along it (▶ is on, ◀ is off)
//   C  the green lever is already on, and THIS door shuts while green is on: get up on the ledge from the
//      far side and run back through the lever ◀ to turn it off
export default {
    id: 'p1',
    order: 201,
    puzzle: true,
    after: 'c4',
    name: 'Lever Lane',
    theme: 'castle',
    icon: '🕹️',
    brief: 'Run through a lever to flip it: ▶ on, ◀ off. Doors open for their colour.',
    par: {'seconds': 13},
    needs: ['lv-red', 'lv-blue', 'lv-green'],
    route: ['c1', 'lv-red', 'lv-blue', 'c2', 'f1', 'c3', 'lv-green'],
    map: [
        '########################',
        '#......#.......#.....#.#',
        '#......#.......#.....#.#',
        '#......#.......#.....#.#',
        '#......#.......#.....#.#',
        '#......#.......#.....#.#',
        '#......#.......#.....#.#',
        '#......#.......#.....#.#',
        '#......................#',
        '#...............####...#',
        '#.........###..........#',
        '#.S.......###.......#.G#',
        '########################',
        '########################',
    ],
    devices: [
        { type: 'sign', x: 4.5, y: 6.5, text: 'RUN THROUGH A LEVER' },
        { type: 'lever', id: 'lv-red', x: 4, y: 11, color: 'red' },
        { type: 'door', id: 'dr-red', x: 7, y: 8, w: 1, h: 4, color: 'red' },
        { type: 'lever', id: 'lv-blue', x: 11, y: 9, color: 'blue' },
        { type: 'door', id: 'dr-blue', x: 15, y: 8, w: 1, h: 4, color: 'blue' },
        { type: 'sign', x: 11, y: 4.5, text: '▶ ON · ◀ OFF' },
        { type: 'flag', id: 'f1', x: 16, y: 11 },
        { type: 'lever', id: 'lv-green', x: 17, y: 8, color: 'green', on: true },
        { type: 'door', id: 'dr-green', x: 21, y: 8, w: 1, h: 4, color: 'green', shut: true },
        { type: 'sign', x: 18, y: 4.5, text: 'THIS DOOR SHUTS WHEN GREEN IS ON' },
        { type: 'coin', id: 'c1', x: 5, y: 8 },
        { type: 'coin', id: 'c2', x: 11, y: 6 },
        { type: 'coin', id: 'c3', x: 19, y: 6 },
    ],
};
