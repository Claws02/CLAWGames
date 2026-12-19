// ============================================================
// PORTA POTTY RACER: the simulation. No DOM, so qa/potty.js can drive it.
//
// A porta potty bolted on a two-wheel cart, driven side-on over seeded hills
// with wooden kicker ramps. World units are metres and seconds, y points up.
// The cart is one rigid body with two wheels hung on springs: the engine turns
// the wheels, the wheels push the ground, and the engine's kick tips the nose up.
// Off the ground it is a plane: wings fold out, lift and drag act on the body,
// and the controls spin it (GAS, the right side = counter-clockwise, nose up, plus a little propeller push; BRAKE, the
// left side = clockwise, nose down: Caleb's pick, Dec 16, so gas climbs like a plane's throttle and stick). Held, they spin it at a steady rate, enough for flips; hands off, it weathervanes
// into its own glide.
//
//   STAGES / UPGRADES / cost(id, level)      what the garage sells and unlocks
//   VEHICLES / vehicle(id)                   the rides (bought once; the upgrades fit them all)
//   stats(levels, vehicle)                   what the upgrade levels add up to on a vehicle
//   createRun(stageIndex, levels, vehicle)   a fresh run at the start line
//   step(run, dt, {gas, brake, rocket})      advance; pushes run.events
//   botInput(run)                            a simple driver
//   pilotInput(run)                          a good pilot that looks ahead (autoplay, probe, economy check)
//   ground(stage, x) / slope(stage, x)       the surface under x (hills + ramps)
//   terrain(stage, x) / ramps(stage)         the hills alone / the ramp list
//
// A run ends (run.over) on: 'finish' (the flag), 'flip' (the roof touched the
// ground, or stuck on its side), 'gap' (fell into a gap), 'fuel' (empty and stopped), 'quit'.
// ============================================================

