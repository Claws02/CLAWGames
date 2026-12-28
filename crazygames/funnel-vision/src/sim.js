// ============================================================
// FUNNEL VISION: the simulation. No DOM and no three.js.
//
//   createRun({ region, levels, truck, seed, twist, first })   a fresh chase
//   step(run, { x, y, probe })     one fixed step of DT seconds
//       x, y: the stick. y = 1 drives AT the storm, -1 straight away from it,
//       x = circle it. run.yaw is the direction from the truck to the storm,
//       smoothed; the camera uses the same angle, so the stick always matches
//       the picture.
//   run.events                     what happened this step (drained by the caller)
//
// The bet: footage ("held") only counts once you drive out of the storm and
// upload it. Closer pays more, staying in builds a streak, and the storm gets
// stronger the whole time.
//
// run.phase: 'chase' -> 'spin' (dead truck, being dragged in) -> 'air' (thrown)
//            -> 'over', or 'chase' -> 'over' when the storm dies out.
// ============================================================
import { BANDS, KINDS, REGIONS, stats } from './data.js';

export const DT = 1 / 60;
export const CHUNK = 64;
export const BLOCK = CHUNK * 4;           // a road every 256 m, both ways
export const ROAD_W = 5;                  // half width
export const VIEW = 4;                    // chunks kept around the truck

export function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const mixSeed = (a, b, c) => (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791)) >>> 0;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const roadDist = v => { const m = ((v % BLOCK) + BLOCK) % BLOCK; return Math.min(m, BLOCK - m); };
export const onRoad = (x, z) => roadDist(x) < ROAD_W || roadDist(z) < ROAD_W;

