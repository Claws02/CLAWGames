// PUZZLE 3 · Key Keep — keys open locked toy boxes (walk into one's side with a key of its colour).
//   A  take the key, walk into the box
//   B  a red key, a red box; the blue key is up on a block for the blue box
//   C  one yellow key, two yellow boxes: the first is the step up to the chest. Walk into it and it opens
//      (step gone, key used: ↺ puts both back). Jump ONTO it with the key instead, and keep the key for the
//      box by the chest
export default {
    id: 'p3',
    order: 203,
    puzzle: true,
    after: 'p2',
    name: 'Key Keep',
    theme: 'castle',
    icon: '🔑',
    brief: 'Walk into a locked box with a key of its colour. Standing on one leaves it shut.',
    par: {'seconds': 10},
    needs: ['k1', 'k-red', 'k-blue', 'k3', 'lk-step'],
    route: ['k1', 'c1', 'lk1', 'k-red', 'lk-red', 'k-blue', 'c2', 'lk-blue', 'f1', 'k3', 'c3', 'lk3'],
    map: [
        '########################',
        '#......#...#...#.....#.#',
        '#......#...#...#.....#.#',
        '#......#...#...#.....#.#',
        '#......#...#...#.....#.#',
        '#......#...#...#.....#.#',
        '#......#...#...#.......#',
        '#......#...#...#......G#',
        '#...................####',
        '#...................####',
        '#...........##......####',
        '#S..........##......####',
        '########################',
        '########################',
    ],
    devices: [
        { type: 'sign', x: 3.5, y: 6.5, text: 'A KEY OPENS A LOCKED BOX' },
        { type: 'key', id: 'k1', x: 4, y: 11 },
        { type: 'lock', id: 'lk1', x: 7, y: 8, w: 1, h: 4 },
        { type: 'key', id: 'k-red', x: 9, y: 11, color: 'red' },
        { type: 'lock', id: 'lk-red', x: 11, y: 8, w: 1, h: 4, color: 'red' },
        { type: 'key', id: 'k-blue', x: 13, y: 9, color: 'blue' },
        { type: 'lock', id: 'lk-blue', x: 15, y: 8, w: 1, h: 4, color: 'blue' },
        { type: 'sign', x: 11, y: 4.5, text: 'ONLY ITS OWN COLOUR' },
        { type: 'flag', id: 'f1', x: 16, y: 11 },
        { type: 'key', id: 'k3', x: 17, y: 10 },
        { type: 'lock', id: 'lk-step', x: 18, y: 10, w: 2, h: 2, step: true },
        { type: 'lock', id: 'lk3', x: 21, y: 6, w: 1, h: 2 },
        { type: 'sign', x: 18, y: 4.5, text: 'IT OPENS ANY YELLOW BOX YOU WALK INTO' },
        { type: 'coin', id: 'c1', x: 5, y: 8 },
        { type: 'coin', id: 'c2', x: 12, y: 6 },
        { type: 'coin', id: 'c3', x: 20, y: 5 },
    ],
};
