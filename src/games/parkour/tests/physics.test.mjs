// Physics checks for Playroom Parkour's engine: each mechanic does what it says.
//   node src/games/parkour/tests/physics.test.mjs
import { compile, step, NO_INPUT, hashState, coinCount, moverPos, solidAt, ridePos, toFlag, hammerAt, crusherAt, dartsAt, gateLeft, sawAt, barrelUp, glassUp, chaseBox, keysHeld, lockOpen } from '../core/World.js';
import { lintTraps } from '../core/Lint.js';
import { P, GRAV, SLIP, SWING, BOUNCE, TOYS } from '../core/Rules.js';

let pass = 0, fail = 0;
const ok = (c, msg) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${msg}`); c ? pass++ : fail++; };
const I = (o = {}) => ({ ...NO_INPUT, ...o });
const run = (w, inp, n) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...step(w, typeof inp === 'function' ? inp(i) : inp)); return ev; };
const lvl = (map, devices = []) => ({ id: 't', map, devices });
const feet = w => w.s.p.y + P.H;
/** Highest the feet get (smallest y) over n frames. */
const peak = (w, inp, n) => { let best = feet(w); for (let i = 0; i < n; i++) { step(w, typeof inp === 'function' ? inp(i) : inp); best = Math.min(best, feet(w)); } return best; };

const FLOOR = [
    '##############################',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#S..........................G#',
    '##############################',
];

// 1. Run and jump
{
    const w = compile(lvl(FLOOR)); run(w, NO_INPUT, 5);
    const ground = feet(w);
    const top = peak(w, i => I({ j: i < 40 }), 60);
    ok(Math.abs(ground - top - P.JUMP_V ** 2 / (2 * P.G)) < 0.15, `a full jump rises about 2.6 tiles (${(ground - top).toFixed(2)})`);
    const w2 = compile(lvl(FLOOR)); run(w2, NO_INPUT, 5);
    const hop = ground - peak(w2, i => I({ j: i < 3 }), 60);
    ok(hop < 1.2, `a tap is a short hop (${hop.toFixed(2)})`);
    const w3 = compile(lvl(FLOOR)); run(w3, I({ r: true }), 60);
    ok(Math.abs(w3.s.p.vx - P.RUN) < 0.01, `running reaches ${P.RUN} tiles/s`);
}

// 2. Sponges bounce higher the faster you land, and higher still with JUMP held
{
    const map = FLOOR.map((r, y) => (y === 10 ? '#####TTTTT####################' : r));
    const drop = (fromRow, hold) => {
        const w = compile(lvl(map.map((r, y) => (y === 9 ? r.replace('S', '.') : r)).map((r, y) => (y === fromRow ? r.slice(0, 7) + 'S' + r.slice(8) : r))));
        let firstBounce = null;
        for (let i = 0; i < 200 && firstBounce === null; i++) { const ev = step(w, I({ j: hold })); const b = ev.find(e => e.type === 'bounce'); if (b) firstBounce = b.v; }
        return firstBounce;
    };
    const low = drop(8, false), high = drop(2, false), held = drop(2, true);
    ok(low >= BOUNCE.MIN && high > low + 2, `a sponge throws you back harder from higher up (${low.toFixed(1)} → ${high.toFixed(1)})`);
    ok(held > high + 1, `holding JUMP as you land adds a kick (${high.toFixed(1)} → ${held.toFixed(1)})`);
}

// 3. Jack-in-the-box
{
    const map = FLOOR.map((r, y) => (y === 9 ? '#S...........................G' + '' : r)).map(r => r.slice(0, 30));
    const w = compile(lvl(map, [{ type: 'spring', id: 'jb', x: 4, y: 9 }]));
    const ground = feet(w);
    let fired = false;
    const top = peak(w, i => { return I({ r: i < 30, j: i > 8 && i < 14 }); }, 120);
    for (let i = 0; i < 1; i++) fired = !!w.s.fired.jb;
    ok(fired && ground - top > 6, `a jack-in-the-box throws you about 7 tiles up (${(ground - top).toFixed(1)})`);
}

// 4. Toy cannon
{
    const w = compile(lvl(FLOOR, [{ type: 'cannon', id: 'c', x: 3, y: 9, aim: [[1, -1]] }]));
    let ev = run(w, I({ r: true }), 20);
    ok(ev.some(e => e.type === 'cannon_in') && w.s.p.cannon === 'c', 'walking into a cannon climbs in');
    run(w, NO_INPUT, 20);
    ev = run(w, i => I({ j: i === 0 }), 2);
    ok(ev.some(e => e.type === 'cannon_fire') && w.s.p.vx > 10 && w.s.p.vy < -10, `JUMP fires it along its aim (${w.s.p.vx.toFixed(1)}, ${w.s.p.vy.toFixed(1)})`);
}

// 5. Ice: you slide
{
    const ice = FLOOR.map((r, y) => (y === 10 ? '#IIIIIIIIIIIIIIIIIIIIIIIIIIII#' : r));
    const slide = map => { const w = compile(lvl(map)); run(w, I({ r: true }), 60); const x0 = w.s.p.x; run(w, NO_INPUT, 90); return w.s.p.x - x0; };
    const a = slide(FLOOR), b = slide(ice);
    ok(b > a + 3, `letting go on ice slides much farther (${a.toFixed(2)} vs ${b.toFixed(2)} tiles)`);
}

// 6. Conveyor belts carry you
{
    const belt = FLOOR.map((r, y) => (y === 10 ? '#>>>>>>>>>>>>>>>>>>>>>>>>>>>>#' : r));
    const w = compile(lvl(belt)); run(w, NO_INPUT, 60);
    ok(Math.abs(w.s.p.vx - SLIP.CONVEYOR) < 0.01, `standing still on a belt moves you at ${SLIP.CONVEYOR} tiles/s`);
    const back = FLOOR.map((r, y) => (y === 10 ? '#<<<<<<<<<<<<<<<<<<<<<<<<<<<<#' : r));
    const w2 = compile(lvl(back)); run(w2, I({ r: true }), 60);
    ok(Math.abs(w2.s.p.vx - (P.RUN - SLIP.CONVEYOR)) < 0.01, `running against a belt is slower (${w2.s.p.vx.toFixed(2)})`);
}

// 7. Fans push, magnets pull
{
    const w = compile(lvl(FLOOR, [{ type: 'fan', x: 1, y: 2, w: 4, h: 8, ax: 0, ay: -70 }]));
    const ground = feet(w); run(w, NO_INPUT, 60);
    ok(ground - feet(w) > 3, `an updraft fan lifts you (${(ground - feet(w)).toFixed(1)} tiles)`);
    const w2 = compile(lvl(FLOOR, [{ type: 'magnet', x: 9, y: 9.5, r: 9, pull: 40 }]));
    run(w2, NO_INPUT, 30);
    ok(w2.s.p.x > 3, `a magnet pulls you toward it (x ${w2.s.p.x.toFixed(1)})`);
}

// 8. Yo-yo swings
{
    const map = [
        '##############################',
        '#............................#',
        '#............................#',
        '#............................#',
        '#............................#',
        '#............................#',
        '#S...........................#',
        '###..........................#',
        '#............................#',
        '#...........................G#',
        '#^^^^^^^^^^^^^^^^^^^^^^^^^^###',
    ];
    const w = compile(lvl(map, [{ type: 'rope', id: 'yo', x: 5, y: 2, len: 5 }]));
    const ev = run(w, I({ r: true }), 40);
    ok(ev.some(e => e.type === 'grab') && w.s.p.rope === 'yo', 'running off a ledge into a yo-yo string grabs it');
    run(w, I({ r: true }), 50);
    const d = Math.hypot(w.s.p.x + P.W / 2 - 5, w.s.p.y + P.H / 2 - 2);
    ok(Math.abs(d - w.s.p.ropeR) < 0.01, `swinging keeps you on the string (${d.toFixed(2)} = ${w.s.p.ropeR.toFixed(2)})`);
    // Let go on the forward swing: the speed carries you.
    for (let i = 0; i < 200 && !(w.s.p.vx > 3 && w.s.p.vy < 0); i++) step(w, I({ r: true }));
    const vx = w.s.p.vx;
    const ev2 = run(w, i => I({ j: i === 0 }), 1);
    ok(ev2.some(e => e.type === 'letgo') && !w.s.p.rope && w.s.p.vx > 3, `JUMP lets go and you fly on (vx ${vx.toFixed(1)})`);
}

// 9. Toy cars carry you
{
    const map = FLOOR.map((r, y) => (y === 10 ? '#####.........................' : y === 9 ? '#....S.......................G' : r)).map(r => r.slice(0, 30));
    const car = { type: 'mover', id: 'car', x: 5, y: 10, w: 2, to: [20, 10], period: 240 };
    const w = compile(lvl(map, [car]));
    run(w, NO_INPUT, 80);
    const mp = moverPos(car, w.s.t);
    ok(w.s.p.grounded && w.s.p.ground === 'car' && Math.abs(w.s.p.x + P.W / 2 - (mp.x + 1)) < 1.2, `standing on a toy car rides it (x ${w.s.p.x.toFixed(1)}, car ${mp.x.toFixed(1)})`);
}

// 10. ABC blocks wobble, fall, come back
{
    const map = FLOOR.map((r, y) => (y === 10 ? '#CCC##########################' : r));
    const w = compile(lvl(map));
    const ev = run(w, NO_INPUT, SWING.CRUMBLE_SHAKE + 40);
    ok(ev.some(e => e.type === 'wobble') && ev.some(e => e.type === 'death' && e.why === 'fell'), 'standing on ABC blocks: they wobble, fall, and so do you');
    const w2 = compile(lvl(map));
    run(w2, NO_INPUT, 2); run(w2, I({ r: true }), 30);
    run(w2, NO_INPUT, SWING.CRUMBLE_SHAKE + SWING.CRUMBLE_BACK + 10);
    ok(Object.keys(w2.s.crumble).length === 0, 'they come back a little later');
}

// 11. Seesaw tips toward your weight
{
    const map = FLOOR.map((r, y) => (y === 10 ? '#..........................###' : r));
    const w = compile(lvl(map.map((r, y) => (y === 9 ? '#............................#' : y === 5 ? '#.........S..................#' : r)), [{ type: 'seesaw', id: 'ss', x: 12, y: 8, half: 4 }]));
    run(w, NO_INPUT, 60);
    ok(w.s.p.ground === 'ss' && w.s.seesaw.ss.m < -0.4, `standing left of the pivot tips the left end down (slope ${w.s.seesaw.ss.m.toFixed(2)})`);
    let most = -1;
    for (let i = 0; i < 80 && w.s.p.ground === 'ss' || i < 5; i++) { step(w, I({ r: true })); most = Math.max(most, w.s.seesaw.ss.m); }
    ok(most > 0.1, `walk across and it tips the other way (slope ${most.toFixed(2)} as you reach the end)`);
}

// 12. Balloon zone: floaty and higher
{
    const w = compile(lvl(FLOOR, [{ type: 'lowg', x: 1, y: 1, w: 10, h: 9 }]));
    run(w, NO_INPUT, 5);
    const ground = feet(w);
    let air = 0, top = ground;
    for (let i = 0; i < 300; i++) { step(w, I({ j: i < 120 })); top = Math.min(top, feet(w)); if (!w.s.p.grounded) air++; else if (air) break; }
    ok(ground - top > 3, `a jump in the balloon zone goes higher (${(ground - top).toFixed(1)} tiles)`);
    ok(air > 70, `and hangs in the air longer (${(air / 60).toFixed(2)} s vs ${(2 * P.JUMP_V / P.G).toFixed(2)} s)`);
}

// 13. Flip zones: fall up, stand on the ceiling, flip back
{
    const w = compile(lvl(FLOOR, [{ type: 'flip', x: 4, y: 8, w: 1, h: 2, dir: 'up' }, { type: 'flip', x: 12, y: 1, w: 1, h: 2, dir: 'down' }]));
    const ev = run(w, I({ r: true }), 30);
    ok(ev.some(e => e.type === 'flip') && w.s.p.g === -1, 'running through an up-arrow flips gravity');
    run(w, NO_INPUT, 60);
    ok(w.s.p.grounded && w.s.p.y < 1.1, `you land on the ceiling (y ${w.s.p.y.toFixed(2)})`);
    run(w, I({ r: true }), 90);
    run(w, NO_INPUT, 60);
    ok(w.s.p.g === 1 && w.s.p.grounded && feet(w) > 9.9, 'a down-arrow puts you back on the floor');
}

// 14. Fish tank: sink slowly, swim up, leap out
{
    const map = [
        '##############################',
        '#............................#',
        '#............................#',
        '#.S..........................#',
        '#####~~~~~~~~~~~#############',
        '#####~~~~~~~~~~~#............#',
        '#####~~~~~~~~~~~#............#',
        '#####~~~~~~~~~~~#............#',
        '#####~~~~~~~~~~~#...........G#',
        '##############################',
    ].map(r => (r.length < 30 ? r + '#' : r));
    const w = compile(lvl(map));
    const ev = run(w, I({ r: true }), 40);
    ok(ev.some(e => e.type === 'splash'), 'you splash into the tank');
    run(w, NO_INPUT, 60);
    ok(w.s.p.vy <= GRAV.WATER_FALL + 0.01 && w.s.p.vy > 0, `and sink slowly (${w.s.p.vy.toFixed(2)} tiles/s)`);
    const y0 = w.s.p.y;
    run(w, i => I({ j: i % 20 === 0 }), 40);
    ok(w.s.p.y < y0, 'JUMP in water swims up');
    let leapt = false;
    for (let i = 0; i < 200 && !leapt; i++) leapt = step(w, I({ j: i % 12 === 0 })).some(e => e.type === 'leap');
    ok(leapt && w.s.p.vy < -10, 'with your head out, JUMP leaps out of the water');
}

// 15. Coins, checkpoints, a fall puts you back at the flag
{
    const map = FLOOR.map((r, y) => (y === 10 ? '#########.....################' : r));
    const w = compile(lvl(map, [{ type: 'coin', x: 4, y: 9 }, { type: 'flag', x: 6, y: 9 }]));
    run(w, I({ r: true }), 70);
    ok(coinCount(w.s) === 1 && w.s.check === 0, 'running over a coin and a flag takes both');
    for (let i = 0; i < 200 && !w.s.deaths; i++) step(w, I({ r: true }));
    ok(w.s.deaths === 1 && Math.abs(w.s.p.x - 6.15) < 0.01, `falling in a pit puts you back at the flag (x ${w.s.p.x.toFixed(2)})`);
}

// 17. Pinball bumpers knock you away from their middle
{
    // Run into a bumper sitting on the floor: thrown back the way you came, and up.
    const w = compile(lvl(FLOOR, [{ type: 'bumper', id: 'pb', x: 8, y: 9.4, r: 0.6 }]));
    let hit = null;
    for (let i = 0; i < 120 && !hit; i++) hit = step(w, I({ r: true })).find(e => e.type === 'bump');
    ok(!!hit && w.s.p.vx < -8 && w.s.p.vy < 0, `running into a bumper knocks you back and up (vx ${w.s.p.vx.toFixed(1)}, vy ${w.s.p.vy.toFixed(1)})`);
    // Drop onto one from above: straight back up, about 3 tiles.
    const map = FLOOR.map((r, y) => (y === 9 ? r.replace('S', '.') : y === 2 ? '#......S.....................#' : r));
    const w2 = compile(lvl(map, [{ type: 'bumper', id: 'pb', x: 7.5, y: 8.5, r: 0.6 }]));
    let up = null;
    for (let i = 0; i < 200 && up === null; i++) if (step(w2, NO_INPUT).some(e => e.type === 'bump')) up = w2.s.p.vy;
    const top = peak(w2, NO_INPUT, 60);
    ok(up !== null && up < -TOYS.BUMP_V * 0.9 && 8.5 - top > 2.2, `landing on a bumper bounces you straight up (${up?.toFixed(1)} tiles/s, ${(8.5 - top).toFixed(1)} tiles)`);
    const w3 = compile(lvl(FLOOR, [{ type: 'bumper', id: 'pb', x: 8, y: 9.4, r: 0.6, power: 1.5 }]));
    let hit3 = null;
    for (let i = 0; i < 120 && !hit3; i++) hit3 = step(w3, I({ r: true })).find(e => e.type === 'bump');
    ok(Math.hypot(w3.s.p.vx, w3.s.p.vy) > TOYS.BUMP_V * 1.4, 'a stronger bumper (power) knocks harder');
}

// 18. Bubbles float you up; steer, JUMP pops; touching a wall pops; the wand blows a new one
{
    const map = FLOOR.map((r, y) => (y === 9 ? '#S...........................#' : r));
    const w = compile(lvl(map, [{ type: 'bubble', id: 'bb', x: 6, y: 7.6 }]));
    let inside = false;
    for (let i = 0; i < 120 && !inside; i++) { step(w, I({ r: true, j: i >= 20 && i < 45 })); inside = !!w.s.p.bubble; }
    ok(inside, 'jumping into a bubble puts you inside it');
    const empty = !!w.s.blown.bb;
    const y0 = w.s.p.y;
    run(w, NO_INPUT, 60);
    ok(w.s.p.bubble && y0 - w.s.p.y > TOYS.BUBBLE_RISE * 0.7, `it floats you up (${(y0 - w.s.p.y).toFixed(2)} tiles in a second)`);
    const x0 = w.s.p.x;
    run(w, I({ l: true }), 30);
    ok(w.s.p.x < x0 - 0.8, '◀ ▶ steer it');
    const evs = run(w, i => I({ j: i === 2 }), 4);
    ok(!w.s.p.bubble && evs.some(e => e.type === 'pop') && w.s.p.vy < -10, 'JUMP pops it with a jump');
    ok(empty, 'the wand is empty for a moment…');
    run(w, NO_INPUT, TOYS.BUBBLE_BACK);
    ok(!w.s.blown.bb, '…then blows a new bubble');
    // Floated into the ceiling: pops by itself.
    const w2 = compile(lvl(map, [{ type: 'bubble', id: 'bb', x: 6, y: 7.6 }]));
    let popped = null;
    for (let i = 0; i < 600 && !popped; i++) popped = step(w2, I({ r: i < 30, j: i >= 20 && i < 45 && !w2.s.p.bubble })).find(e => e.type === 'pop');
    ok(popped?.why === 'wall', `floating into the ceiling pops it (${popped?.why})`);
    // A fan blows a bubble sideways.
    const w3 = compile(lvl(map, [{ type: 'bubble', id: 'bb', x: 6, y: 7.6 }, { type: 'fan', x: 1, y: 1, w: 28, h: 8, ax: 30, ay: 0 }]));
    for (let i = 0; i < 120 && !w3.s.p.bubble; i++) step(w3, I({ r: true, j: i >= 20 && i < 45 }));
    const bx = w3.s.p.x; run(w3, NO_INPUT, 40);
    ok(w3.s.p.bubble && w3.s.p.x > bx + 2, `a fan blows a bubble along (${(w3.s.p.x - bx).toFixed(1)} tiles)`);
}

// 19. Toy trains loop along their track and carry you
{
    const tr = { type: 'train', id: 'tt', w: 3, speed: 4, path: [[4, 9], [20, 9], [20, 3], [4, 3]] };
    const w = compile(lvl(FLOOR.map((r, y) => (y === 9 ? '#S...........................G' : r)).map(r => r.slice(0, 30)), [tr]));
    const t = w.L.byId.tt;
    const loopFrames = t.period;
    const a = moverPos(t, 0), b = moverPos(t, loopFrames), mid = moverPos(t, Math.round(loopFrames * (16 / 44)));
    ok(Math.abs(a.x - b.x) < 0.1 && Math.abs(a.y - b.y) < 0.1, `a train comes back round to where it started (loop ${loopFrames} frames)`);
    ok(Math.abs(mid.x - 20) < 0.2 && Math.abs(mid.y - 9) < 0.2, 'it runs the track at a steady speed');
    // Stand on it as it goes up the side: it lifts you.
    const map = FLOOR.map((r, y) => (y === 9 ? '#............................#' : y === 8 ? '#.....S......................#' : r));
    const w2 = compile(lvl(map, [{ type: 'train', id: 'tt', w: 3, speed: 4, path: [[5, 9], [12, 9], [12, 3], [5, 3]] }]));
    run(w2, NO_INPUT, 30);
    const rode = w2.s.p.grounded && w2.s.p.ground === 'tt';
    run(w2, NO_INPUT, 160);
    ok(rode && w2.s.p.ground === 'tt' && w2.s.p.y < 5, `riding a train carries you along and up its track (y ${w2.s.p.y.toFixed(1)})`);
}

// 20. Tick-tock blocks come and go with the beat
{
    const map = FLOOR.map((r, y) => (y === 10 ? '#####RRRR####BBBB#############' : r));
    const w = compile(lvl(map));
    const half = w.L.tick / 2;
    ok(solidAt(w, 6, 10) && !solidAt(w, 14, 10), 'red blocks are solid on the first half of the beat, blue ones aren\'t');
    run(w, NO_INPUT, half);
    ok(!solidAt(w, 6, 10) && solidAt(w, 14, 10), '…and the other way round on the second half');
    // Standing on red when it goes: you fall.
    const map2 = FLOOR.map((r, y) => (y === 10 ? '#RRRRRR#######################' : r));
    const w2 = compile(lvl(map2));
    run(w2, NO_INPUT, 20);
    const stood = w2.s.p.grounded;
    run(w2, NO_INPUT, half);
    ok(stood && !w2.s.p.grounded && w2.s.p.vy > 0, 'standing on a red block when the beat turns: you drop');
    // A block that comes on around you lets you out instead of trapping you.
    const map3 = FLOOR.map((r, y) => (y === 9 ? '#S..BB.......................G' : r)).map(r => r.slice(0, 30));
    const w3 = compile(lvl(map3));
    run(w3, I({ r: true }), 30);                  // inside the (off) blue blocks…
    run(w3, I({ r: true }), half);                // …as they come on: walk out the far side
    ok(w3.s.p.x > 8, `a tick-tock block that comes on around you lets you walk out (x ${w3.s.p.x.toFixed(1)})`);
}

// 21. Velcro walls: slide down slowly, jump off, climb a shaft by kicking from wall to wall
{
    const shaft = (row1, row9, wall = 'W') => [
        '##############################',
        row1,
        ...Array.from({ length: 7 }, () => '#..........W....W............#'),
        row9,
        '##############################',
    ].map(r => r.split('W').join(wall));
    // Fall beside a velcro wall: you stick and slide slowly.
    const w = compile(lvl(shaft('#..........WS...W............#', '#..........W....W...........G#')));
    let maxSlide = 0, slid = 0;
    for (let i = 0; i < 90; i++) { step(w, I({ l: true })); if (w.s.p.wall) { slid++; maxSlide = Math.max(maxSlide, w.s.p.vy); } }
    ok(slid > 20 && maxSlide <= TOYS.WALL_SLIDE + 1e-9, `touching velcro in the air you slide down it slowly (${slid} frames, ≤ ${maxSlide.toFixed(2)} tiles/s)`);
    // Jump off it: up and away.
    const w2 = compile(lvl(shaft('#..........WS...W............#', '#..........W....W...........G#')));
    for (let i = 0; i < 40; i++) step(w2, I({ l: true }));
    const evs = run(w2, i => I({ j: i < 10 }), 2);
    ok(evs.some(e => e.type === 'walljump') && w2.s.p.vx > 5 && w2.s.p.vy < -10, `JUMP on a velcro wall kicks you up and away (vx ${w2.s.p.vx.toFixed(1)}, vy ${w2.s.p.vy.toFixed(1)})`);
    // A plain wall doesn't do any of that.
    const w3 = compile(lvl(shaft('#..........WS...W............#', '#..........W....W...........G#', '#')));
    let stuck = 0;
    for (let i = 0; i < 40; i++) { step(w3, I({ l: true })); if (w3.s.p.wall) stuck++; }
    ok(stuck === 0 && w3.s.p.vy > TOYS.WALL_SLIDE, 'a plain wall is just a wall (no sliding)');
    // Climb the shaft: kick from wall to wall, higher each time.
    const w4 = compile(lvl(shaft('#..........W....W............#', '#..........W.S..W...........G#')));
    let best = w4.s.p.y, side = 1, kicks = 0, last = -99, prevJ = false;
    for (let i = 0; i < 400; i++) {
        const p = w4.s.p;
        // Hold JUMP through each jump (a tap is a short hop); press it again when you touch the next wall.
        const j = i < 15 || i - last < 14 || (p.wall !== 0 && !prevJ);
        prevJ = j;
        const evs2 = step(w4, I({ r: side > 0, l: side < 0, j }));
        const kick = evs2.find(e => e.type === 'walljump'); if (kick) { side = -kick.side; kicks++; last = i; }
        best = Math.min(best, w4.s.p.y);
    }
    ok(best < 3.5, `wall-jumping from wall to wall climbs the shaft (${kicks} kicks, up to y ${best.toFixed(1)})`);
}

// 22. Paper planes: ride, glide down, pull up (and slow down), stall, let go, hop off when you touch something
{
    const map = [...FLOOR.slice(0, 1), ...Array.from({ length: 6 }, () => FLOOR[1]), ...FLOOR.slice(1)].map((r, y) => (y === 15 ? '#............................#' : y === 9 ? '##########...................#' : y === 8 ? '#.......S....................#' : r));
    const pl = { type: 'plane', id: 'pp', x: 11, y: 9, dir: 1 };
    const w = compile(lvl(map, [pl]));
    let boarded = false;
    for (let i = 0; i < 80 && !boarded; i++) boarded = step(w, I({ r: true })).some(e => e.type === 'plane');
    ok(boarded && w.s.p.plane === 'pp' && Math.abs(w.s.p.vx - TOYS.PLANE_CRUISE) < 0.01, 'walking into a paper plane: you ride it off at its speed');
    const y0 = w.s.p.y; run(w, NO_INPUT, 40);
    ok(w.s.p.plane && w.s.p.y > y0 && w.s.p.vy <= TOYS.PLANE_SINK + 1e-9 && w.s.p.vx > TOYS.PLANE_CRUISE, `left alone it glides down gently and speeds up (sink ${w.s.p.vy.toFixed(2)}, speed ${w.s.p.vx.toFixed(2)})`);
    const y1 = w.s.p.y, v1 = w.s.p.vx; run(w, I({ j: true }), 24);
    ok(w.s.p.y < y1 && w.s.p.vx < v1 - 1, `hold JUMP: it pulls up and slows down (${(y1 - w.s.p.y).toFixed(2)} tiles up, speed ${v1.toFixed(1)} → ${w.s.p.vx.toFixed(1)})`);
    let stalled = false;
    for (let i = 0; i < 200 && w.s.p.plane; i++) { step(w, I({ j: true })); if (w.s.p.vx < TOYS.PLANE_MIN && w.s.p.vy > 0) stalled = true; }
    ok(stalled, 'keep pulling up and it runs out of speed and stalls');
    const w2 = compile(lvl(map, [pl]));
    for (let i = 0; i < 80 && !w2.s.p.plane; i++) step(w2, I({ r: true }));
    run(w2, NO_INPUT, 10);
    const ev2 = run(w2, I({ l: true }), 1);
    ok(!w2.s.p.plane && ev2.some(e => e.type === 'unplane' && e.why === 'off'), '◀ (away from where it flies) lets go');
    // ▶ (the way it flies) dives; an updraft lifts it.
    const wd = compile(lvl(map, [pl])), wg = compile(lvl(map, [pl]));
    for (const ww of [wd, wg]) for (let i = 0; i < 80 && !ww.s.p.plane; i++) step(ww, I({ r: true }));
    run(wd, I({ r: true }), 30); run(wg, NO_INPUT, 30);
    ok(wd.s.p.y > wg.s.p.y + 0.5, `holding ▶ dives (${(wd.s.p.y - wg.s.p.y).toFixed(2)} tiles lower than gliding)`);
    const wf = compile(lvl(map, [pl, { type: 'fan', x: 12, y: 2, w: 10, h: 12, ax: 0, ay: -60 }]));
    for (let i = 0; i < 80 && !wf.s.p.plane; i++) step(wf, I({ r: true }));
    const fy = wf.s.p.y; run(wf, NO_INPUT, 45);
    ok(wf.s.p.plane && wf.s.p.y < fy - 1, `an updraft lifts a paper plane (${(fy - wf.s.p.y).toFixed(2)} tiles up)`);
    const w3 = compile(lvl(map, [pl]));
    for (let i = 0; i < 80 && !w3.s.p.plane; i++) step(w3, I({ r: true }));
    let ended = null;
    for (let i = 0; i < 600 && !ended; i++) ended = step(w3, NO_INPUT).find(e => e.type === 'unplane');
    ok(ended && (ended.why === 'land' || ended.why === 'crash') && !!w3.s.planes.pp, `gliding into the floor ends the flight (${ended?.why}); the plane goes back to its stand`);
    run(w3, NO_INPUT, TOYS.PLANE_BACK + 2);
    ok(!w3.s.planes.pp, '…and is there again a moment later');
}

// 23. Pogo sticks: bounce everywhere, higher with JUMP held, safe on spikes, put down at a rack or in water
{
    const map = FLOOR.map((r, y) => (y === 10 ? '#########^^^^^^^^#############' : r));
    const w = compile(lvl(map, [{ type: 'pogo', id: 'pg', x: 3, y: 9 }, { type: 'rack', id: 'rk', x: 22, y: 9 }]));
    let got = false;
    for (let i = 0; i < 40 && !got; i++) got = step(w, I({ r: true })).some(e => e.type === 'pogo_on');
    ok(got && w.s.p.pogo, 'touching the pogo stand gives you the pogo stick');
    const bounces = [];
    for (let i = 0; i < 240; i++) { const e = step(w, I({ j: true })).find(x => x.type === 'pogo'); if (e) bounces.push(e.v); }
    ok(bounces.length >= 3 && bounces[bounces.length - 1] > bounces[0] + 4, `every landing bounces, higher and higher with JUMP held (${bounces.map(v => v.toFixed(0)).join(' → ')})`);
    const w2 = compile(lvl(map, [{ type: 'pogo', id: 'pg', x: 3, y: 9 }, { type: 'rack', id: 'rk', x: 22, y: 9 }]));
    let tips = 0;
    for (let i = 0; i < 700 && w2.s.p.x < 21.5; i++) { const ev = step(w2, I({ r: true })); if (ev.some(e => e.type === 'pogo') && w2.s.p.gtile === '^') tips++; }
    ok(w2.s.deaths === 0 && tips > 0, `on a pogo stick you bounce across the spikes (${tips} bounces on spike tips, no ouch)`);
    for (let i = 0; i < 200 && w2.s.p.pogo; i++) step(w2, I({ r: true }));
    ok(!w2.s.p.pogo, 'the rack takes the pogo stick back');
    const w3 = compile(lvl(map, []));
    run(w3, I({ r: true }), 200);
    ok(w3.s.deaths > 0, 'without one, spikes are still spikes');
}

// 24. Buttons and gates: the gate is a wall until you stand on its button; it closes again after a while
{
    const map = FLOOR.map((r, y) => (y === 9 ? '#..S.........................G' : r)).map(r => r.slice(0, 30));
    const devs = time => [{ type: 'button', id: 'bt', x: 1, y: 9, gate: 'g1', time }, { type: 'gate', id: 'g1', x: 14, y: 6, w: 1, h: 4 }];
    const w = compile(lvl(map, devs(180)));
    ok(solidAt(w, 14, 8), 'a closed gate is a wall');
    let clicked = false;
    for (let i = 0; i < 60 && !clicked; i++) clicked = step(w, I({ l: true })).some(e => e.type === 'click');
    ok(clicked && !solidAt(w, 14, 8), 'standing on its button opens it');
    run(w, I({ r: true }), 150);
    ok(w.s.p.x > 15, `run through while it's open (x ${w.s.p.x.toFixed(1)})`);
    run(w, NO_INPUT, 200);
    ok(solidAt(w, 14, 8), 'it closes again after its time');
    const w2 = compile(lvl(map, devs(60)));
    for (let i = 0; i < 60 && !w2.s.gates.g1; i++) step(w2, I({ l: true }));
    run(w2, I({ r: true }), 200);
    ok(w2.s.p.x < 14, `too slow: the gate shuts in front of you (x ${w2.s.p.x.toFixed(1)})`);
}