// What stands in a chunk. The same seed always gives the same world.
export function chunkObjects(region, seed, cx, cz, twist) {
    const r = rng(mixSeed(cx, cz, seed)), out = [], x0 = cx * CHUNK, z0 = cz * CHUNK;
    const add = (k, x, z, rot, v) => {
        const R = KINDS[k].r;
        if (roadDist(x) < ROAD_W + R + 0.8 || roadDist(z) < ROAD_W + R + 0.8) return null;
        for (const o of out) { const d = R + KINDS[o.k].r + 0.6; if ((o.x - x) ** 2 + (o.z - z) ** 2 < d * d) return null; }
        const o = { k, x, z, rot, v: v === undefined ? r() : v, gone: false };
        out.push(o); return o;
    };
    const rnd = (k, n, pad = 4) => { for (let i = 0; i < n; i++) add(k, x0 + pad + r() * (CHUNK - 2 * pad), z0 + pad + r() * (CHUNK - 2 * pad), r() * 6.283); };
    // Block type is shared by its 16 chunks, so a farm sits in its own field.
    const bx = Math.floor(cx / 4), bz = Math.floor(cz / 4), br = rng(mixSeed(bx, bz, seed ^ 0x5bd1));
    const type = br(), lx = ((cx % 4) + 4) % 4, lz = ((cz % 4) + 4) % 4;
    const id = region.id;
    const farm = lx === 1 + (type > 0.5 ? 1 : 0) && lz === 1 + (type * 7 % 1 > 0.5 ? 1 : 0);
    const town = type > 0.72 && (lx === 0 || lx === 3) && id !== 'mesa';
    if (farm && type < 0.8) {
        const q = r() < 0.5 ? 0 : Math.PI / 2, mx = x0 + 32, mz = z0 + 32;
        if (id !== 'mesa' || r() < 0.4) add('barn', mx - 10, mz - 6, q);
        add('silo', mx + 3, mz - 12, 0); if (r() < 0.6) add('silo', mx + 9, mz - 12, 0);
        add('house', mx + 14, mz + 10, q);
        add('pump', mx - 14, mz + 14, r() * 6.283);
        if (r() < 0.7) add('car', mx + 2, mz + 8, r() * 6.283);
        rnd('cow', 3); rnd('hay', 3);
    } else if (town) {
        for (let i = 0; i < 3; i++) add('house', x0 + (lx === 0 ? 18 : 46), z0 + 11 + i * 20, Math.PI / 2);
        for (let i = 0; i < 3; i++) if (r() < 0.7) add('car', x0 + (lx === 0 ? 31 : 33), z0 + 14 + i * 19, r() < 0.5 ? 0 : Math.PI);
        rnd('sign', 2); rnd('tree', 2);
    } else {
        const field = (type * 13 + lx * 0.13 + lz * 0.29) % 1;
        if (id === 'mesa') { rnd('rock', 1 + (r() * 2 | 0)); rnd('bush', 5); if (r() < 0.35) rnd('cow', 2); if (r() < 0.25) add('pump', x0 + 30, z0 + 30, r() * 6); }
        else if (id === 'pines') { rnd('tree', field < 0.55 ? 7 : 3); rnd('bush', 3); if (field > 0.6) rnd('cow', 3); rnd('rock', r() < 0.4 ? 1 : 0); }
        else if (id === 'frost') { rnd('tree', field < 0.4 ? 5 : 1); rnd('rock', r() < 0.4 ? 1 : 0); if (field > 0.6) rnd('cow', 2); rnd('hay', field > 0.7 ? 3 : 0); }
        else if (id === 'ember') { rnd('tree', field < 0.5 ? 5 : 2); rnd('rock', r() < 0.6 ? 1 : 0); rnd('bush', 3); if (r() < 0.3) rnd('car', 1); }
        else { rnd('tree', field < 0.25 ? 4 : r() < 0.5 ? 1 : 0); if (field > 0.35 && field < 0.6) rnd('hay', 5); if (field >= 0.6) rnd('cow', 4); rnd('bush', 1); }
    }
    if (twist === 'cows') rnd('cow', 4);
    // Fences follow the field edge, poles and signs follow the road.
    if (lx === 0 && !town) {
        if (type < 0.7 && id !== 'mesa') for (let i = 0; i < 12; i++) if (r() < 0.85) out.push({ k: 'fence', x: x0 + 9.5, z: z0 + 4 + i * 5, rot: Math.PI / 2, v: r(), gone: false });
        for (let i = 0; i < 2; i++) out.push({ k: 'pole', x: x0 + 7.4, z: z0 + 16 + i * 32, rot: 0, v: 0, gone: false });
    }
    if (lz === 0 && type > 0.35 && !town) for (let i = 0; i < 12; i++) if (r() < 0.8) out.push({ k: 'fence', x: x0 + 4 + i * 5, z: z0 + 9.5, rot: 0, v: r(), gone: false });
    if (lz === 0 && r() < 0.5) out.push({ k: 'sign', x: x0 + 20 + r() * 24, z: z0 + 7.2, rot: r() < 0.5 ? 0 : Math.PI, v: r(), gone: false });
    return out.filter(o => roadDist(o.x) > ROAD_W && roadDist(o.z) > ROAD_W);
}

const newStats = () => ({ banked: 0, banks: 0, maxBank: 0, t4: 0, t8: 0, probes: 0, cows: 0, barns: 0, houses: 0, cars: 0, smashes: 0, dodges: 0, surges: 0, streak: 1, survived: 0, noHit: 0, air: 0, hits: 0, close: 999, time: 0 });