// rho: air density (wing lift). Moon Camp has almost no air, so wings do little there.
// gap: how wide the gaps are, from the start of the stage to its end (metres); pit: what's down in them (a pond, quicksand, an
// ice crevasse, a crater, lava). Fall in and the run is over: the gaps are what flying is for.
export const STAGES = [
    { id: 'field', name: 'Fairground Field', icon: '🎡', len: 600, g: 12, grip: 1.0, rho: 1, amp: [16, 4.5, 0.4], wave: [64, 22, 8], can: 175, coin: 5, seed: 11, ramp: [3.6, 4.8], gap: [16, 24], pit: 'pond',
        sky: ['#5fb4ef', '#d9f1ff'], hill: '#8fd07a', far: '#b9e3a6', ground: '#7a5233', top: '#55b947', deco: 'field' },
    { id: 'dunes', name: 'Desert Dunes', icon: '🌵', len: 800, g: 12, grip: 0.8, rho: 1, amp: [21, 5.5, 0.4], wave: [66, 24, 9], can: 250, coin: 7, pay: 0.12, seed: 23, ramp: [4.2, 5.4], gap: [40, 60], pit: 'sand',
        sky: ['#f39a4f', '#ffe6bf'], hill: '#e2a862', far: '#efc68f', ground: '#b67a3e', top: '#efc56d', deco: 'dunes' },
    { id: 'snow', name: 'Snowy Slopes', icon: '⛄', len: 900, g: 12, grip: 0.6, rho: 1, amp: [19, 5, 0.45], wave: [62, 22, 9], can: 260, coin: 9, pay: 0.2, seed: 37, ramp: [4.2, 5.7], gap: [70, 95], pit: 'ice',
        sky: ['#87a9d2', '#eef4fb'], hill: '#c9d9ec', far: '#dfe8f4', ground: '#6f8199', top: '#ffffff', deco: 'snow' },
    { id: 'moon', name: 'Moon Camp', icon: '🌙', len: 1500, g: 6, grip: 0.9, rho: 0.25, amp: [40, 11, 0.8], wave: [80, 26, 10], can: 300, coin: 20, pay: 0.55, seed: 41, ramp: [4.8, 6.6], gap: [70, 100], gapFrom: 0, pit: 'crater',
        sky: ['#070b22', '#26315e'], hill: '#353f68', far: '#252d52', ground: '#555968', top: '#b9bcc8', deco: 'moon' },
    { id: 'volcano', name: 'Volcano Run', icon: '🌋', len: 1450, g: 12, grip: 1.05, rho: 1, amp: [31, 9, 0.6], wave: [60, 21, 8], can: 250, coin: 30, pay: 0.35, seed: 53, ramp: [4.8, 6.6], gap: [38, 62], pit: 'lava',
        sky: ['#2a1220', '#d8582e'], hill: '#4e2729', far: '#6e3328', ground: '#2d2424', top: '#e2552c', deco: 'volcano' },
    // Stages 6 to 9 (Dec 19): the upper upgrade levels (5 to 7) are what these ask for.
    { id: 'beach', name: 'Boardwalk Beach', icon: '🏖️', len: 1700, g: 12, grip: 0.75, rho: 1, amp: [24, 7, 0.5], wave: [70, 24, 9], can: 440, coin: 34, pay: 1.4, seed: 61, ramp: [5, 6.8], gap: [80, 110], scan: 150, pit: 'sea',
        sky: ['#3fb6e8', '#e6f8ff'], hill: '#f0d49a', far: '#7fd0e0', ground: '#d9b27a', top: '#f6e2b0', deco: 'beach' },
    { id: 'jungle', name: 'Jungle Canopy', icon: '🌴', len: 1600, g: 12, grip: 0.95, rho: 1.05, amp: [36, 10, 0.7], wave: [58, 20, 8], can: 300, coin: 38, pay: 1.1, seed: 71, ramp: [5.2, 7], gap: [55, 85], scan: 150, pit: 'river',
        sky: ['#6cc29a', '#e4f7d8'], hill: '#2f7a46', far: '#4f9d63', ground: '#5a3d26', top: '#3fae4a', deco: 'jungle' },
    { id: 'city', name: 'Neon Rooftops', icon: '🌃', len: 1700, roofs: true, g: 12, grip: 1.0, rho: 1, amp: [30, 8, 0], wave: [90, 30, 10], can: 240, coin: 42, pay: 2.2, seed: 83, ramp: [5, 7], gap: [80, 110], scan: 150, pit: 'street',
        sky: ['#140b33', '#5b2a7a'], hill: '#2a1f4d', far: '#3b2c66', ground: '#3a3d4a', top: '#8a8fa3', deco: 'city' },
    { id: 'sky', name: 'Sky Islands', icon: '☁️', len: 1900, g: 10, grip: 0.9, rho: 1.15, amp: [34, 10, 0.6], wave: [70, 24, 9], can: 280, coin: 50, pay: 1.6, seed: 97, ramp: [5.5, 7.5], gap: [80, 100], gapFrom: 0, scan: 150, pit: 'cloud',
        sky: ['#4f8fe6', '#ffe1f0'], hill: '#b9d8ff', far: '#d6e8ff', ground: '#8a7a9e', top: '#7fd36a', deco: 'sky' },
];

// Vehicles: bought once, kept for good; the upgrades are shared (they're bolted onto whichever you drive).
// mul scales stats(): torque/vmax (the ground), wing (lift), span (glide: induced drag falls with span², and the drawn wings),
// prop (push in the air), drag (the body's own drag), grip, k/c (suspension), tank. need: the stage (index) that has to be open first.
export const VEHICLES = [
    { id: 'classic', name: 'Classic Potty', icon: '🚽', cost: 0, need: 0, good: 'A bit of everything', bad: '', mul: {} },
    { id: 'turbo', name: 'Turbo Throne', icon: '🏎️', cost: 4000, need: 1, good: 'Fastest on the ground', bad: 'Stubby wings: short glides',
        mul: { torque: 1.3, vmax: 1.32, wing: 0.7, span: 0.65, prop: 1.1, tank: 0.9, drag: 1.1 } },
    { id: 'monster', name: 'Monster Dunny', icon: '🛻', cost: 7000, need: 2, good: 'Grips anything, soft landings, big tank', bad: 'Slow top speed, heavy wings',
        mul: { grip: 1.5, k: 1.15, c: 1.35, torque: 1.3, vmax: 0.88, tank: 1.35, wing: 0.85, span: 0.9 } },
    { id: 'glider', name: 'Sky Loo', icon: '🛩️', cost: 12000, need: 3, good: 'Glides furthest by far', bad: 'Slow on the ground',
        mul: { wing: 1.35, span: 1.6, prop: 1.15, drag: 0.75, vmax: 0.85, torque: 0.85, grip: 0.95 } },
];
export const vehicle = id => VEHICLES.find(v => v.id === id) || VEHICLES[0];

