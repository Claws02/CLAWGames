// ============================================================
// PORTA POTTY RACER: the simulation. No DOM, so qa/potty.js can drive it.
//
// A porta potty bolted on a two-wheel cart, driven side-on over seeded hills.
// World units are metres and seconds, y points up. The cart is one rigid body
// with two wheels hung on springs: the engine turns the wheels, the wheels push
// the ground, and the engine's kick tips the nose up (wheelies, flips).
//
//   STAGES / UPGRADES / cost(id, level)      what the garage sells and unlocks
//   stats(levels)                            what the upgrade levels add up to
//   createRun(stageIndex, levels)            a fresh run at the start line
//   step(run, dt, {gas, brake, rocket})      advance; pushes run.events
//   botInput(run)                            a simple driver (card clip, probe)
//   ground(stage, x) / slope(stage, x)       the hill under x
//
// A run ends (run.over) on: 'finish' (the flag), 'flip' (the roof touched the
// ground, or stuck on its side), 'fuel' (empty and stopped), 'quit'.
// ============================================================

export const STAGES = [
    { id: 'field', name: 'Fairground Field', icon: '🎡', len: 500, g: 12, grip: 1.0, amp: [16, 4.5, 0.4], wave: [64, 22, 8], can: 190, coin: 5, seed: 11,
        sky: ['#7cc8f5', '#e4f6ff'], hill: '#a6dc8e', far: '#c9ebb6', ground: '#7a5233', top: '#55b947' },
    { id: 'dunes', name: 'Desert Dunes', icon: '🌵', len: 700, g: 12, grip: 0.8, amp: [21, 5.5, 0.4], wave: [66, 24, 9], can: 210, coin: 10, seed: 23,
        sky: ['#f6b26b', '#fff0d6'], hill: '#eab676', far: '#f3d3a2', ground: '#b67a3e', top: '#efc56d' },
    { id: 'snow', name: 'Snowy Slopes', icon: '⛄', len: 800, g: 12, grip: 0.6, amp: [19, 5, 0.45], wave: [62, 22, 9], can: 220, coin: 15, seed: 37,
        sky: ['#9fb9d8', '#eef4fb'], hill: '#d9e5f2', far: '#e9f0f8', ground: '#7d8ea3', top: '#ffffff' },
    { id: 'moon', name: 'Moon Camp', icon: '🌙', len: 900, g: 4.2, grip: 0.9, amp: [40, 11, 0.8], wave: [80, 26, 10], can: 270, coin: 20, seed: 41,
        sky: ['#0d1430', '#2c3a6b'], hill: '#3b4670', far: '#2a335a', ground: '#5b5f6e', top: '#b9bcc8' },
    { id: 'volcano', name: 'Volcano Run', icon: '🌋', len: 1000, g: 12, grip: 1.05, amp: [31, 9, 0.6], wave: [60, 21, 8], can: 270, coin: 25, seed: 53,
        sky: ['#3a1d2a', '#d9643a'], hill: '#5a2f2f', far: '#7a3a30', ground: '#2d2424', top: '#e2552c' },
];

export const UPGRADES = [
    { id: 'engine', name: 'Engine', icon: '⚙️', what: 'more push and a higher top speed' },
    { id: 'wheels', name: 'Wheels', icon: '🛞', what: 'more grip on hills, sand and snow' },
    { id: 'susp', name: 'Suspension', icon: '🌀', what: 'softer landings, less bouncing' },
    { id: 'fuel', name: 'Fuel tank', icon: '⛽', what: 'drive longer between cans' },
    { id: 'rocket', name: 'Rocket', icon: '🚀', what: 'a boost button; each level burns longer' },
];
export const MAX_LEVEL = 5;
const COSTS = [120, 300, 650, 1300, 2600];
export const cost = (id, level) => (level >= MAX_LEVEL ? null : Math.round(COSTS[level] * (id === 'rocket' ? 1.3 : 1)));

/** What a set of upgrade levels ({engine: 2, ...}) adds up to. */
export function stats(lv = {}) {
    const L = k => Math.max(0, Math.min(MAX_LEVEL, lv[k] | 0));
    return {
        torque: 1.15 + 0.5 * L('engine'),        // per wheel
        vmax: 8 + 3 * L('engine'),            // m/s at the wheel rim
        grip: 1 + 0.14 * L('wheels'),
        k: 55 + 9 * L('susp'), c: 3.2 + 1.3 * L('susp'),
        tank: 20 + 7 * L('fuel'),                // seconds of throttle
        boost: L('rocket') ? 1.2 + 0.9 * L('rocket') : 0,   // seconds of rocket
    };
}