// 25. The sticky hand: a second JUMP in the air fires it at a hook in range; swing; a pull hook reels you up
{
    const big = [...FLOOR.slice(0, 1), ...Array.from({ length: 6 }, () => FLOOR[1]), ...FLOOR.slice(1)];
    const w = compile(lvl(big, [{ type: 'hook', id: 'hk', x: 5, y: 11 }]));
    let fired = null;
    for (let i = 0; i < 60 && !fired; i++) fired = step(w, I({ r: true, j: i < 8 || i >= 14 })).find(e => e.type === 'hand');
    ok(!!fired && w.s.p.rope === 'hk', 'JUMP again in the air: the sticky hand catches the hook');
    let swung = false;
    for (let i = 0; i < 40; i++) { step(w, I({ r: true, j: true })); if (w.s.p.x > 5.5) swung = true; }
    ok(swung && w.s.p.rope === 'hk', 'you swing on it like a yo-yo');
    run(w, I({ j: false }), 1);
    const ev = run(w, I({ j: true }), 1);
    ok(!w.s.p.rope && ev.some(e => e.type === 'letgo'), 'JUMP lets go');
    // Out of range: nothing to catch.
    const w2 = compile(lvl(big, [{ type: 'hook', id: 'hk', x: 25, y: 3 }]));
    let none = true;
    for (let i = 0; i < 40; i++) if (step(w2, I({ j: i < 8 || i >= 14 })).some(e => e.type === 'hand')) none = false;
    ok(none, 'a hook out of range: the second JUMP does nothing');
    // A pull hook reels you in, then JUMP hops you up off it.
    const w3 = compile(lvl(big, [{ type: 'hook', id: 'ph', x: 5, y: 10, pull: true }]));
    for (let i = 0; i < 30 && !w3.s.p.rope; i++) step(w3, I({ j: i < 8 || i >= 14 }));
    run(w3, NO_INPUT, 30);
    const d = Math.hypot(w3.s.p.x + P.W / 2 - 5, w3.s.p.y + P.H / 2 - 10);
    ok(w3.s.p.rope === 'ph' && d < TOYS.HAND_NEAR + 0.05, `a pull hook reels you right up to it (${d.toFixed(2)} tiles away)`);
    const y0 = w3.s.p.y; run(w3, i => I({ j: i === 0 }), 1); const top = peak(w3, NO_INPUT, 40);
    ok(!w3.s.p.rope && y0 + P.H - top > 1.2, `JUMP hops you up off it (${(y0 + P.H - top).toFixed(2)} tiles)`);
}