export function createRun(o = {}) {
    const region = typeof o.region === 'object' ? o.region : REGIONS.find(r => r.id === o.region) || REGIONS[0];
    const seed = (o.seed === undefined ? Math.random() * 1e9 : o.seed) >>> 0, r = rng(seed ^ 0x9e37);
    const st = stats(o.levels, o.truck), twist = o.twist || 'none';
    const run = {
        region, seed, twist, st, rand: r, t: 0, phase: 'chase', events: [], first: !!o.first,
        // the truck starts on a road
        x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, dir: 0, pdir: 0, yaw: 0, y: 0, py: 0,
        hp: st.hp, held: 0, streak: 1, near: 0, band: -1, rate: 0, up: 0, safe: 0,
        probesLeft: st.probes + (twist === 'probes' ? 6 : 0), probes: [], probeWas: false,
        vort: [], airborne: [], falling: [], chunks: new Map(), ccx: 1e9, ccz: 1e9,
        life: region.life, power: twist === 'giant' ? region.s1 : region.s0, banksPower: 0,
        surge: 0, surgeT: 13 + r() * 5, surgeWarn: 0, surgeNear: 0, throwT: 5,
        hurt: 0, air: null, endT: 0, end: null, stats: newStats(), offroad: 0,
    };
    const a0 = o.first ? 0 : (r() - 0.5) * 1.2;
    for (let i = 0; i < region.vortices; i++) {
        const a = a0 + (i ? (r() < 0.5 ? 1.1 : -1.1) : 0), d = (o.first ? 105 : 125) + i * 45;
        run.vort.push({ x: Math.sin(a) * d, z: Math.cos(a) * d, px: 0, pz: 0, h: a + (r() - 0.5) * 1.6, w: 0, scale: i ? 0.8 : 1, R: 5, s: 1, main: i === 0, n: r() * 100 });
    }
    for (let i = 0; i < (region.devils || 0); i++) {
        const a = r() * 6.283;
        run.vort.push({ x: Math.sin(a) * 150, z: Math.cos(a) * 150, px: 0, pz: 0, h: r() * 6.283, w: 0, scale: 0.34, R: 2, s: 0.4, devil: true, n: r() * 100 });
    }
    sizeStorm(run);
    for (const v of run.vort) { v.px = v.x; v.pz = v.z; }
    run.yaw = run.dir = run.pdir = Math.atan2(run.vort[0].x, run.vort[0].z);
    loadChunks(run);
    return run;
}

function sizeStorm(run) {
    const k = clamp(1 - run.life / run.region.life, 0, 1), g = run.region;
    const base = run.twist === 'giant' ? g.s1 : g.s0 + (g.s1 - g.s0) * k;
    // The first storm a new player meets starts gentle.
    const soft = run.first ? 0.72 + 0.28 * clamp(run.t / 45, 0, 1) : 1;
    run.power = (base + run.banksPower) * soft;
    const dying = clamp(run.life / 3, 0, 1);
    for (const v of run.vort) {
        v.s = run.power * v.scale * (1 + 0.55 * (v.devil ? 0 : run.surge)) * (0.25 + 0.75 * dying);
        v.R = (3 + 4.6 * v.s) * (0.35 + 0.65 * dying);
    }
}

function loadChunks(run) {
    const cx = Math.floor(run.x / CHUNK), cz = Math.floor(run.z / CHUNK);
    if (cx === run.ccx && cz === run.ccz) return;
    run.ccx = cx; run.ccz = cz;
    for (const [k, c] of run.chunks) if (Math.abs(c.cx - cx) > VIEW + 1 || Math.abs(c.cz - cz) > VIEW + 1) run.chunks.delete(k);
    for (let i = -VIEW; i <= VIEW; i++) for (let j = -VIEW; j <= VIEW; j++) {
        const key = (cx + i) + ',' + (cz + j);
        if (!run.chunks.has(key)) run.chunks.set(key, { cx: cx + i, cz: cz + j, objs: chunkObjects(run.region, run.seed, cx + i, cz + j, run.twist) });
    }
    run.events.push({ e: 'chunks' });
}
function* around(run, x, z, rad) {
    const a = Math.floor((x - rad) / CHUNK), b = Math.floor((x + rad) / CHUNK), c = Math.floor((z - rad) / CHUNK), d = Math.floor((z + rad) / CHUNK);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const ch = run.chunks.get(i + ',' + j); if (ch) yield* ch.objs; }
}

// Pull of a funnel at distance d from its edge (m/s^2).
export const pullAt = (s, d) => 34 * s * Math.exp(-Math.max(0, d) / 14);
export const edge = (run, v) => Math.hypot(v.x - run.x, v.z - run.z) - v.R;
export const nearest = run => { let b = null, bd = 1e9; for (const v of run.vort) { if (v.devil) continue; const d = edge(run, v); if (d < bd) { bd = d; b = v; } } return { v: b, d: bd }; };