export const UPGRADES = [
    { id: 'engine', name: 'Engine', icon: '⚙️', what: 'more push and a higher top speed' },
    { id: 'fuel', name: 'Fuel tank', icon: '⛽', what: 'drive longer between cans' },
    { id: 'wings', name: 'Wings', icon: '🪽', what: 'bigger wings: much longer glides, wide enough gaps to clear' },
    { id: 'wheels', name: 'Tyres', icon: '🛞', what: 'more grip on hills, sand and snow' },
    { id: 'susp', name: 'Suspension', icon: '🌀', what: 'softer landings, less bouncing' },
    { id: 'rocket', name: 'Rocket', icon: '🚀', what: 'a boost button; each level burns longer' },
];
// Every upgrade goes to level 7 (the last stages ask for more than level 5 gives).
export const MAX_LEVEL = 7;
export const maxLevel = () => MAX_LEVEL;
/** Coins paid at the end of a run for the metres covered (later stages pay more per metre). */
export const distancePay = run => Math.round(Math.min(run.dist, run.stage.len) * (0.5 + run.si * 0.1) * payK(run.stage));
/** A stage's pay factor: scales its coins, stunt bonuses and distance pay (tuned so each stage takes a long grind). */
export const payK = st => st.pay ?? 1;
/** Coins for reaching a stage's flag. */
export const flagBonus = si => 150 * (si + 1);
// Three stars per stage: reach the flag, one long flight, and a coin haul in one run
// (coins picked up, not stunt bonuses). Each star pays starBonus once.
export const GOALS = {
    field: { fly: 50, coins: 400 }, dunes: { fly: 60, coins: 750 }, snow: { fly: 55, coins: 1100 },
    moon: { fly: 120, coins: 1300 }, volcano: { fly: 80, coins: 1900 },
    beach: { fly: 100, coins: 4000 }, jungle: { fly: 95, coins: 2800 }, city: { fly: 120, coins: 7500 }, sky: { fly: 140, coins: 5000 },
};
export const starBonus = si => 100 * (si + 1);
/** Which of a stage's three goals this run met: [flag, flight, coins]. */
export const goalsMet = run => {
    const g = GOALS[run.stage.id];
    return [run.over === 'finish', run.longest >= g.fly, run.coins - run.bonus >= g.coins];
};
const COSTS = [190, 560, 1600, 4000, 8800, 15000, 24000];
export const cost = (id, level) => (level >= maxLevel(id) ? null : Math.round(COSTS[level] * (id === 'rocket' ? 1.3 : 1)));

/** What a set of upgrade levels ({engine: 2, ...}) adds up to, on a vehicle (VEHICLES id; the Classic Potty if none). */
export function stats(lv = {}, veh) {
    const L = k => Math.max(0, Math.min(maxLevel(k), lv[k] | 0));
    const m = vehicle(veh).mul, s = {
        torque: 0.85 + 0.45 * L('engine'),       // per wheel
        vmax: 6.2 + 2.7 * L('engine'),           // m/s at the wheel rim
        grip: 0.85 + 0.15 * L('wheels'),
        k: 55 + 9 * L('susp'), c: 3.2 + 1.3 * L('susp'),
        tank: 7 + 6.5 * L('fuel'),                 // seconds of throttle
        wing: 0.1 + 0.05 * L('wings'),           // wing area: lift (the span below is what buys glide range)
        span: 0.7 + 0.3 * L('wings'),            // drawn half-span, metres
        prop: 1.8 + 0.95 * L('engine'),          // propeller push in the air
        boost: L('rocket') ? 1.2 + 0.9 * L('rocket') : 0,   // seconds of rocket
        drag: 1,                                  // the body's own drag (x BODYD)
    };
    for (const k in m) s[k] *= m[k];
    return s;
}