// 25b. Green hooks beside a ledge (Sticky Hands): they drag you up the wall face, keep an early JUMP,
//      and the hop from hanging clears a ledge just above the hook
{
    const map = Array.from({ length: 16 }, (_, y) => (y === 0 || y === 15) ? '#'.repeat(30)
        : '#' + Array.from({ length: 28 }, (_, i) => (i + 1 >= 12 && i + 1 <= 14 && y >= 9) ? '#' : (y === 14 && i + 1 === 10) ? 'S' : '.').join('') + '#');
    const mk = () => compile(lvl(map, [{ type: 'hook', id: 'ph', x: 11.5, y: 9.3, pull: true }]));
    const fire = w => { for (let i = 0; i < 40 && !w.s.p.rope; i++) step(w, I({ r: true, j: i < 8 || i >= 14 })); return w.s.p.rope === 'ph'; };
    const onTop = w => w.s.p.grounded && Math.abs(feet(w) - 9) < 0.05 && w.s.p.x > 11.3;
    const w = mk(); const caught = fire(w);
    run(w, I({ r: true }), 40);
    const d = Math.hypot(w.s.p.x + P.W / 2 - 11.5, w.s.p.y + P.H / 2 - 9.3);
    ok(caught && w.s.p.rope === 'ph' && d < TOYS.HAND_NEAR + 0.05, `holding ▶ into the wall, a green hook still reels you right up (${d.toFixed(2)} tiles away)`);
    const w2 = mk(); fire(w2);
    let top2 = false; for (let i = 0; i < 120 && !top2; i++) { step(w2, I({ r: true, j: i === 2 })); top2 = onTop(w2); }
    ok(top2, 'JUMP pressed while it is still reeling you in: you hop up onto the ledge when you arrive');
    const w3 = mk(); fire(w3); run(w3, NO_INPUT, 60);
    let top3 = false; for (let i = 0; i < 120 && !top3; i++) { step(w3, I({ r: true, j: i < 3 })); top3 = onTop(w3); }
    ok(top3, 'from a still hang, JUMP + ▶ hops you up onto the ledge');
}