const hurt = (run, n, why) => {
    if (run.phase !== 'chase' || run.hurt > 0) return;
    run.hp -= n; run.hurt = 0.5; run.stats.hits++;
    run.events.push({ e: 'hit', n, why, x: run.x, z: run.z });
    if (run.hp <= 0) { run.hp = 0; run.phase = 'spin'; run.endT = 0; run.events.push({ e: 'wrecked', why }); }
};
const film = (run, amount, name, kind) => {
    run.held += amount;
    run.events.push({ e: 'film', amount, name, kind });
};

export function step(run, inp) {
    run.events.length = 0;
    if (run.phase === 'over') return run;
    run.t += DT; run.px = run.x; run.pz = run.z; run.py = run.y; run.pdir = run.dir;
    moveStorm(run);
    if (run.phase === 'air') { flyTruck(run); junk(run); return run; }
    drive(run, inp || {});
    loadChunks(run);
    liftThings(run);
    junk(run);
    if (run.phase === 'chase') money(run, inp || {});
    else {
        run.endT += DT;
        if (run.endT > 5) finish(run, 'wrecked');
    }
    return run;
}

function moveStorm(run) {
    const g = run.region, main = run.vort[0], r = run.rand;
    if (run.phase === 'chase') run.life = Math.max(0, run.life - DT);
    // surges: a warning, then a few seconds of a bigger, angrier storm
    if (run.surgeWarn > 0) {
        run.surgeWarn -= DT;
        if (run.surgeWarn <= 0) { run.surgeOn = 3.4; run.surgeNear = 0; run.events.push({ e: 'surge' }); }
    } else if (run.surgeOn > 0) {
        run.surgeOn -= DT;
        if (run.phase === 'chase' && run.band >= 2) run.surgeNear += DT;
        if (run.surgeOn <= 0) { run.surgeOn = 0; if (run.surgeNear > 1.2) { run.stats.surges++; run.events.push({ e: 'surgeFilmed' }); } }
    } else if (run.phase === 'chase') {
        run.surgeT -= DT;
        if (run.surgeT <= 0 && run.life > 7) { run.surgeWarn = 1.7; run.surgeT = 11 + r() * 7; run.events.push({ e: 'surgeWarn' }); }
    }
    const want = run.surgeOn > 0 ? 1 : 0;
    run.surge += clamp(want - run.surge, -DT * 1.4, DT * 2.2);
    sizeStorm(run);
    const fast = (run.twist === 'rush' ? 1.4 : 1) * (run.first ? 0.7 : 1);
    for (const v of run.vort) {
        v.px = v.x; v.pz = v.z;
        const dx = run.x - v.x, dz = run.z - v.z, d = Math.hypot(dx, dz);
        // it wanders, and leans toward you when you hang back
        v.n += DT;
        const wander = Math.sin(v.n * 0.53) * 0.5 + Math.sin(v.n * 1.31 + 2) * 0.35;
        const lean = d > 150 ? 1.6 : d > 85 ? 0.55 : 0.12;
        let w = wander + clamp(wrap(Math.atan2(dx, dz) - v.h), -1, 1) * lean;
        if (v.devil) w = wander * 2.4 + clamp(wrap(Math.atan2(dx, dz) - v.h), -1, 1) * (d > 110 ? 2 : 0.35);
        else if (v !== main) { // the twin keeps a gap from the main one
            const mx = v.x - main.x, mz = v.z - main.z, md = Math.hypot(mx, mz);
            if (md < 46) w = clamp(wrap(Math.atan2(mx, mz) - v.h), -1, 1) * 3;
            else if (md > 120) w = clamp(wrap(Math.atan2(-mx, -mz) - v.h), -1, 1) * 1.5;
        }
        v.h += w * DT;
        const sp = g.speed * fast * (v.devil ? 1.25 : 1) * (d > 170 ? 1 + (d - 170) / 60 : 1);
        v.x += Math.sin(v.h) * sp * DT; v.z += Math.cos(v.h) * sp * DT;
    }
}