// ---- the hills and the ramps --------------------------------------------------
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
/** Height of the hills alone at x (metres), before the gaps are cut. Flat for the start line, harder further along. */
function _hills(st, x) {
    if (st.roofs) return _roofs(st, x);
    return _noise(st, x);
}
function _noise(st, x) {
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
// Neon Rooftops: the hills cut into flat roofs, one per building (12 to 40 m wide). A roof higher than the last one is
// reached up a slanted roof (at least 8 m long); a lower one is a short drop. Gaps between buildings (the street) come from gaps() as usual.
const _blocks = new Map();
function _roofList(st) {
    let l = _blocks.get(st.id);
    if (l) return l;
    l = []; const r = _rng(st.seed * 17 + 3);
    for (let x = -60; x < st.len + 400;) { const w = 12 + r() * 28; l.push({ x0: x, x1: x + w, h: Math.round(_noise(st, x + w / 2) * 2) / 2 }); x += w; }
    _blocks.set(st.id, l);
    return l;
}
function _roofs(st, x) {
    return _roofAt(st, x) * _smooth(Math.max(0, Math.min(1, (x - 14) / 34)));   // (flat for the start line, like the hills)
}
function _roofAt(st, x) {
    const l = _roofList(st);
    let i = 0; while (i < l.length - 1 && l[i].x1 <= x) i++;
    const b = l[i], p = l[i - 1];
    if (!p || p.h === b.h) return b.h;
    const w = p.h < b.h ? Math.max(8, (b.h - p.h) * 2.6) : 1, u = (x - b.x0) / w;      // (up: a slope of 1 in 2.6 at most)
    return u >= 1 ? b.h : p.h + (b.h - p.h) * _smooth(Math.max(0, u));
}
// Gaps: after most ramps (not the first), the ground drops away into a pit for `w` metres, past the ramp's landing zone
// starting 3 m beyond its lip. Steep walls, PIT_D deep.
export const PIT_D = 12;
const _gaps = new Map();
export function gaps(st) {
    let list = _gaps.get(st.id);
    if (list) return list;
    list = [];
    ramps(st).forEach((k, i) => {
        if (i < (st.gapFrom ?? 1)) return;          // (no gap after stage 1's first ramp: you learn to jump first)
        const x0 = k.x + k.len + LIP + 3, f = Math.min(1, x0 / st.len), w0 = st.gap[0] + (st.gap[1] - st.gap[0]) * f;
        // The far side has to be lower than the ramp's top (a flight can't climb a wall): narrower if need be, else no gap.
        const top = _hills(st, k.x + k.len) + k.h;
        let w = w0; while (w > w0 * 0.6 && _hills(st, x0 + w) > top - 1.5) w -= 2;
        if (_hills(st, x0 + w) > top - 1.5 || x0 + w > st.len - 20) return;
        list.push({ x0, x1: x0 + w, rim: Math.max(_hills(st, x0), _hills(st, x0 + w)) });
    });
    _gaps.set(st.id, list);
    return list;
}
/** Forget the stages' cached layouts (for tuning tools that change a stage's numbers). */
export function resetLayouts() { _lattice.clear(); _ramps.clear(); _gaps.clear(); _blocks.clear(); }
/** The gap at x, if any. */
export const gapAt = (st, x) => gaps(st).find(g => x > g.x0 && x < g.x1) || null;
/** Height of the ground at x without the ramps: the hills, with each gap cut down into a pit. */
export function terrain(st, x) {
    const h = _hills(st, x), g = gapAt(st, x);
    if (!g) return h;
    const e = Math.min(x - g.x0, g.x1 - x), k = _smooth(Math.min(1, e / 1.2));   // steep walls, 1.2 m wide
    return h + (g.rim - PIT_D - h) * k;
}

// Kicker ramps: a curved wooden ramp of length len rising h metres above the hill,
// then a short drop off the lip. World x (not metres from the start line).
const LIP = 0.6;
const _ramps = new Map();
export function ramps(st) {
    let list = _ramps.get(st.id);
    if (list) return list;
    list = [];
    const r = _rng(st.seed * 131 + 7);
    for (let x = 34 + r() * 6; x < st.len - 40; x += 70 + (st.gap ? st.gap[1] : 0) + r() * 50) {
        const h = st.ramp[0] + r() * (st.ramp[1] - st.ramp[0]), len = h * 4;
        // Only where the hill is level or falling away, so the lip launches into open air
        // (a ramp on a climb leaves a notch the cart gets stuck in).
        let at = list.length || st.id !== 'field' ? null : 24;   // stage 1's first ramp is early, on the flat start
        for (let q = x; at == null && q < x + (st.scan || 45); q += 3) {      // (scan: how far to look for level ground; the later stages look further)
            const w = q + 6, t0 = _hills(st, w), tl = _hills(st, w + len), tf = _hills(st, w + len + 14);
            if (tl - t0 < 0.6 && tf - tl < 0.4 && Math.abs(_hills(st, w + len * 0.5) - (t0 + tl) / 2) < 1.2) at = w;
        }
        if (at == null) continue;
        list.push({ x: at, len, h });
        x = at - 6;
    }
    _ramps.set(st.id, list);
    return list;
}
/** Height a ramp adds at x (0 off the ramps). */
export function rampAt(st, x) {
    for (const k of ramps(st)) {
        const u = x - k.x;
        if (u < 0) return 0;
        if (u <= k.len) return k.h * Math.pow(u / k.len, 1.6);
        if (u <= k.len + LIP) return k.h * (1 - (u - k.len) / LIP);
    }
    return 0;
}
/** The surface the wheels ride on: the hills plus any ramp. */
export const ground = (st, x) => terrain(st, x) + rampAt(st, x);
export const slope = (st, x) => (ground(st, x + 0.25) - ground(st, x - 0.25)) / 0.5;

// ---- the cart ---------------------------------------------------------------------
export const R = 0.42;                  // wheel radius
const MB = 1, MW = 0.15, IB = 0.55, IW = 0.5 * MW * R * R;
export const ANCH = [[-0.95, -0.5], [0.95, -0.5]];    // suspension tops, body frame
const REST = 0.42, KP = 2000, CP = 24, REACT = 0.55, THRUST = 15;
const GROUND_BURN = 1.4, FLIGHT_PAY = 2.5;   // (coins a metre for a flight of 14 m or more)      // driving on the ground drinks fuel faster than flying does (the propeller)
// In the air, a held control spins the cart toward SPIN rad/s (about a flip and a half a second), getting there in about 1/GRIP s.
export const SPIN = 4.2, GRIP = 7;
const HULL = [[-1.2, -0.48], [1.2, -0.48], [1.2, -0.12], [-1.2, -0.12], [-0.6, 0.6], [0.6, 0.6]];
export const ROOF = [[-0.62, 1.5], [0.62, 1.5], [0, 1.72]];   // touching ground = tipped over
const SUBSTEPS = 8;
// Wing aerodynamics: lift slope per radian, stall angle, induced drag, the body's own drag.
const CLA = 4.6, STALL = 0.3, CD0 = 0.04, KI = 0.11, BODYD = 0.06, STAB = 0.028;
// Longer wings lose less to induced drag (a glider's slender wings): KI shrinks with the square of the span, so every wing
// level glides further, not just slower. KI_SPAN is the span (half-span, metres) at which KI is as above.
const KI_SPAN = 0.7;
// Hands off, the tail trims the nose TRIM radians above the flight path (with the wings out): the angle that glides furthest.
const TRIM = 0.24;

export function createRun(si, lv = {}, veh = 'classic') {
    const st = STAGES[si], s = stats(lv, veh), x0 = 6;
    const gy = ground(st, x0);
    const by = gy + R + REST + 0.5 - 0.06;
    const run = {
        si, stage: st, lv: { ...lv }, veh: vehicle(veh).id, s, t: 0, x0,
        body: { x: x0, y: by, a: 0, vx: 0, vy: 0, w: 0 },
        wheels: ANCH.map(([lx]) => ({ x: x0 + lx, y: gy + R, vx: 0, vy: 0, spin: 0, ang: 0, ground: true })),
        fuel: s.tank, boost: s.boost, coins: 0, bonus: 0, dist: 0, over: null,
        air: 0, airRot: 0, airX: 0, airTop: 0, flown: 0, longest: 0, wingOut: 0, stopT: 0, gainT: 0, sideT: 0,
        boosting: false, prop: false, events: [], coinsList: [], cans: [],
    };
    const r = _rng(st.seed);
    const rl = ramps(st);
    const nearRamp = x => rl.some(k => x > k.x - 6 && x < k.x + k.len + 30);
    // Fuel cans every st.can metres, nudged past a ramp's landing so they sit on open ground.
    const gl = gaps(st), inGap = x => gl.some(g => x > g.x0 - 4 && x < g.x1 + 4);
    for (let x = st.can * 1.6 + x0; x < st.len - 25; x += st.can * 1.6) {
        const k = rl.find(q => x > q.x - 10 && x < q.x + q.len + 32); let cx = k ? k.x + k.len + 34 : x;
        const g = gl.find(q => cx > q.x0 - 4 && cx < q.x1 + 4); if (g) cx = g.x1 + 8;
        run.cans.push({ x: cx, y: ground(st, cx) + 0.9, got: false });
    }
    // A fuel can hangs in the air over the middle of every gap: fly through it.
    for (const g of gl) { const cx = (g.x0 + g.x1) / 2; run.cans.push({ x: cx, y: g.rim + 3.2, got: false, sky: true }); }
    // Ground coins in little rows.
    const stepX = 20 + st.coin * 0.2;
    for (let x = 22; x < st.len - 8; x += stepX + r() * 10) {
        if (run.cans.some(c => Math.abs(c.x - x) < 12) || nearRamp(x) || inGap(x) || inGap(x + 8)) continue;
        const n = 3 + Math.floor(r() * 3), lift = 1.0 + r() * 0.8;
        for (let i = 0; i < n; i++) { const cx = x + i * 1.5; run.coinsList.push({ x: cx, y: ground(st, cx) + lift, v: Math.max(1, Math.round(st.coin * 0.6 * payK(st))), got: false }); }
    }
    // Sky coins: an arc over each ramp's landing, worth double. Only a good flight gets them all.
    for (const k of rl) {
        const lip = k.x + k.len, top = ground(st, lip), g = gl.find(q => q.x0 > lip && q.x0 < lip + 8), span = g ? g.x1 - lip + 6 : 22, n = Math.max(7, Math.round(span / 3));
        for (let i = 0; i < n; i++) {
            const u = i / (n - 1), cx = lip + 5 + u * span;
            const cy = Math.max(top + 1.5 + 4 * u * (1 - u) * (4.5 + span * 0.08) - u * 2, (g ? g.rim : terrain(st, cx)) + 1.6);
            run.coinsList.push({ x: cx, y: cy, v: Math.max(1, Math.round(st.coin * 3 * payK(st))), got: false, sky: true });
        }
    }
    return run;
}

const _ev = (run, type, extra) => run.events.push({ type, ...extra });
export const airborne = run => !run.wheels[0].ground && !run.wheels[1].ground;

/** Advance the run by dt seconds. inp: {gas, brake, rocket} (booleans). */
export function step(run, dt, inp = {}) {
    if (run.over) return;
    dt = Math.min(dt, 1 / 30);
    const h = dt / SUBSTEPS;
    for (let k = 0; k < SUBSTEPS && !run.over; k++) _sub(run, h, inp);
    run.t += dt;
    const b = run.body;
    run.wingOut += ((airborne(run) && run.air > 0.12 ? 1 : 0) - run.wingOut) * Math.min(1, dt * 9);
    if (b.x - run.x0 > run.dist + 0.5) { run.dist = b.x - run.x0; run.gainT = 0; } else run.gainT += dt;
    // Pickups: near the cart's middle or the potty.
    const near = (o, rad) => { const dx = o.x - b.x, dy = o.y - (b.y + 0.5); return dx * dx + dy * dy < rad * rad; };
    for (const c of run.coinsList) if (!c.got && near(c, 1.5)) { c.got = true; run.coins += c.v; _ev(run, 'coin', { v: c.v, x: c.x, y: c.y, sky: !!c.sky }); }
    for (const c of run.cans) if (!c.got && (near(c, 1.7) || (Math.abs(c.x - b.x) < 1.6 && b.y > c.y && b.y - c.y < 5))) { c.got = true; run.fuel = run.s.tank; run.boost = run.s.boost; _ev(run, 'can', { x: c.x, y: c.y }); }
    if (b.x - run.x0 >= run.stage.len) { run.over = 'finish'; _ev(run, 'finish'); return; }
    { const g = gapAt(run.stage, b.x); if (g && b.y < g.rim - 2.5) { run.over = 'gap'; _ev(run, 'over', { why: 'gap', pit: run.stage.pit }); return; } }
    // Out of fuel and rolled to a stop (a glide still counts as going somewhere).
    const speed = Math.hypot(b.vx, b.vy);
    run.stopT = run.fuel <= 0 && speed < 0.5 ? run.stopT + dt : 0;
    if (run.stopT > 2.2 || (run.fuel <= 0 && run.gainT > 4 && !airborne(run))) { run.over = 'fuel'; _ev(run, 'over', { why: 'fuel' }); return; }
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
    const grounded = run.wheels[0].ground || run.wheels[1].ground;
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
    if (grounded) tq += drive * REACT;
    else {
        // Flying: GAS (right) spins it counter-clockwise, nose up; BRAKE (left) clockwise, nose down. Held, it turns at a steady
        // rate whatever the wings are doing (real control: a flip is yours to make), and the tail's pull back into the glide eases off.
        const spin = (inp.gas ? 1 : 0) - (inp.brake ? 1 : 0);
        const k = Math.max(0, Math.min(1, (run.air - 0.12) / 0.25));      // (fades in over the first third of a second up: a hop off a bump isn't a flip)
        if (spin && k) tq += IB * (spin * SPIN * k - b.w) * GRIP * k;
        const V2 = b.vx * b.vx + b.vy * b.vy, V = Math.sqrt(V2);
        if (V > 0.5) {
            const ux = b.vx / V, uy = b.vy / V;
            let aoa = Math.atan2(uy, ux);
            aoa = b.a - aoa; aoa = Math.atan2(Math.sin(aoa), Math.cos(aoa));   // angle of attack
            const wingOn = Math.min(1, run.wingOut + 0.15);
            const area = s.wing * wingOn, q = 0.5 * st.rho * V2;
            const aa = Math.abs(aoa);
            let cl = aa < STALL ? CLA * aa : CLA * STALL * Math.max(0.25, 1 - (aa - STALL) * 1.6);
            if (aa > Math.PI / 2) cl = 0;                     // flying backwards: no lift
            cl *= Math.sign(aoa);
            const ki = KI * (KI_SPAN / s.span) ** 2, lift = q * area * cl, drag = q * (area * (CD0 + ki * cl * cl) + BODYD * s.drag);
            fx += -uy * lift - ux * drag; fy += ux * lift - uy * drag;
            // The tail turns it into the wind; spin is damped by the air.
            tq += (-STAB * V2 * st.rho * Math.sin(aoa - TRIM * wingOn) * (0.4 + wingOn) - 0.25 * V * st.rho * b.w) * (spin ? 1 - k : 1);      // (the tail trims it to its best glide, a little nose up)
        }
        // The propeller: a gentle push while GAS is held, burning fuel.
        run.prop = !!(inp.gas && fuel);
        if (run.prop) { fx += tx * s.prop * MB; fy += ty * s.prop * MB; }
    }
    if (grounded) run.prop = false;
    run.boosting = !!(inp.rocket && run.boost > 0);
    if (run.boosting) { fx += tx * THRUST * MB; fy += ty * THRUST * MB; run.boost = Math.max(0, run.boost - h); }
    if (fuel && (inp.gas || inp.brake) && (grounded || inp.gas)) run.fuel = Math.max(0, run.fuel - h * (grounded ? GROUND_BURN : 1));
    else if (fuel && grounded) run.fuel = Math.max(0, run.fuel - h * 0.35);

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

    // Air time, flights and flips: paid out on landing.
    const now = run.wheels[0].ground || run.wheels[1].ground;
    if (!now) {
        if (run.air === 0) { run.airX = b.x; run.airTop = b.y; }
        run.air += h; run.airRot += b.w * h; run.airTop = Math.max(run.airTop, b.y);
    } else if (run.air > 0) {
        const flips = Math.floor(Math.abs(run.airRot) / (Math.PI * 2 * 0.92));
        const far = Math.max(0, b.x - run.airX);
        if (run.air >= 0.6 && far > 4) { run.flown += far; run.longest = Math.max(run.longest, far); }
        const pk = payK(run.stage);
        if (flips) { const v = Math.round(60 * flips * pk); run.bonus += v; run.coins += v; _ev(run, 'flip', { n: flips, v }); }
        if (far >= 14) { const v = Math.round(far * FLIGHT_PAY * pk); run.bonus += v; run.coins += v; _ev(run, 'flight', { m: far, v }); }
        else if (run.air >= 1.4 && !flips) { const v = Math.round(run.air * 10 * pk); run.bonus += v; run.coins += v; _ev(run, 'air', { sec: run.air, v }); }
        if (landed) _ev(run, 'land', { hard: landed });
        run.air = 0; run.airRot = 0;
    }
}

/** A simple driver: keep the nose near the hill's angle; in the air, glide nose a little up. */
export function botInput(run) {
    const b = run.body, st = run.stage;
    const a = Math.atan2(Math.sin(b.a), Math.cos(b.a));
    if (airborne(run)) {
        const below = b.y - ground(st, b.x);
        const path = Math.atan2(b.vy, Math.max(0.1, b.vx));
        // High up: fly a shallow glide. Near the ground: level out to the hill to land on the wheels.
        const fall = below / Math.max(0.1, -b.vy);    // seconds until it meets the ground
        const want = below > 3.5 && fall > 1.1 ? Math.max(path + 0.12, -0.25) : Math.atan(slope(st, b.x + 2 + b.vx * 0.3));
        // Over a gap (or about to be): hands off, the tail trims it to its best glide; the rocket if it's sinking toward the rim.
        const g = gapAt(st, b.x + 3) || gapAt(st, b.x) || gapAt(st, b.x + 12);
        if (g && b.x < g.x1 - 4) return { gas: false, brake: false, rocket: run.boost > 0 && b.y < g.rim + 4 && b.vy < 0 && a > -0.1 };
        return { gas: a < want - 0.12, brake: a > want + 0.18, rocket: false };      // (gas: nose up; brake: nose down)
    }
    const sl = slope(st, b.x + 2.5), rel = a - Math.atan(sl);
    const speed = Math.hypot(b.vx, b.vy);
    return { gas: rel < 0.42, brake: rel > 0.75, rocket: run.boost > 0 && rel < 0.25 && speed < 5 && sl > 0.2 };
}

// ---- a better pilot: looks ahead where it matters -------------------------------------------------------------------------
// botInput above is simple and flies crudely. pilotInput drives like it on the ground, but in the air (and on the run-up to a
// ramp before a gap) it tries each choice on a copy of the run, plays it ahead, and keeps the one that gets furthest without
// crashing and lands on its wheels. Used by autoplay, the probe and the economy check (qa/potty-econ.mjs), so the stages are
// tuned against good flying, not against a bot's quirks.
const _copy = r => ({ ...r, body: { ...r.body }, wheels: r.wheels.map(w => ({ ...w })), coinsList: r.coinsList.map(c => ({ ...c })), cans: r.cans.map(c => ({ ...c })), events: [], _plan: null });
const _CHOICES = [{}, { gas: true }, { brake: true }, { rocket: true }, { gas: true, rocket: true }, { brake: true, rocket: true }];
function _ahead(r0, inp, hold, ahead) {
    const r = _copy(r0), dt = 1 / 60;
    for (let t = 0; t < hold && !r.over; t += dt) step(r, dt, inp);
    for (let t = 0; t < ahead && !r.over; t += dt) step(r, dt, airborne(r) ? {} : botInput(r));
    if (r.over === 'gap' || r.over === 'flip') return -1e6 + r.body.x;
    if (r.over === 'finish') return 1e6;
    const a = Math.atan2(Math.sin(r.body.a), Math.cos(r.body.a)), level = Math.abs(a - Math.atan(slope(r.stage, r.body.x)));
    return r.body.x + r.fuel * 0.5 + r.boost * 2 - (airborne(r) ? 0 : level * 8);
}
/** A good pilot (looks ahead in the air and before a gap's ramp). Slower than botInput: for autoplay and tests. */
export function pilotInput(run) {
    const st = run.stage, b = run.body, air = airborne(run);
    const lip = ramps(st).find(k => k.x + k.len > b.x - 1 && k.x + k.len < b.x + 25), gapAhead = lip && gaps(st).some(g => g.x0 > lip.x + lip.len && g.x0 < lip.x + lip.len + 8);
    if (!air && !gapAhead) { run._plan = null; return botInput(run); }
    if (run._plan && run.t < run._planT) return run._plan;
    let best = null, bs = -Infinity;
    for (const c of _CHOICES) { if (c.rocket && run.boost <= 0) continue; const sc = _ahead(run, c, 0.25, air ? 2.2 : 3.2); if (sc > bs) { bs = sc; best = c; } }
    run._plan = best; run._planT = run.t + 0.1; return best;
}