// ---- the hills ----------------------------------------------------------------
function _rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const _lattice = new Map();   // stage id → per-octave lattice values
function _lat(st) {
    let l = _lattice.get(st.id);
    if (!l) {
        const r = _rng(st.seed * 7919);
        l = st.wave.map(w => Array.from({ length: Math.ceil((st.len + 400) / w) + 4 }, () => r() * 2 - 1));
        _lattice.set(st.id, l);
    }
    return l;
}
const _smooth = t => t * t * (3 - 2 * t);
/** Height of the ground at x (metres). Flat for the start line, harder further along. */
export function ground(st, x) {
    const lat = _lat(st);
    const start = _smooth(Math.max(0, Math.min(1, (x - 14) / 34)));
    const ramp = 0.3 + 0.7 * Math.min(1, Math.max(0, x) / st.len);
    let h = 0;
    for (let o = 0; o < st.wave.length; o++) {
        const u = Math.max(0, x + 40) / st.wave[o], i = Math.floor(u), f = u - i, v = lat[o];
        const a = v[i % v.length], b = v[(i + 1) % v.length];
        h += (a + (b - a) * (1 - Math.cos(f * Math.PI)) / 2) * st.amp[o] * ramp;
    }
    return h * start;
}
export const slope = (st, x) => (ground(st, x + 0.25) - ground(st, x - 0.25)) / 0.5;

// ---- the cart ---------------------------------------------------------------------
export const R = 0.42;                  // wheel radius
const MB = 1, MW = 0.15, IB = 0.55, IW = 0.5 * MW * R * R;
export const ANCH = [[-0.95, -0.5], [0.95, -0.5]];    // suspension tops, body frame
const REST = 0.42, KP = 2000, CP = 24, REACT = 0.55, AIR = 2.4, THRUST = 15;
const HULL = [[-1.2, -0.48], [1.2, -0.48], [1.2, -0.12], [-1.2, -0.12], [-0.6, 0.6], [0.6, 0.6]];
export const ROOF = [[-0.62, 1.5], [0.62, 1.5], [0, 1.72]];   // touching ground = tipped over
const SUBSTEPS = 8;

export function createRun(si, lv = {}) {
    const st = STAGES[si], s = stats(lv), x0 = 6;
    const gy = ground(st, x0);
    const by = gy + R + REST + 0.5 - 0.06;
    const run = {
        si, stage: st, lv: { ...lv }, s, t: 0, x0,
        body: { x: x0, y: by, a: 0, vx: 0, vy: 0, w: 0 },
        wheels: ANCH.map(([lx]) => ({ x: x0 + lx, y: gy + R, vx: 0, vy: 0, spin: 0, ang: 0, ground: true })),
        fuel: s.tank, boost: s.boost, coins: 0, bonus: 0, dist: 0, over: null,
        air: 0, airRot: 0, stopT: 0, gainT: 0, sideT: 0, boosting: false, events: [],
        coinsList: [], cans: [],
    };
    const r = _rng(st.seed);
    for (let x = st.can; x < st.len - 25; x += st.can) run.cans.push({ x, y: ground(st, x) + 0.9, got: false });
    const step = 16 + st.coin * 0.2;
    for (let x = 22; x < st.len - 8; x += step + r() * 8) {
        if (run.cans.some(c => Math.abs(c.x - x) < 12)) continue;
        const n = 3 + Math.floor(r() * 4), lift = 1.0 + r() * 0.8;
        for (let i = 0; i < n; i++) { const cx = x + i * 1.5; run.coinsList.push({ x: cx, y: ground(st, cx) + lift, v: st.coin, got: false }); }
    }
    return run;
}

const _ev = (run, type, extra) => run.events.push({ type, ...extra });