// 26. Rubber duck boats: ride them over the water, they rock on the waves, wobbly ones sink if you stay
{
    const map = FLOOR.map((r, y) => (y >= 7 && y <= 9 ? '#####' + '~'.repeat(20) + '#####' : y === 4 ? '#....S.......................#' : r));
    const dk = { type: 'duck', id: 'dk', x: 5, y: 6.8, w: 2, to: [20, 6.8], period: 480 };
    const w = compile(lvl(map, [dk]));
    run(w, NO_INPUT, 30);
    ok(w.s.p.grounded && w.s.p.ground === 'dk', 'you can stand on a rubber duck');
    const ys = []; run(w, i => { ys.push(ridePos(w, w.L.byId.dk, w.s.t).y); return NO_INPUT; }, 120);
    ok(Math.max(...ys) - Math.min(...ys) > TOYS.DUCK_BOB, `it rocks on the waves (${(Math.max(...ys) - Math.min(...ys)).toFixed(2)} tiles)`);
    run(w, NO_INPUT, 100);
    ok(w.s.p.ground === 'dk' && w.s.p.x > 8 && !w.s.p.wet, `it carries you across the water, dry (x ${w.s.p.x.toFixed(1)})`);
    const w2 = compile(lvl(map, [{ ...dk, sink: true }]));
    let dunked = false;
    let deepest = 0;
    for (let i = 0; i < 300 && !dunked; i++) { step(w2, NO_INPUT); dunked = w2.s.p.wet; deepest = Math.max(deepest, w2.s.sink.dk || 0); }
    ok(dunked && deepest > 0.5, `stay on a wobbly duck and it sinks under you (${deepest.toFixed(2)} tiles down)`);
    const w3 = compile(lvl(map, [{ ...dk, sink: true }]));
    run(w3, NO_INPUT, 60);
    const sunk = w3.s.sink.dk;
    run(w3, i => I({ j: i < 10 }), 30);
    run(w3, NO_INPUT, 60);
    ok(sunk > 0 && !(w3.s.sink.dk >= sunk), `…hop off and it bobs back up (${sunk.toFixed(2)} → ${(w3.s.sink.dk || 0).toFixed(2)})`);
}

// 26b. Over a snappy-fish pond: standing on a duck keeps you out of the fish until it goes under, even as it
//      bobs and sinks, and you can jump up out of a sinking one
{
    const map = FLOOR.map((r, y) => (y >= 7 && y <= 9 ? '#####' + 'F'.repeat(20) + '#####' : y === 6 ? '#....S.......................#' : r));
    const dk = { type: 'duck', id: 'dk', x: 5, y: 7.25, w: 2, to: [20, 7.25], period: 4800, sink: true };
    const w = compile(lvl(map, [dk]));
    const ev = run(w, NO_INPUT, 60);
    ok(!ev.some(e => e.type === 'death') && w.s.p.ground === 'dk' && (w.s.sink.dk || 0) > 0.2, `on a wobbly duck over the fish you're safe while it sinks (${(w.s.sink.dk || 0).toFixed(2)} tiles down after 1 s)`);
    const ev2 = run(w, i => I({ j: i < 12 }), 40);
    ok(!ev2.some(e => e.type === 'death'), '…and you can jump up out of it before it goes under');
    const w2 = compile(lvl(map, [dk]));
    const ev3 = run(w2, NO_INPUT, 240);
    ok(ev3.some(e => e.type === 'death'), 'stay until it goes under and the fish get you');
}


// 27. Warp toy boxes: land on one, pop out of its twin (even upside down, on the ceiling)
{
    const map = FLOOR.map((r, y) => (y === 9 ? '#S.......................#...G' : r)).map(r => r.slice(0, 30));
    const w = compile(lvl(map, [{ type: 'warp', id: 'wa', x: 4, y: 9, to: 'wb' }, { type: 'warp', id: 'wb', x: 27, y: 9, to: 'wa' }]));
    ok(solidAt(w, 4, 9), 'a warp box is a box you can stand on');
    let warped = null;
    for (let i = 0; i < 60 && !warped; i++) warped = step(w, I({ r: i < 12, j: i < 10 })).find(e => e.type === 'warp');
    ok(!!warped && Math.abs(w.s.p.x + P.W / 2 - 27.5) < 0.1 && w.s.p.vy < -5, `land on it and you pop out of its twin (x ${(w.s.p.x + P.W / 2).toFixed(1)})`);
    let again = false;
    for (let i = 0; i < 40; i++) if (step(w, NO_INPUT).some(e => e.type === 'warp')) again = true;
    ok(!again, "landing back on the twin straight away doesn't send you back");
    const w2 = compile(lvl(map, [{ type: 'warp', id: 'wa', x: 4, y: 9, to: 'wc' }, { type: 'warp', id: 'wc', x: 15, y: 1, to: 'wa', g: -1 }]));
    let flipped = false;
    for (let i = 0; i < 60 && !flipped; i++) flipped = step(w2, I({ r: i < 12, j: i < 10 })).some(e => e.type === 'warp');
    run(w2, NO_INPUT, 40);
    ok(flipped && w2.s.p.g === -1 && w2.s.p.grounded, 'a twin on the ceiling: you come out upside down, standing on the ceiling');
}