function drive(run, inp) {
    const st = run.st, dead = run.phase !== 'chase';
    const near = nearest(run);
    // the view turns to face the closest funnel, never faster than you can follow
    if (near.v) {
        const want = Math.atan2(near.v.x - run.x, near.v.z - run.z);
        const max = 1.5 * DT * clamp((near.d + near.v.R) / 26, 0.35, 1.25);
        run.yaw = wrap(run.yaw + clamp(wrap(want - run.yaw) * 5 * DT, -max, max));
    }
    let ix = dead ? 0 : clamp(+inp.x || 0, -1, 1), iy = dead ? 0 : clamp(+inp.y || 0, -1, 1);
    let mag = Math.hypot(ix, iy); if (mag > 1) { ix /= mag; iy /= mag; mag = 1; }
    const road = onRoad(run.x, run.z), slip = run.region.slip;
    if (mag > 0.08) {
        // stick right is screen right: that's -x turn of the yaw in this frame
        const want = run.yaw + Math.atan2(-ix, iy), diff = wrap(want - run.dir);
        const v = Math.hypot(run.vx, run.vz), rate = st.turn * (v < 7 ? 1.9 : 1);
        run.dir = wrap(run.dir + clamp(diff * 9 * DT, -rate * DT, rate * DT));
    }
    const fx = Math.sin(run.dir), fz = Math.cos(run.dir);
    const top = st.speed * (road ? 1.12 : 1);
    let vf = run.vx * fx + run.vz * fz, lx = run.vx - fx * vf, lz = run.vz - fz * vf;
    const slide = Math.exp(-(dead ? 0.8 : 4.6) * slip * DT);
    lx *= slide; lz *= slide;
    if (mag > 0.08) vf += st.accel * mag * (0.55 + 0.45 * slip) * (1 - clamp(vf / (top * Math.max(0.35, mag)), -0.6, 1.4)) * DT;
    else vf *= Math.exp(-(dead ? 0.5 : 1.5) * DT);
    run.vx = fx * vf + lx; run.vz = fz * vf + lz;
    // wind: in, and around
    let pull = 0;
    for (const v of run.vort) {
        const dx = v.x - run.x, dz = v.z - run.z, d = Math.hypot(dx, dz) || 1, e = d - v.R;
        if (e > 70) continue;
        const p = pullAt(v.s, e) / st.grip * (dead ? 2.2 : 1), nx = dx / d, nz = dz / d;
        run.vx += (nx * p + nz * p * 0.5) * DT; run.vz += (nz * p - nx * p * 0.5) * DT;
        pull = Math.max(pull, p);
        if (v.devil) { if (e < 0.5) { hurt(run, 14, 'dust devil'); run.vx -= nx * 9; run.vz -= nz * 9; } continue; }
        if (e < -0.35 * v.R || (dead && e < 1)) { toss(run, v); return; }
    }
    run.pull = pull;
    run.x += run.vx * DT; run.z += run.vz * DT;
    run.hurt = Math.max(0, run.hurt - DT);
    run.offroad = road ? 0 : 1;
    collide(run);
}

function collide(run) {
    for (const o of around(run, run.x, run.z, 9)) {
        if (o.gone) continue;
        const K = KINDS[o.k], dx = run.x - o.x, dz = run.z - o.z, R = K.r + 1.3, d2 = dx * dx + dz * dz;
        if (d2 > R * R) continue;
        const d = Math.sqrt(d2) || 0.01, v = Math.hypot(run.vx, run.vz), nx = dx / d, nz = dz / d;
        if (!K.solid) {
            o.gone = true;
            if (o.k === 'cow') { run.events.push({ e: 'moo', x: o.x, z: o.z, o }); hop(run, o); continue; }
            run.vx *= 0.95; run.vz *= 0.95;
            if (o.k !== 'bush') { run.stats.smashes++; }
            run.events.push({ e: 'smash', k: o.k, x: o.x, z: o.z, o });
            continue;
        }
        const vn = run.vx * nx + run.vz * nz;
        run.x = o.x + nx * R; run.z = o.z + nz * R;
        if (vn < 0) {
            run.vx -= nx * vn * 1.35; run.vz -= nz * vn * 1.35;
            // slide round it, so a barn never traps you
            const s = nx * run.vz - nz * run.vx >= 0 ? 1 : -1;
            run.vx += -nz * s * 3; run.vz += nx * s * 3;
            if (-vn > 10) hurt(run, clamp((-vn - 6) * 0.8, 4, 16), o.k);
            if (-vn > 5) run.events.push({ e: 'bump', k: o.k, x: run.x, z: run.z, v });
        }
    }
}
// Cows step aside, unharmed and annoyed.
function hop(run, o) {
    const s = (o.x - run.x) * run.vz - (o.z - run.z) * run.vx > 0 ? 1 : -1, v = Math.hypot(run.vx, run.vz) || 1;
    const nx = run.vz / v * s, nz = -run.vx / v * s;
    run.falling.push({ k: 'cow', v: o.v, x0: o.x, z0: o.z, x: o.x + nx * 7, z: o.z + nz * 7, t: 0, T: 0.7, h: 3, rot: o.rot, soft: true, y: 0 });
}