/** Advance the run by dt seconds. inp: {gas, brake, rocket} (booleans). */
export function step(run, dt, inp = {}) {
    if (run.over) return;
    dt = Math.min(dt, 1 / 30);
    const h = dt / SUBSTEPS;
    for (let k = 0; k < SUBSTEPS && !run.over; k++) _sub(run, h, inp);
    run.t += dt;
    const b = run.body;
    if (b.x - run.x0 > run.dist + 0.5) { run.dist = b.x - run.x0; run.gainT = 0; } else run.gainT += dt;
    // Pickups: near the cart's middle or the potty.
    const near = (o, rad) => { const dx = o.x - b.x, dy = o.y - (b.y + 0.5); return dx * dx + dy * dy < rad * rad; };
    for (const c of run.coinsList) if (!c.got && near(c, 1.4)) { c.got = true; run.coins += c.v; _ev(run, 'coin', { v: c.v, x: c.x, y: c.y }); }
    for (const c of run.cans) if (!c.got && near(c, 1.6)) { c.got = true; run.fuel = run.s.tank; run.boost = run.s.boost; _ev(run, 'can', { x: c.x, y: c.y }); }
    if (b.x - run.x0 >= run.stage.len) { run.over = 'finish'; _ev(run, 'finish'); return; }
    // Out of fuel and rolled to a stop.
    const speed = Math.hypot(b.vx, b.vy);
    run.stopT = run.fuel <= 0 && speed < 0.5 ? run.stopT + dt : 0;
    if (run.stopT > 2.2 || (run.fuel <= 0 && run.gainT > 4)) { run.over = 'fuel'; _ev(run, 'over', { why: 'fuel' }); return; }
    // Lying on its side and not getting up.
    const side = Math.abs(Math.atan2(Math.sin(b.a), Math.cos(b.a))) > 1.35;
    run.sideT = side && speed < 1.2 ? run.sideT + dt : 0;
    if (run.sideT > 1.6) { run.over = 'flip'; _ev(run, 'over', { why: 'flip' }); }
}