// 28. ↺ takes you back to the last flag (not a death; coins kept); before any flag there's nowhere to go
{
    const devs = [{ type: 'flag', id: 'f', x: 8, y: 9 }, { type: 'coin', id: 'c', x: 12, y: 9 }];
    const w = compile(lvl(FLOOR, devs));
    ok(toFlag(w) === null, 'before the first flag: nowhere to go back to (the game restarts instead)');
    run(w, I({ r: true }), 120);
    const x = w.s.p.x;
    ok(w.s.check === 0 && coinCount(w.s) === 1 && x > 13, `ran past the flag and took the coin (x ${x.toFixed(1)})`);
    const ev = toFlag(w);
    ok(ev?.[0]?.type === 'retry' && Math.abs(w.s.p.x + P.W / 2 - 8.5) < 0.01 && w.s.p.grounded, 'back at the flag, standing');
    ok(w.s.deaths === 0 && coinCount(w.s) === 1 && w.s.check === 0, "coins kept, and it isn't counted as a fall");
}

// 29. The checker's traps layer: a pit you can't get out of is an error; spikes in it fix it
{
    const map = FLOOR.map((r, y) => (y >= 6 && y <= 9 ? '#S..........#....#..........G#' : r));
    const tape = [[2, 30]];
    const r = lintTraps(lvl(map), [tape]);
    ok(r.errors.length === 1 && r.errors[0].includes('x 13–16'), `a 4-tall pit with no way out is caught (${r.errors.length} error)`);
    const spiked = map.map((row, y) => (y === 9 ? '#S..........#^^^^#..........G#' : row));
    ok(lintTraps(lvl(spiked), [tape]).errors.length === 0, 'spikes in the pit (back to the flag) make it fine');
    const low = map.map((row, y) => (y < 8 ? FLOOR[y] : row));
    ok(lintTraps(lvl(low), [tape]).errors.length === 0, 'a pit you can jump out of is fine');
}

// 16. The same inputs give the same frames
{
    const tape = i => I({ r: i % 50 < 35, j: i % 40 < 12, l: i % 97 > 80 });
    const devs = [{ type: 'mover', id: 'm', x: 10, y: 6, w: 2, to: [16, 4], period: 200 }, { type: 'seesaw', id: 's', x: 20, y: 8, half: 3 }, { type: 'fan', x: 14, y: 2, w: 3, h: 7, ax: 20, ay: -50 },
        { type: 'bumper', id: 'pb', x: 24, y: 7, r: 0.6 }, { type: 'bubble', id: 'bb', x: 6, y: 6 }, { type: 'train', id: 'tt', w: 2, speed: 3, path: [[3, 4], [12, 4], [12, 2]] }];
    const map = FLOOR.map((r, y) => (y === 10 ? '#####RRR####BBB###############' : r));
    const a = compile(lvl(map, devs)), b = compile(lvl(map, devs));
    run(a, tape, 900); run(b, tape, 900);
    ok(hashState(a) === hashState(b) && a.s.p.x === b.s.p.x && a.s.p.y === b.s.p.y, 'replaying the same inputs lands in exactly the same place');
}

// ── Round 5 ──
const box = (Wd, Hh, fill = () => '.') => Array.from({ length: Hh }, (_, y) => (y === 0 || y === Hh - 1) ? '#'.repeat(Wd)
    : '#' + Array.from({ length: Wd - 2 }, (_, i) => fill(i + 1, y)).join('') + '#');

// 27. Playground slides: you can't stop on one, it speeds you past a run, and flings you off its end (up, with a lip)
{
    const map = box(40, 12, (x, y) => (x <= 5 && y >= 4) ? '#' : (x === 2 && y === 3) ? 'S' : '.');
    const sl = { type: 'slide', id: 'sl', x: 6, y: 4, to: [16, 10] };
    const w = compile(lvl(map, [sl]));
    let on = false, top = 0;
    for (let i = 0; i < 120; i++) { step(w, I({ r: true })); if (w.s.p.grounded && w.s.p.ground === 'sl') { on = true; top = Math.max(top, w.s.p.vx); } }
    ok(on && top > P.RUN + 2, `walk onto a slide and it speeds you past a run (${top.toFixed(1)} tiles/s)`);
    const w2 = compile(lvl(map, [sl]));
    for (let i = 0; i < 120 && w2.s.p.ground !== 'sl'; i++) step(w2, I({ r: true }));
    let x0 = null, moved = 0;
    for (let i = 0; i < 40; i++) { step(w2, I({ l: true })); if (w2.s.p.ground === 'sl') { x0 ??= w2.s.p.x; moved = w2.s.p.x - x0; } }
    ok(moved > 1, `holding ◀ you still slide down it (${moved.toFixed(1)} tiles)`);
    const w3 = compile(lvl(map, [{ ...sl, lip: 1 }]));
    let whee = null;
    for (let i = 0; i < 150 && !whee; i++) { const ev = step(w3, I({ r: true })); if (ev.some(e => e.type === 'whee')) whee = { vy: w3.s.p.vy, vx: w3.s.p.vx }; }
    ok(!!whee && whee.vy < -3 && whee.vx > P.RUN, `a slide with a lip flicks you up as you fly off it (vx ${whee?.vx.toFixed(1)}, vy ${whee?.vy.toFixed(1)})`);
}

// 28. Marble tubes: in at the mouth, along the tube (uphill too), out of the far end the way it points
{
    const map = box(40, 12, (x, y) => (y >= 10 ? '#' : (x >= 20 && x <= 30 && y >= 7) ? '#' : (x === 2 && y === 9) ? 'S' : '.'));
    const tb = { type: 'tube', id: 'tb', path: [[6, 9.5], [10, 9.5], [10, 2.5], [14, 2.5]] };
    const w = compile(lvl(map, [tb]));
    let inside = false, highest = 99, out = null;
    for (let i = 0; i < 200 && !out; i++) {
        const ev = step(w, I({ r: true }));
        if (ev.some(e => e.type === 'tube_in')) inside = true;
        if (w.s.p.tube) highest = Math.min(highest, w.s.p.y);
        if (ev.some(e => e.type === 'tube_out')) out = { vx: w.s.p.vx, vy: w.s.p.vy };
    }
    ok(inside && highest < 3, `walk into a tube's mouth and it carries you up inside it (to y ${highest.toFixed(1)})`);
    ok(!!out && Math.abs(out.vx - TOYS.TUBE_OUT) < 0.01 && Math.abs(out.vy) < 0.01, `…and shoots you out of its far end the way it points (${out?.vx.toFixed(1)}, ${out?.vy.toFixed(1)})`);
    run(w, I({ r: true }), 90);
    ok(w.s.p.grounded && w.s.p.y < 7 && w.s.p.x > 20, `you land on the high ledge it points at (x ${w.s.p.x.toFixed(1)}, y ${w.s.p.y.toFixed(1)})`);
    const w2 = compile(lvl(map.map((r, y) => (y === 9 ? r.slice(0, 7) + '^^^' + r.slice(10) : r)), [tb]));
    let deaths = 0; for (let i = 0; i < 200; i++) deaths += step(w2, I({ r: true })).filter(e => e.type === 'death').length;
    ok(deaths === 0, 'nothing hurts you inside a tube (it runs right over spikes)');
}

// 29. A toy Ferris wheel: stand on a seat at the bottom and it carries you round to the top, upright
{
    const map = box(30, 18, (x, y) => (y === 16 ? '#' : '.'));
    map[15] = map[15].slice(0, 2) + 'S' + map[15].slice(3);
    const wh = { type: 'wheel', id: 'wh', x: 15, y: 8, r: 5, seats: 4, w: 2, period: 480 };
    const w = compile(lvl(map, [wh]));
    const seats = w.L.dev.mover.filter(m => m.seat === 'wh');
    ok(seats.length === 4, `a wheel has its seats (${seats.length})`);
    // Wait for a seat at the bottom, stand on it.
    let seat = null;
    for (let i = 0; i < 480 && !seat; i++) { step(w, NO_INPUT); seat = seats.find(m => moverPos(m, w.s.t).y > 12.95); }
    const at = moverPos(seat, w.s.t);
    Object.assign(w.s.p, { x: at.x + seat.w / 2 - P.W / 2, y: at.y - P.H, vx: 0, vy: 0, grounded: true, ground: seat.id });
    const y0 = w.s.p.y;
    let still = true; for (let i = 0; i < 240; i++) { step(w, NO_INPUT); if (w.s.p.ground !== seat.id) still = false; }
    ok(still && y0 - w.s.p.y > 9, `ride a seat half a turn: up ${(y0 - w.s.p.y).toFixed(1)} tiles, still on it`);
    let stayed = true; for (let i = 0; i < 90; i++) { step(w, I({ r: true })); if (w.s.p.ground !== seat.id) stayed = false; }
    ok(stayed, 'holding ▶ on a seat you stay in it (it has sides): you only get off by jumping');
    let off = false; for (let i = 0; i < 40 && !off; i++) { step(w, I({ r: true, j: i < 12 })); if (!w.s.p.grounded) off = true; }
    ok(off, '…and JUMP gets you out');
    const xs = []; for (let i = 0; i < 480; i++) xs.push(moverPos(seat, i).x + seat.w / 2);
    ok(Math.abs(Math.max(...xs) - 20) < 0.05 && Math.abs(Math.min(...xs) - 10) < 0.05, 'the seats go round the whole circle');
}