function liftThings(run) {
    for (const v of run.vort) {
        if (v.s < 0.2) continue;
        const reach = v.R + 9 * v.s;
        for (const o of around(run, v.x, v.z, reach)) {
            if (o.gone) continue;
            const K = KINDS[o.k], d = Math.hypot(o.x - v.x, o.z - v.z);
            if (d > v.R + Math.max(0, 9 * v.s - 7 * K.lift) || v.s < K.lift * 0.55) continue;
            o.gone = true;
            run.events.push({ e: 'lift', k: o.k, x: o.x, z: o.z, o });
            if (run.airborne.length < 46) run.airborne.push({ k: o.k, v: o.v, vort: v, a: Math.atan2(o.x - v.x, o.z - v.z), rad: d, y: 0.5, t: 0, T: 5 + run.rand() * 5, up: 5 + run.rand() * 7, spin: 2 + run.rand() * 4, x: o.x, z: o.z });
            if (v.devil || run.phase !== 'chase' || !K.pay) continue;
            const e = edge(run, v);
            if (e < 62) {
                const mult = e < 20 ? 3 : e < 38 ? 2 : 1;
                let pay = K.pay * mult * run.st.cam * run.region.pay * 0.5;
                if (o.k === 'cow' && run.twist === 'cows') pay *= 3;
                if (K.name) film(run, pay, K.name, o.k); else run.held += pay;
                if (o.k === 'cow') run.stats.cows++;
                if (o.k === 'barn') run.stats.barns++;
                if (o.k === 'house') run.stats.houses++;
                if (o.k === 'car') run.stats.cars++;
            }
        }
    }
}