function _sub(run, h, inp) {
    const st = run.stage, s = run.s, g = st.g, b = run.body;
    const ca = Math.cos(b.a), sa = Math.sin(b.a);
    const tx = ca, ty = sa, dx = sa, dy = -ca;    // body forward, body down
    let fx = 0, fy = -g * MB, tq = 0;
    const fuel = run.fuel > 0;
    let drive = 0;
    for (let i = 0; i < 2; i++) {
        const w = run.wheels[i], [lx, ly] = ANCH[i];
        const rx = lx * ca - ly * sa, ry = lx * sa + ly * ca, ax = b.x + rx, ay = b.y + ry;
        const avx = b.vx - b.w * ry, avy = b.vy + b.w * rx;
        const ex = w.x - ax, ey = w.y - ay, vrx = w.vx - avx, vry = w.vy - avy;
        const sd = ex * dx + ey * dy, sp = ex * tx + ey * ty;
        const vs = vrx * dx + vry * dy, vp = vrx * tx + vry * ty;
        let fs = -s.k * (sd - REST) - s.c * vs;
        if (sd < 0.14) fs += 500 * (0.14 - sd) - 14 * Math.min(0, vs);          // bump stop
        if (sd > REST + 0.32) fs -= 500 * (sd - REST - 0.32) + 14 * Math.max(0, vs);
        const fp = -KP * sp - CP * vp;
        const Fx = fs * dx + fp * tx, Fy = fs * dy + fp * ty;
        w.vx += (Fx / MW) * h; w.vy += (Fy / MW - g) * h;
        fx -= Fx; fy -= Fy; tq += rx * -Fy - ry * -Fx;
        // The engine and the brake turn the wheel; the cart feels the kick.
        const v = w.spin * R;
        let T = -w.spin * 0.004;
        if (inp.gas && fuel) T = s.torque * Math.max(0, 1 - v / s.vmax);
        else if (inp.brake && fuel) T = v > 0.6 ? -s.torque * 1.8 : -s.torque * 0.7 * Math.max(0, 1 + v / (s.vmax * 0.35));
        else if (inp.brake) T = -Math.sign(w.spin) * Math.min(Math.abs(w.spin) * IW / h, s.torque);
        w.spin += (T / IW) * h;
        drive += T;
    }
    tq += drive * REACT;
    const grounded = run.wheels[0].ground || run.wheels[1].ground;
    if (!grounded) tq += (inp.gas ? AIR : 0) - (inp.brake ? AIR : 0);
    run.boosting = !!(inp.rocket && run.boost > 0);
    if (run.boosting) { fx += tx * THRUST * MB; fy += ty * THRUST * MB; run.boost = Math.max(0, run.boost - h); }
    if (fuel && (inp.gas || inp.brake)) run.fuel = Math.max(0, run.fuel - h);
    else if (fuel) run.fuel = Math.max(0, run.fuel - h * 0.35);

    b.vx += (fx / MB) * h; b.vy += (fy / MB) * h; b.w += (tq / IB) * h;
    b.w *= 1 - 0.25 * h;
    b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
    for (const w of run.wheels) { w.x += w.vx * h; w.y += w.vy * h; w.ang += w.spin * h; }

    // Wheels on the ground: push out, stop sinking, grip.
    const mu = st.grip * s.grip;
    let landed = 0;
    for (const w of run.wheels) {
        w.ground = false;
        const gy = ground(st, w.x), sl = slope(st, w.x), nl = Math.hypot(1, sl), nx = -sl / nl, ny = 1 / nl;
        const dist = (w.y - gy) / nl;
        if (dist >= R) continue;
        const pen = R - dist;
        w.x += nx * pen; w.y += ny * pen;
        const vn = w.vx * nx + w.vy * ny;
        let jn = 0;
        if (vn < 0) { jn = -1.05 * vn * MW; w.vx += nx * jn / MW; w.vy += ny * jn / MW; }
        if (vn < -4) landed = Math.max(landed, -vn);
        const tgx = ny, tgy = -nx, vt = w.vx * tgx + w.vy * tgy, slip = vt - w.spin * R;
        const meff = 1 / (1 / MW + (R * R) / IW), lim = mu * jn;
        const jt = Math.max(-lim, Math.min(lim, -slip * meff));
        w.vx += tgx * jt / MW; w.vy += tgy * jt / MW; w.spin -= jt * R / IW;
        w.ground = true;
    }

    // The cart's frame and the potty: bump off the ground; the roof ends the run.
    const ca2 = Math.cos(b.a), sa2 = Math.sin(b.a);
    for (const [lx, ly] of ROOF) {
        const px = b.x + lx * ca2 - ly * sa2, py = b.y + lx * sa2 + ly * ca2;
        if (py < ground(st, px) + 0.02) { run.over = 'flip'; _ev(run, 'over', { why: 'flip' }); return; }
    }
    for (const [lx, ly] of HULL) {
        const rx = lx * ca2 - ly * sa2, ry = lx * sa2 + ly * ca2, px = b.x + rx, py = b.y + ry;
        const gy = ground(st, px);
        if (py >= gy) continue;
        const sl = slope(st, px), nl = Math.hypot(1, sl), nx = -sl / nl, ny = 1 / nl, pen = (gy - py) / nl;
        b.x += nx * pen * 0.8; b.y += ny * pen * 0.8;
        const vx = b.vx - b.w * ry, vy = b.vy + b.w * rx, vn = vx * nx + vy * ny;
        if (vn >= 0) continue;
        const rn = rx * ny - ry * nx, j = (-1.1 * vn) / (1 / MB + (rn * rn) / IB);
        b.vx += (j * nx) / MB; b.vy += (j * ny) / MB; b.w += (rn * j) / IB;
        const tgx = ny, tgy = -nx, vt = vx * tgx + vy * tgy, rt = rx * tgy - ry * tgx;
        const jt = Math.max(-0.5 * j, Math.min(0.5 * j, -vt / (1 / MB + (rt * rt) / IB)));
        b.vx += (jt * tgx) / MB; b.vy += (jt * tgy) / MB; b.w += (rt * jt) / IB;
    }

    // Air time and flips: paid out on landing.
    const now = run.wheels[0].ground || run.wheels[1].ground;
    if (!now) { run.air += h; run.airRot += b.w * h; }
    else if (run.air > 0) {
        const flips = Math.floor(Math.abs(run.airRot) / (Math.PI * 2 * 0.92));
        if (flips) { const v = 60 * flips; run.bonus += v; run.coins += v; _ev(run, 'flip', { n: flips, v }); }
        else if (run.air >= 1.4) { const v = Math.round(run.air * 10); run.bonus += v; run.coins += v; _ev(run, 'air', { sec: run.air, v }); }
        if (landed) _ev(run, 'land', { hard: landed });
        run.air = 0; run.airRot = 0;
    }
}

/** A simple driver: keep the nose near the hill's angle, level out in the air. */
export function botInput(run) {
    const b = run.body, st = run.stage;
    const a = Math.atan2(Math.sin(b.a), Math.cos(b.a));
    if (!run.wheels[0].ground && !run.wheels[1].ground) return { gas: a < -0.2, brake: a > 0.3, rocket: false };
    const sl = slope(st, b.x + 2.5), rel = a - Math.atan(sl);
    const speed = Math.hypot(b.vx, b.vy);
    return { gas: rel < 0.42, brake: rel > 0.75, rocket: run.boost > 0 && rel < 0.25 && speed < 5 && sl > 0.2 };
}