// 30. Swinging hammers: walk into the swing and it bonks you back and up (never to the flag by itself)
{
    const hm = { type: 'hammer', id: 'hm', x: 15, y: 3.5, len: 5.5, amp: 1.1, period: 150 };
    const w = compile(lvl(FLOOR, [hm]));
    let bonk = null, deaths = 0;
    for (let i = 0; i < 400 && !bonk; i++) { const ev = step(w, I({ r: true })); deaths += ev.filter(e => e.type === 'death').length; if (ev.some(e => e.type === 'bonk')) bonk = { vx: w.s.p.vx, vy: w.s.p.vy, x: w.s.p.x }; }
    ok(!!bonk && Math.abs(bonk.vx) === TOYS.HAMMER_BONK && bonk.vy < 0 && deaths === 0, `walk into a swinging hammer: BONK (${bonk?.vx}, ${bonk?.vy?.toFixed(1)}), no fall`);
    const lo = hammerAt(hm, 0), hi = hammerAt(hm, 75);
    ok(Math.abs(lo.y - 9) < 0.1 || Math.abs(hammerAt(hm, 37).y - 9) < 0.1 || Math.abs(hammerAt(hm, 113).y - 9) < 0.15, 'it swings through the bottom, a head-height above the floor');
    ok(Math.abs(Math.abs(lo.a) - 1.1) < 1e-9 && Math.abs(Math.abs(hi.a) - 1.1) < 1e-9 && Math.sign(lo.a) !== Math.sign(hi.a), 'and out to its full swing, both ways');
}

// Jungle vines (bonus): a real rope. Hold JUMP to hang on, let go to fly; pump in rhythm; slack; snap; rails
{
    const Wd = 60, Hd = 30, map = [];
    for (let y = 0; y < Hd; y++) { let r = ''; for (let x = 0; x < Wd; x++) r += (y === 0 || y === Hd - 1 || x === 0 || x === Wd - 1) ? '#' : '.'; map.push(r); }
    map[Hd - 2] = '#S' + map[Hd - 2].slice(2);
    const AX = 30, AY = 3;
    const hang = (devs, id, len, deg, extra = {}) => {
        const w = compile(lvl(map, devs)), a = deg * Math.PI / 180;
        Object.assign(w.s.p, { x: AX + Math.sin(a) * len - P.W / 2, y: AY + Math.cos(a) * len - P.H / 2, vx: 0, vy: 0, grounded: false, rope: id, ropeR: len, vt: 0, ...extra });
        return w;
    };
    const ang = w => Math.abs(Math.atan2(w.s.p.x + P.W / 2 - AX, w.s.p.y + P.H / 2 - AY) * 180 / Math.PI);
    const V = [{ type: 'vine', id: 'v', x: AX, y: AY, len: 9 }];
    // passing a vine without holding JUMP: you fly straight past it; holding JUMP: you catch it
    const fly = held => { const w = compile(lvl(map, V)); Object.assign(w.s.p, { x: AX - 3, y: 8, vx: 8, vy: 0, grounded: false }); let got = false; for (let i = 0; i < 40; i++) { step(w, I({ j: held })); if (w.s.p.rope) { got = true; break; } } return { got, w }; };
    ok(!fly(false).got, 'flying past a vine without holding JUMP: you sail past it');
    const c = fly(true);
    ok(c.got && c.w.s.p.ropeR < 9 && c.w.s.p.ropeR > SWING.VINE_TOP, `holding JUMP catches it, partway up (${c.w.s.p.ropeR.toFixed(2)} of 9 tiles)`);
    const sp0 = 8, sp1 = Math.hypot(c.w.s.p.vx, c.w.s.p.vy);
    ok(sp1 < sp0 * 0.85, `the jolt of catching costs speed (${sp0} → ${sp1.toFixed(1)})`);
    // let go of JUMP: you fly with the swing
    { const w = hang(V, 'v', 9, 50); let f = 0; for (; f < 200 && !(w.s.p.vx > 6); f++) step(w, I({ j: true }));
      const vx = w.s.p.vx, ev = run(w, I({ j: false }), 1);
      ok(ev.some(e => e.type === 'fling') && !w.s.p.rope && w.s.p.vx >= vx * SWING.VINE_FLING - 0.01, `letting go of JUMP flings you on (vx ${vx.toFixed(1)} → ${w.s.p.vx.toFixed(1)})`); }
    // a free swing keeps most of its energy
    { const w = hang(V, 'v', 9, 80); let top = 0; run(w, I({ j: true }), 120); for (let i = 0; i < 120; i++) { step(w, I({ j: true })); top = Math.max(top, ang(w)); }
      ok(w.s.p.rope === 'v' && top > 55 && top < 80, `left alone, a swing slowly dies out (80° → ${top.toFixed(0)}° after 3 s)`); }
    // pumping the way you swing builds it; just holding ▶ doesn't
    { const w = hang(V, 'v', 9, 5); let top = 0; for (let i = 0; i < 360; i++) { step(w, I({ j: true, r: w.s.p.vx > 0, l: w.s.p.vx <= 0 })); if (i > 300) top = Math.max(top, ang(w)); }
      const w2 = hang(V, 'v', 9, 5); let top2 = 0; for (let i = 0; i < 360; i++) { step(w2, I({ j: true, r: true })); top2 = Math.max(top2, ang(w2)); }
      ok(top > 70 && top2 < 30, `pumping in rhythm builds a big swing (${top.toFixed(0)}° in 6 s); holding ▶ only rocks you (${top2.toFixed(0)}°)`); }
    // a short vine pumped over the top goes slack (you fly free) and snaps tight again
    { const V5 = [{ type: 'vine', id: 'v', x: AX, y: AY + 6, len: 5 }];
      const w = compile(lvl(map, V5)); Object.assign(w.s.p, { x: AX - P.W / 2, y: AY + 6 + 5 - P.H / 2, vx: 0, vy: 0, grounded: false, rope: 'v', ropeR: 5, vt: 0 });
      let slack = 0, tight = 0;
      for (let i = 0; i < 600 && w.s.p.rope; i++) { step(w, I({ j: true, r: w.s.p.vx > 0, l: w.s.p.vx <= 0 })); const d = Math.hypot(w.s.p.x + P.W / 2 - AX, w.s.p.y + P.H / 2 - (AY + 6)); if (d < w.s.p.ropeR - 0.1) slack++; else if (slack) tight++; }
      ok(slack > 0 && tight > 0, `pumped over the top, the rope goes slack (${slack} frames) and snaps tight again`); }
    // a breakaway vine gives way, and grows back
    { const VS = [{ type: 'vine', id: 'fr', x: AX, y: AY, len: 9, snap: 60 }];
      const w = hang(VS, 'fr', 9, 30); const ev = run(w, I({ j: true }), 61);
      ok(ev.some(e => e.type === 'snap') && !w.s.p.rope && w.s.snapped.fr > 0, 'a frayed vine snaps after its time, and you fall');
      run(w, NO_INPUT, SWING.VINE_GROW + 1);
      ok(!w.s.snapped.fr, 'and it grows back'); }
    // a vine on a rail carries you along
    { const VR = [{ type: 'vine', id: 'rv', x: AX - 6, y: AY, len: 9, to: [AX + 6, AY], period: 240 }];
      const w = compile(lvl(map, VR)); Object.assign(w.s.p, { x: AX - 6 - P.W / 2, y: AY + 9 - P.H / 2, vx: 0, vy: 0, grounded: false, rope: 'rv', ropeR: 9, vt: 0 });
      const x0 = w.s.p.x; run(w, I({ j: true }), 120);
      ok(w.s.p.rope === 'rv' && w.s.p.x - x0 > 6, `a vine on a rail carries you along (${(w.s.p.x - x0).toFixed(1)} tiles in 2 s)`); }
    // you can't catch the same vine straight back, but the next one catches at once
    { const VV = [{ type: 'vine', id: 'v1', x: 20, y: AY, len: 9 }, { type: 'vine', id: 'v2', x: 34, y: AY, len: 9 }];
      const w2 = compile(lvl(map, VV)); Object.assign(w2.s.p, { x: 20 - P.W / 2, y: 8, lastVine: 'v1', vineCool: 10, grounded: false }); step(w2, I({ j: true }));
      ok(!w2.s.p.rope, 'a vine you just let go of won\'t catch you again straight away');
      const w3 = compile(lvl(map, VV)); Object.assign(w3.s.p, { x: 34 - P.W / 2, y: 8, lastVine: 'v1', vineCool: 10, grounded: false }); step(w3, I({ j: true }));
      ok(w3.s.p.rope === 'v2' && hashState(w3).includes('rv2:'), 'but the next vine catches you straight away (and the solver keys where you hang)'); }
    // caught right by its peg, you still hold on VINE_SHORT down: slack until you drop to it
    { const VV = [{ type: 'vine', id: 'v2', x: 34, y: AY, len: 9 }];
      const w = compile(lvl(map, VV)); Object.assign(w.s.p, { x: 34 - P.W / 2, y: AY + 2 - P.H / 2, vx: 0, vy: 0, grounded: false }); step(w, I({ j: true }));
      ok(w.s.p.rope === 'v2' && Math.abs(w.s.p.ropeR - SWING.VINE_SHORT) < 1e-9, `caught by its peg, you hold on ${SWING.VINE_SHORT} tiles down (${w.s.p.ropeR?.toFixed(2)})`); }
}