function junk(run) {
    // what's flying round the funnel
    for (let i = run.airborne.length - 1; i >= 0; i--) {
        const a = run.airborne[i], v = a.vort; a.t += DT;
        a.a += (3.4 - Math.min(2, a.rad * 0.05)) * DT; a.y = Math.min(70, a.y + a.up * DT);
        const want = v.R * 0.9 + 3 + a.y * 0.24; a.rad += (want - a.rad) * 1.6 * DT;
        a.x = v.x + Math.sin(a.a) * a.rad; a.z = v.z + Math.cos(a.a) * a.rad;
        if (a.t > a.T) {
            run.airborne.splice(i, 1);
            const out = a.a + 1.2, d = 40 + run.rand() * 60;
            run.falling.push({ k: a.k, v: a.v, x0: a.x, z0: a.z, x: a.x + Math.sin(out) * d, z: a.z + Math.cos(out) * d, t: 0, T: 2, h: 14, y0: a.y, rot: a.t, y: a.y });
        }
    }
    // now and then it throws one at you: the ground is marked first
    const near = nearest(run);
    if (run.phase === 'chase' && near.v && near.d < 125 && run.life > 2) {
        run.throwT -= DT;
        if (run.throwT <= 0) {
            const p = near.v.s, junky = run.twist === 'junk' ? 2 : 1;
            run.throwT = clamp(3.6 - p * 1.0, 1.0, 3.6) * (0.75 + run.rand() * 0.5) / junky * (run.first && run.t < 25 ? 2 : 1);
            const T = clamp(1.65 - p * 0.18, 1.15, 1.65), k = run.rand(), lead = 0.35 + 0.65 * k;
            const sx = (run.rand() - 0.5) * 11, sz = (run.rand() - 0.5) * 11;
            let src = run.airborne.findIndex(a => a.vort === near.v && KINDS[a.k].solid && a.y > 8);
            const o = src >= 0 ? run.airborne.splice(src, 1)[0] : { k: ['tree', 'car', 'hay', 'sign'][run.rand() * 4 | 0], v: run.rand(), x: near.v.x, z: near.v.z, y: 30 };
            const big = KINDS[o.k].r > 3;
            run.falling.push({ k: o.k, v: o.v, x0: o.x, z0: o.z, y0: o.y, x: run.x + run.vx * T * lead + sx, z: run.z + run.vz * T * lead + sz, t: 0, T, h: 10, rot: run.rand() * 6, y: o.y, danger: big ? 6.5 : 4.6, dmg: big ? 30 : 19 });
            run.events.push({ e: 'throw' });
        }
    }
    for (let i = run.falling.length - 1; i >= 0; i--) {
        const f = run.falling[i]; f.t += DT;
        const k = Math.min(1, f.t / f.T), y0 = f.y0 || 0;
        f.cx = f.x0 + (f.x - f.x0) * k; f.cz = f.z0 + (f.z - f.z0) * k;
        f.y = y0 * (1 - k * k) + f.h * 4 * k * (1 - k);
        if (k < 1) continue;
        run.falling.splice(i, 1);
        if (f.danger) {
            const d = Math.hypot(run.x - f.x, run.z - f.z);
            if (run.phase === 'chase') {
                if (d < f.danger) { const n = 1 / (d || 1); run.vx += (run.x - f.x) * n * 9; run.vz += (run.z - f.z) * n * 9; hurt(run, f.dmg * (0.8 + 0.2 * run.region.pay ** 0.4), f.k); }
                else if (d < f.danger + 16) { run.stats.dodges++; if (d < f.danger + 3.5) { const p = 6 * run.st.cam * run.region.pay; run.held += p; run.events.push({ e: 'dodge', amount: p }); } }
            }
        }
        run.events.push({ e: 'land', k: f.k, x: f.x, z: f.z, danger: !!f.danger, soft: !!f.soft });
    }
}

function money(run, inp) {
    const st = run.st, S = run.stats, near = nearest(run), d = near.d;
    S.time = run.t; S.close = Math.min(S.close, d);
    let b = -1; for (let i = 0; i < BANDS.length; i++) if (d < BANDS[i].r) b = i;
    if (b !== run.band) { if (b > run.band && b >= 1) run.events.push({ e: 'band', b }); run.band = b; }
    if (b >= 1) run.near += DT; else run.near = Math.max(0, run.near - DT * 1.5);
    run.streak = 1 + 2 * clamp(run.near / 22, 0, 1); S.streak = Math.max(S.streak, run.streak);
    if (b >= 0) {
        run.rate = 1.7 * BANDS[b].m * run.streak * st.cam * run.region.pay * (run.surge > 0.5 ? 1.5 : 1) * (run.twist === 'giant' ? 1.5 : 1);
        run.held += run.rate * DT;
        if (b >= 2) S.t4 += DT;
        if (b >= 3) S.t8 += DT;
    } else run.rate = 0;
    // upload: far enough out, for long enough
    if (d > st.upRadius && run.held >= 1) {
        run.up += DT / st.upTime;
        if (run.up >= 1) bank(run);
    } else run.up = Math.max(0, run.up - DT * 2);
    // probes
    if (inp.probe && !run.probeWas && run.probesLeft > 0) {
        run.probesLeft--; run.probes.push({ x: run.x - Math.sin(run.dir) * 2.6, z: run.z - Math.cos(run.dir) * 2.6, t: 0 });
        run.events.push({ e: 'probe', x: run.x, z: run.z });
    }
    run.probeWas = !!inp.probe;
    for (let i = run.probes.length - 1; i >= 0; i--) {
        const p = run.probes[i]; p.t += DT;
        let hit = false;
        for (const v of run.vort) if (!v.devil && Math.hypot(v.x - p.x, v.z - p.z) < v.R + 4.5) hit = true;
        if (hit) {
            const pay = st.probePay * run.region.pay * (0.7 + 0.5 * run.power) * (run.twist === 'probes' ? 2 : 1);
            S.probes++; S.banked += pay; run.probes.splice(i, 1);
            run.events.push({ e: 'probeIn', amount: pay, x: p.x, z: p.z });
        } else if (p.t > 1.5 && Math.hypot(run.x - p.x, run.z - p.z) < 3.4) {
            run.probesLeft++; run.probes.splice(i, 1); run.events.push({ e: 'probeBack' });
        } else if (Math.hypot(run.x - p.x, run.z - p.z) > 280) run.probes.splice(i, 1);
    }
    if (run.life <= 0) {
        if (run.held >= 1) bank(run, true);
        S.survived = 1; if (S.hits === 0) S.noHit = 1;
        finish(run, 'survived');
    }
}