// ── Bonus: the Happy Wheels pieces ──
{
    // A timed shutter: a wall with a window that's open only part of each period.
    const map = FLOOR.map((r, y) => (y >= 1 && y <= 6 ? r.slice(0, 10) + '#' + r.slice(11) : r));
    const G = [{ type: 'gate', id: 'sh', x: 10, y: 7, w: 1, h: 3, period: 120, open: 40 }];
    const w = compile(lvl(map, G));
    ok(gateLeft(w, G[0]) > 0 && !solidAt(w, 10, 8), 'a timed shutter starts open (its window is clear)');
    run(w, NO_INPUT, 45);
    ok(gateLeft(w, w.L.byId.sh) === 0 && solidAt(w, 10, 8), 'and shuts once its open time is up');
    const w2 = compile(lvl(map, G)); run(w2, NO_INPUT, 45); run(w2, I({ r: true }), 60);
    ok(w2.s.p.x < 10, `you can't run through it shut (stopped at ${w2.s.p.x.toFixed(1)})`);
    const w3 = compile(lvl(map, G)); Object.assign(w3.s.p, { x: 7 }); run(w3, I({ r: true }), 50);
    ok(w3.s.p.x > 11, 'but run through while it\'s open and you\'re past');
}
{
    // A falling spike: pass under it and it shakes, then drops; stand still under it and it's back to the flag.
    const D = [{ type: 'dropper', id: 'dp', x: 6, y: 2 }, { type: 'flag', x: 2, y: 9 }];
    const w = compile(lvl(FLOOR, D)); run(w, I({ r: true }), 40); const ev = run(w, I({ r: false }), 20);
    const stood = compile(lvl(FLOOR, D)); Object.assign(stood.s.p, { x: 6.15 }); const ev2 = run(stood, NO_INPUT, 90);
    ok(ev2.some(e => e.type === 'shake') && ev2.some(e => e.type === 'death' && e.why === 'spikes'), 'stand under a falling spike and it shakes, drops, and it\'s back to the flag');
    const runner = compile(lvl(FLOOR, D)); const ev3 = run(runner, I({ r: true }), 120);
    ok(ev3.some(e => e.type === 'shake') && ev3.some(e => e.type === 'crash') && !ev3.some(e => e.type === 'death'), 'keep running and it misses you, breaking on the floor');
    run(runner, NO_INPUT, TOYS.DROP_BACK + 5);
    ok(!runner.s.drops.dp && !ev.some(e => e.type === 'death'), 'and it grows back on the ceiling');
}
{
    // A crusher slams down and lifts; touching it is back to the flag.
    const C = [{ type: 'crusher', id: 'cr', x: 8, y: 1, w: 2, h: 2, to: [8, 8], period: 180 }];
    const w = compile(lvl(FLOOR, C));
    const at0 = crusherAt(C[0], 0), atS = crusherAt(w.L.byId.cr, 180 - 30 - 60 + 5);
    ok(at0.y === 1 && atS.y === 8, `a crusher waits up, then slams all the way down (y ${at0.y} → ${atS.y})`);
    Object.assign(w.s.p, { x: 8.6 }); const ev = run(w, NO_INPUT, 180);
    ok(ev.some(e => e.type === 'death' && e.why === 'crush'), 'standing under it: crushed, back to the start');
}
{
    // A dart shooter fires along its line till a wall; a dart that touches you is back to the flag.
    const map = FLOOR.map((r, y) => (y === 9 ? '#S........................#.G#' : r));
    const SH = [{ type: 'shooter', id: 'sh', x: 1, y: 8, dir: 'r', period: 60 }];
    const w = compile(lvl(map, SH)), sh = w.L.byId.sh;
    ok(Math.abs(sh._range - (27 - TOYS.DART_LEN)) < 1e-9 && dartsAt(sh, 0).length >= 1, `darts fly to the wall (${sh._range.toFixed(1)} tiles)`);
    Object.assign(w.s.p, { x: 12, y: 8 + 0.5 - P.H / 2, grounded: false }); w.s.p.vy = 0;
    const lw = compile(lvl(map, SH)); Object.assign(lw.s.p, { x: 12 }); const ev = run(lw, I({ j: true }), 200);
    const w2 = compile(lvl(map, SH)); Object.assign(w2.s.p, { x: 12 }); const ev2 = run(w2, NO_INPUT, 200);
    ok(!ev2.some(e => e.type === 'death'), 'a dart at head height flies over you crouched on the floor... standing still is safe');
    ok(ev.some(e => e.type === 'death' && e.why === 'dart'), 'but jump into its line and you\'re hit');
}
{
    // A landmine blows you up high, and rearms.
    const M = [{ type: 'mine', id: 'm', x: 6, y: 9 }];
    const w = compile(lvl(FLOOR, M)); run(w, NO_INPUT, 3);
    const ground = feet(w); let ev = []; let top = ground;
    for (let i = 0; i < 90; i++) { ev.push(...step(w, I({ r: i < 40 }))); top = Math.min(top, feet(w)); }
    ok(ev.some(e => e.type === 'boom') && ground - top > 5, `a landmine blows you ${(ground - top).toFixed(1)} tiles up`);
    ok('m' in w.s.fired && hashState(w).includes(',mm:'), 'and is spent for a while (the solver keys it)');
}
{
    // A boost pad fires you along fast, and the floor only slows you gently.
    const B = [{ type: 'boost', id: 'b', x: 4, y: 9, dir: 1 }];
    const w = compile(lvl(FLOOR, B)); const ev = run(w, I({ r: true }), 30);
    ok(ev.some(e => e.type === 'boost') && w.s.p.vx > P.RUN * 1.8, `a boost pad fires you along (${w.s.p.vx.toFixed(1)} tiles/s, a run is ${P.RUN})`);
    const w2 = compile(lvl(FLOOR, B)); for (let i = 0; i < 200 && w2.s.p.x < 6.3; i++) step(w2, I({ r: true })); const v0 = w2.s.p.vx; run(w2, I({ l: true }), 12);
    ok(w2.s.p.vx < v0 - 8, 'push against it and you brake hard');
}

// ── Bonus round 3: saws, wrecking balls, the spike chase, glass, barrels ──
{
    // A buzzsaw: touch it and you're back to the flag; one on a rail slides along it.
    const w = compile(lvl(FLOOR, [{ type: 'saw', id: 's', x: 8, y: 9.4 }])); const ev = run(w, I({ r: true }), 90);
    ok(ev.some(e => e.type === 'death' && e.why === 'saw'), 'running into a buzzsaw sends you back');
    const v = { type: 'saw', id: 's2', x: 4, y: 5, to: [12, 5], period: 120 };
    ok(sawAt(v, 0).x === 4 && Math.abs(sawAt(v, 60).x - 12) < 1e-9, 'a saw on a rail slides to its far end and back');
}
{
    // A wrecking ball knocks you flying the way it swings, and never kills by itself.
    const B = [{ type: 'ball', id: 'wb', x: 10, y: 1, len: 7.6, amp: 0.7, period: 120 }];
    const w = compile(lvl(FLOOR, B)); Object.assign(w.s.p, { x: 9.65 });
    let ev = [], vmax = 0;
    for (let i = 0; i < 130; i++) { ev.push(...step(w, NO_INPUT)); vmax = Math.max(vmax, Math.abs(w.s.p.vx)); }
    ok(ev.some(e => e.type === 'wham') && vmax >= TOYS.BALL_BONK - 1, `a wrecking ball knocks you flying (${vmax.toFixed(1)} tiles/s)`);
    ok(!ev.some(e => e.type === 'death'), 'and doesn\'t send you back by itself');
}
{
    // The spike chase: step in and, after a moment, spikes sweep after you. Stand still and they get you;
    // run and they don't; back to the flag and they wait again.
    const C = [{ type: 'chase', id: 'ch', x: 1, y: 1, w: 28, h: 9, dir: 'r', delay: 30 }];
    const w = compile(lvl(FLOOR, C)); const ev = run(w, NO_INPUT, 150);
    ok(ev.some(e => e.type === 'chase') && ev.some(e => e.type === 'death' && e.why === 'chase'), 'stand still and the spike chase catches you');
    ok(!chaseBox(w, C[0]) || Object.keys(w.s.chase).length <= 1, 'back to the flag, it starts again from the beginning');
    const w2 = compile(lvl(FLOOR, C)); const ev2 = run(w2, I({ r: true }), 230);
    ok(!ev2.some(e => e.type === 'death'), 'run and it never catches you (a run beats its creep)');
    ok(/,Cch:-?\d+/.test(hashState(w2)), 'the solver keys how far ahead of it you are');
}
{
    // Glass: a jump lands on it fine; a big drop smashes it and you fall through; it comes back.
    const map = FLOOR.map((r, y) => y === 5 ? '#.S..........................#'.slice(0, 30) : y === 9 ? '#............................G'.slice(0, 29) + '#' : r);
    const G = [{ type: 'glass', id: 'gl', x: 1, y: 6, w: 28, h: 1 }];
    const w = compile(lvl(map, G)); run(w, NO_INPUT, 5);
    const ev = run(w, i => I({ j: i < 30 }), 90);
    ok(!ev.some(e => e.type === 'smash') && glassUp(w, G[0]) && feet(w) <= 6.01, 'a jump lands on glass and it holds');
    const w2 = compile(lvl(map, G)); Object.assign(w2.s.p, { y: 1, grounded: false }); const ev2 = run(w2, NO_INPUT, 60);
    ok(ev2.some(e => e.type === 'smash') && feet(w2) > 9, `a big drop smashes it and you crash through (feet at ${feet(w2).toFixed(1)})`);
    run(w2, NO_INPUT, TOYS.GLASS_BACK + 5);
    ok(glassUp(w2, G[0]) && solidAt(w2, 5, 6), 'and the pane comes back');
    // Side-on: a boost pad smashes you through a glass wall.
    const W = [{ type: 'boost', id: 'b', x: 4, y: 9, dir: 1 }, { type: 'glass', id: 'gw', x: 12, y: 7, w: 1, h: 3 }];
    const w3 = compile(lvl(FLOOR, W)); const ev3 = run(w3, I({ r: true }), 90);
    ok(ev3.some(e => e.type === 'smash') && w3.s.p.x > 13, 'a boost smashes you through a glass wall');
    const w4 = compile(lvl(FLOOR, [{ type: 'glass', id: 'gw', x: 12, y: 7, w: 1, h: 3 }])); run(w4, I({ r: true }), 90);
    ok(w4.s.p.x < 12 && glassUp(w4, { id: 'gw' }), 'running into it just stops you');
}
{
    // Barrels: touch one and KABOOM, you fly; it sets off a barrel next to it, smashes glass, and a dart sets one off.
    const B = [{ type: 'barrel', id: 'b1', x: 6, y: 9 }, { type: 'barrel', id: 'b2', x: 8, y: 9 }, { type: 'glass', id: 'gl', x: 9, y: 6, w: 1, h: 2 }];
    const w = compile(lvl(FLOOR, B)); run(w, NO_INPUT, 3);
    const ground = feet(w); let ev = [], top = ground;
    for (let i = 0; i < 120; i++) { ev.push(...step(w, I({ r: !ev.some(e => e.type === 'kaboom') }))); top = Math.min(top, feet(w)); }
    ok(ev.some(e => e.type === 'kaboom' && e.id === 'b1') && ground - top > 2.5, `a barrel blows you ${(ground - top).toFixed(1)} tiles up`);
    ok(ev.some(e => e.type === 'kaboom' && e.id === 'b2'), 'and sets off the barrel next to it');
    ok(ev.some(e => e.type === 'smash'), 'and smashes the glass near it');
    ok(!barrelUp(w, B[0]) && !ev.some(e => e.type === 'death'), 'it\'s gone for a while (a blast alone never sends you back)');
    const w2 = compile(lvl(FLOOR, [{ type: 'barrel', id: 'b', x: 14, y: 9 }, { type: 'shooter', id: 'sh', x: 28, y: 9, dir: 'l', period: 200 }]));
    Object.assign(w2.s.p, { x: 2 }); const ev2 = run(w2, NO_INPUT, 250);
    ok(ev2.some(e => e.type === 'kaboom'), 'a dart sets a barrel off');
}

// ── The Puzzle Wing: levers, plates, colour doors, keys and locks, crates ──
{
    const lever = (o = {}) => ({ type: 'lever', id: 'lv', x: 5, y: 9, color: 'red', ...o });
    const door = (o = {}) => ({ type: 'door', id: 'dr', x: 10, y: 6, w: 1, h: 4, color: 'red', ...o });
    // A lever: run through it ▶ and it's on (its doors open), back through ◀ and it's off (they shut).
    const w = compile(lvl(FLOOR, [lever(), door()]));
    ok(solidAt(w, 10, 9), 'a red door is shut while nothing red is on');
    let ev = run(w, I({ r: true }), 100);
    ok(ev.some(e => e.type === 'lever' && e.on) && w.s.p.x > 11, `run through a lever ▶: on, and its door opens (you're at ${w.s.p.x.toFixed(1)})`);
    ev = run(w, I({ l: true }), 90);
    ok(ev.some(e => e.type === 'lever' && !e.on) && solidAt(w, 10, 9), 'back through it ◀: off, the door shuts');
    const w1 = compile(lvl(FLOOR, [lever({ once: true }), door()]));
    run(w1, I({ r: true }), 100); run(w1, I({ l: true }), 120);
    ok(!solidAt(w1, 10, 9), 'a once lever stays on');
    // A shut: true door is the other way round: open until its colour comes on.
    const w2 = compile(lvl(FLOOR, [lever(), door({ shut: true })]));
    ok(!solidAt(w2, 10, 9), 'a shut door is open while its colour is off…');
    run(w2, I({ r: true }), 50);
    ok(solidAt(w2, 10, 8), '…and shuts when it comes on');
    // A door that shuts around you lets you out.
    const w3 = compile(lvl(FLOOR, [{ type: 'plate', id: 'pl', x: 9, y: 9, color: 'blue' }, door({ color: 'blue', shut: true, x: 9, y: 6 })]));
    Object.assign(w3.s.p, { x: 8.2 }); run(w3, I({ r: true }), 40);
    ok(w3.s.p.x > 10, 'a door that shuts around you lets you walk out');
}
{
    // A pressure plate: on while you stand on it.
    const D = [{ type: 'plate', id: 'pl', x: 5, y: 9, color: 'blue' }, { type: 'door', id: 'dr', x: 10, y: 6, w: 1, h: 4, color: 'blue' }];
    const w = compile(lvl(FLOOR, D));
    Object.assign(w.s.p, { x: 5.15 }); let ev = run(w, NO_INPUT, 3);
    ok(ev.some(e => e.type === 'plate') && !solidAt(w, 10, 9), 'stand on a plate: its door opens');
    ev = run(w, I({ l: true }), 20);
    ok(ev.some(e => e.type === 'unplate') && solidAt(w, 10, 9), 'step off: it shuts');
}
{
    // Keys and locks: a locked box stops you; take a key and walk into it, it opens for good.
    const D = [{ type: 'key', id: 'k', x: 12, y: 9 }, { type: 'lock', id: 'lk', x: 6, y: 7, w: 1, h: 3 }];
    const w = compile(lvl(FLOOR, D));
    run(w, I({ r: true }), 50);
    ok(w.s.p.x < 6 && keysHeld(w, 3) === 0, 'a locked box stops you without a key');
    const w2 = compile(lvl(FLOOR, D));
    Object.assign(w2.s.p, { x: 14 });
    let ev = run(w2, I({ l: true }), 120);
    ok(ev.some(e => e.type === 'key') && ev.some(e => e.type === 'unlock') && w2.s.p.x < 5 && keysHeld(w2, 3) === 0, 'take the key, walk into the lock: it opens and the key is used');
    const w3 = compile(lvl(FLOOR, [...D.map(d => ({ ...d, color: 'green' })), { type: 'key', id: 'k2', x: 13, y: 9, color: 'red' }]));
    Object.assign(w3.s.p, { x: 14.5 }); run(w3, I({ l: true }), 120);
    ok(keysHeld(w3, 0) === 1 && w3.s.p.x < 5, 'a key only opens a lock of its colour');
    const w4 = compile(lvl(FLOOR, [{ type: 'key', id: 'k', x: 2, y: 9 }, { type: 'lock', id: 'lk', x: 5, y: 9, w: 2, h: 1 }]));
    Object.assign(w4.s.p, { x: 5.6, y: 8 - P.H }); run(w4, NO_INPUT, 2); w4.s.pz.kt = 1; run(w4, NO_INPUT, 30);
    ok(!lockOpen(w4, w4.L.byId.lk) && w4.s.p.grounded, 'standing on a locked box (with a key) leaves it shut: it\'s a step');
}
{
    // Crates: lean on one and it slides a tile at a time; you follow it.
    const w = compile(lvl(FLOOR, [{ type: 'crate', id: 'c', x: 5, y: 9 }]));
    ok(solidAt(w, 5, 9), 'a crate is solid');
    run(w, I({ r: true }), 120);
    const st = w.s.pz.cr.c;
    ok(st.x >= 11 && w.s.p.x > st.x - 1.2, `hold ▶ against a crate and it slides along (to x ${st.x}), you right behind it`);
    const w2 = compile(lvl(FLOOR, [{ type: 'crate', id: 'c', x: 5, y: 9 }]));
    run(w2, I({ r: true }), 12);
    ok(w2.s.pz.cr.c.x === 5 && !w2.s.pz.cr.c.n, 'a bump doesn\'t move it (you have to lean on it)');
    // Stand on a crate: it's a step up.
    const w3 = compile(lvl(FLOOR, [{ type: 'crate', id: 'c', x: 3, y: 9 }]));
    Object.assign(w3.s.p, { x: 3.15, y: 8 - P.H }); run(w3, NO_INPUT, 20);
    ok(w3.s.p.grounded && Math.abs(feet(w3) - 9) < 0.01, 'you can stand on a crate');
    // A crate on a plate holds it down.
    const w4 = compile(lvl(FLOOR, [{ type: 'crate', id: 'c', x: 4, y: 9 }, { type: 'plate', id: 'pl', x: 6, y: 9, color: 'green' }, { type: 'door', id: 'dr', x: 14, y: 6, w: 1, h: 4, color: 'green' }]));
    for (let i = 0; i < 200 && w4.s.pz.cr.c.x + w4.s.pz.cr.c.mx < 6; i++) step(w4, I({ r: true }));
    run(w4, I({ l: true }), 40);
    ok(w4.s.pz.cr.c.x === 6 && !solidAt(w4, 14, 9), 'a crate on a plate holds its door open after you walk away');
}
{
    // Crates fall off ledges, stack, ride belts, go home from spikes, and smash glass from a height.
    const M = [
        '##############################',
        '#............................#',
        '#............................#',
        '#............................#',
        '#............................#',
        '#S.......#...................#',
        '#######..#...................#',
        '#........#...................#',
        '#........#.........>>>>>.....#',
        '#.......^#...................#',
        '##############################',
    ];
    const PIT = [
        '##########',
        '#........#',
        '#S.......#',
        '#####....#',
        '#####....#',
        '#####....#',
        '#####....#',
        '#####....#',
        '#####^...#',
        '##########',
    ];
    const w2 = compile(lvl(PIT, [{ type: 'crate', id: 'c', x: 4, y: 2 }, { type: 'glass', id: 'gl', x: 5, y: 7, w: 1, h: 1 }]));
    let ev = run(w2, () => I({ r: w2.s.pz.cr.c.x + w2.s.pz.cr.c.mx <= 4 }), 120);
    ok(ev.some(e => e.type === 'smash'), 'a crate pushed off a ledge 3+ tiles above glass smashes it');
    ok(ev.some(e => e.type === 'poof') && w2.s.pz.cr.c.x === 4 && w2.s.pz.cr.c.y === 2 && !w2.s.deaths, '…and lost in the spikes under it, it goes back home');
    const w4 = compile(lvl(M, [{ type: 'crate', id: 'c', x: 20, y: 6 }]));
    run(w4, NO_INPUT, 200);
    ok(w4.s.pz.cr.c.x === 24 && w4.s.pz.cr.c.y === 9, `a crate drops onto a belt and rides it off the end (to x ${w4.s.pz.cr.c.x})`);
    const w5 = compile(lvl(FLOOR, [{ type: 'crate', id: 'a', x: 12, y: 9 }, { type: 'crate', id: 'b', x: 12, y: 5 }]));
    run(w5, NO_INPUT, 40);
    ok(w5.s.pz.cr.b.y === 8, 'a crate falls onto another and stacks');
}
{
    // ↺ and falls: crates go home; levers, keys and locks are as they were at the flag.
    const D = [{ type: 'lever', id: 'lv', x: 3, y: 9, color: 'red' }, { type: 'flag', id: 'f', x: 5, y: 9 }, { type: 'lever', id: 'lv2', x: 8, y: 9, color: 'blue' },
        { type: 'crate', id: 'c', x: 12, y: 9 }, { type: 'key', id: 'k', x: 10, y: 9 }];
    const w = compile(lvl(FLOOR, D));
    run(w, I({ r: true }), 150);
    ok(w.s.pz.lv === 3 && w.s.pz.kt === 1 && w.s.pz.cr.c.x > 12, '(levers on, key taken, crate pushed)');
    toFlag(w); run(w, NO_INPUT, 1);
    ok(w.s.pz.lv === 1 && w.s.pz.kt === 0 && w.s.pz.cr.c.x === 12, '↺: the lever before the flag stays on; the lever, key and crate after it go back');
    const h1 = hashState(w); w.s.pz.cr.c.x = 13; ok(h1 !== hashState(w), 'where a crate is is part of the solver\'s key');
}
{
    // Hazards as tools: a barrel's blast flips a lever (away from it); a crate pushed into a barrel sets it off.
    const w = compile(lvl(FLOOR, [{ type: 'barrel', id: 'b', x: 10, y: 9 }, { type: 'lever', id: 'lv', x: 12, y: 9, color: 'red' }, { type: 'door', id: 'dr', x: 20, y: 6, w: 1, h: 4, color: 'red' }, { type: 'crate', id: 'c', x: 6, y: 9 }]));
    const ev = run(w, I({ r: true }), 120);
    ok(ev.some(e => e.type === 'kaboom') && ev.some(e => e.type === 'lever' && e.by === 'boom') && !solidAt(w, 20, 9), 'a crate pushed into a barrel sets it off, and the blast flips the lever beside it');
}

console.log(`\n${pass} passed${fail ? `, ${fail} FAILED` : ''}`);
process.exit(fail ? 1 : 0);