function bank(run, last) {
    const S = run.stats, n = run.held * (run.twist === 'junk' ? 1.5 : 1);
    S.banked += n; S.banks++; S.maxBank = Math.max(S.maxBank, n);
    run.held = 0; run.near = 0; run.streak = 1; run.up = 0;
    run.hp = Math.min(run.st.hp, run.hp + run.st.hp * 0.12);
    if (!last) run.banksPower = Math.min(0.35, run.banksPower + 0.035);
    run.events.push({ e: 'bank', amount: n, last: !!last });
}

function toss(run, v) {
    const lost = run.held, keep = lost * 0.25;
    run.phase = 'air'; run.endT = 0; run.hp = 0; run.held = 0; run.up = 0;
    run.stats.banked += keep;
    run.air = { v, a: Math.atan2(run.x - v.x, run.z - v.z), rad: Math.max(3, Math.hypot(run.x - v.x, run.z - v.z)), y: 0.5, t: 0, fly: 1.9 + run.rand() * 0.5, sx: run.x, sz: run.z, out: null, spin: 0 };
    run.events.push({ e: 'toss', lost: lost - keep, keep });
}
function flyTruck(run) {
    const A = run.air, v = A.v; A.t += DT;
    if (!A.out) {
        A.a += 5.2 * DT; A.y += (9 + 16 * v.s ** 0.5 * A.t) * DT; A.rad += (v.R + 2 + A.y * 0.2 - A.rad) * 2.5 * DT;
        run.x = v.x + Math.sin(A.a) * A.rad; run.z = v.z + Math.cos(A.a) * A.rad; run.y = A.y;
        if (A.t > A.fly) {
            const sp = 24 + 14 * v.s + 4 * run.rand(); // the way it was going round
            A.out = { vx: Math.cos(A.a) * sp, vz: -Math.sin(A.a) * sp, vy: 15 + 6 * v.s };
        }
    } else {
        A.out.vy -= 22 * DT;
        run.x += A.out.vx * DT; run.z += A.out.vz * DT; run.y += A.out.vy * DT;
        if (run.y <= 0) {
            run.y = 0;
            if (!A.bounced) { A.bounced = true; A.out.vy = Math.min(9, -A.out.vy * 0.28); A.out.vx *= 0.55; A.out.vz *= 0.55; run.events.push({ e: 'crash', x: run.x, z: run.z }); }
            else {
                const dist = Math.hypot(run.x - A.sx, run.z - A.sz); run.stats.air = dist;
                const pay = dist * 0.12 * run.region.pay * run.st.cam; run.stats.banked += pay;
                run.events.push({ e: 'landed', dist, amount: pay, x: run.x, z: run.z });
                finish(run, 'tossed');
            }
        }
    }
    A.spin += (A.out ? 5 : 7) * DT;
    loadChunks(run);
}
function finish(run, how) {
    run.phase = 'over'; run.end = how; run.held = 0;
    run.stats.banked = Math.round(run.stats.banked);
    run.events.push({ e: 'over', how });
}
