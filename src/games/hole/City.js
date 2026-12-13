// ============================================================
// LITTLE BIG CITY — the engine: an endless city made of tiles, holes that
// swallow whatever is smaller than them, and the Crimson Rival hole that hunts.
//
// From Caleb's "Little Big City — Endless Hole" (2-player split screen), made
// into a module for any number of holes:
//
//   const w = createCity({ seed, players: [{ name, color, glint }] })
//   step(w, dt, inputs)       inputs[i] = { dx, dy } (−1..1); pushes w.events
//   botInput(w, i)            a steering input for a bot hole
//   drawView(ctx, w, i, rect) one player's camera, clipped to rect
//   sizeOf(p)                 how big a hole is (1.0× at the start)
//
// No DOM, no clocks: the shell (Play.js) owns the loop, the canvas and the
// sounds. The city is the same from the same seed, and the rival's choices
// come from the seeded generator, so every phone in an online round gets the
// same city and the same rival.
// ============================================================

export const TILE = 640;          // a city block with its roads
export const BASE_R = 22;         // a new hole
export const MAX_R = 240;
export const GRACE = 10;          // s at the start when holes can't swallow each other

const BUILDING_COLORS = ['#e8a87c', '#8eb8c9', '#e28b7d', '#ccb880', '#a79bc9', '#83b89d', '#d9c8a6', '#e3b06b'];
const SHOP_COLORS = ['#f09d82', '#7ec2b4', '#f2cc73', '#96b4e0', '#d898b7'];
const CAR_COLORS = ['#e07867', '#e8be56', '#67a9c2', '#9b8cc4', '#6bb88a', '#f09459'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
export const sizeOf = p => p.r / BASE_R;

function _rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function _hash(w, x, y, n = 0) {
    let v = Math.imul((x | 0) ^ w.seed, 0x45d9f3b) ^ Math.imul(((y + n) | 0), 0x27d4eb2d);
    v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}

// ── The world ────────────────────────────────────────────────────────────────
export function createCity({ seed = 20261212, players = [{ name: 'P1', color: '#219a70' }], rival = true } = {}) {
    const n = players.length;
    const w = {
        seed: seed | 0, tiles: new Map(), t: 0, rng: _rng(seed ^ 0x9e3779b9),
        rival: null, rivalOn: rival, rivalTimer: 4.5, rivalsEaten: 0,
        popups: [], events: [], views: players.map(() => ({ w: 400, h: 400 })),
        players: players.map((p, i) => {
            const a = n === 1 ? 0 : (i / n) * Math.PI * 2, d = n === 1 ? 0 : 140;
            const x = Math.cos(a) * d, y = Math.sin(a) * d;
            return {
                id: i, name: p.name, rim: p.color, glint: p.glint || '#ffffffaa',
                x, y, vx: 0, vy: 0, r: BASE_R, heading: 0, pulse: 0, score: 0, kos: 0,
                respawn: 0, invuln: 0, danger: 0, falling: [], best: 1,
                cam: { x, y, zoom: 0.92 },
            };
        }),
    };
    return w;
}

function _tile(w, tx, ty) {
    const id = tx + ',' + ty;
    let out = w.tiles.get(id);
    if (out) return out;
    out = [];
    const h = (x, y, k) => _hash(w, x, y, k);
    const ox = tx * TILE, oy = ty * TILE;
    // Four quadrants inside each tile: a park, shops and cottages, or one big building.
    for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {
        const qLeft = ox + 60 + qx * 268, qTop = oy + 60 + qy * 268, qSize = 252;
        const qCx = qLeft + qSize / 2, qCy = qTop + qSize / 2;
        const roll = h(tx * 7 + qx * 3, ty * 11 + qy * 5, 1);
        if (roll < 0.24) {
            out.push({ kind: 'gazebo', x: qCx, y: qCy, r: 26, color: '#e5d4b3', rot: roll * Math.PI, tier: 2 });
            for (let k = 0; k < 9; k++) {
                const a = (k / 9) * Math.PI * 2 + h(tx + k, ty - k, 2) * 0.4;
                const dist = lerp(52, 102, h(tx * 5 + k, ty * 3 + qx, 3));
                const kinds = ['tree', 'tree', 'tree', 'bench', 'lamp', 'planter'];
                const kind = kinds[Math.floor(h(tx + k * 7, ty + qy * 13, 4) * kinds.length)];
                out.push({ kind, x: qCx + Math.cos(a) * dist, y: qCy + Math.sin(a) * dist, r: { tree: 14, bench: 10, lamp: 7, planter: 10 }[kind], rot: a + Math.PI / 2, tier: 1 });
            }
        } else if (roll < 0.56) {
            for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
                const cx = qLeft + 62 + sx * 128, cy = qTop + 62 + sy * 128;
                const hv = h(tx * 13 + qx + sx, ty * 17 + qy + sy, 5);
                if (hv < 0.35) out.push({ kind: 'kiosk', x: cx, y: cy, w: 44, h: 36, r: 22, color: SHOP_COLORS[Math.floor(hv * 17) % SHOP_COLORS.length], rot: (sx + sy) % 2 === 0 ? 0 : Math.PI / 2, tier: 2 });
                else {
                    const bw = lerp(66, 86, h(tx + sx, ty + sy, 6)), bh = lerp(60, 82, h(tx - sx, ty + sy, 7));
                    out.push({ kind: 'shop', x: cx, y: cy, w: bw, h: bh, r: Math.min(bw, bh) * 0.5, color: SHOP_COLORS[Math.floor(h(tx + qx + sx, ty + qy + sy, 8) * SHOP_COLORS.length)], rot: 0, tier: 3 });
                }
            }
            for (let k = 0; k < 4; k++) {
                out.push({ kind: k % 2 === 0 ? 'tree' : 'planter', x: qLeft + lerp(16, qSize - 16, h(tx * 9 + k, ty + qx, 9)), y: qTop + lerp(16, qSize - 16, h(tx + qy, ty * 9 + k, 10)), r: k % 2 === 0 ? 13 : 9, rot: k, tier: 1 });
            }
        } else {
            const inset = lerp(24, 48, h(tx * 3 + qx, ty * 5 + qy, 11)), bw = qSize - inset * 2;
            out.push({ kind: 'building', x: qCx, y: qCy, w: bw, h: bw, r: bw * 0.48, color: BUILDING_COLORS[Math.floor(h(tx + qx * 3, ty + qy * 7, 12) * BUILDING_COLORS.length)], rot: 0, tier: 4 });
            [[qLeft + 12, qTop + 12], [qLeft + qSize - 12, qTop + 12], [qLeft + 12, qTop + qSize - 12], [qLeft + qSize - 12, qTop + qSize - 12], [qCx, qTop + 10], [qCx, qTop + qSize - 10]].forEach(([x, y], idx) => {
                const kinds = ['tree', 'lamp', 'hydrant', 'bin', 'bench', 'planter'];
                const kind = kinds[Math.floor(h(tx + idx * 5 + qx, ty + idx * 3 + qy, 13) * kinds.length)];
                out.push({ kind, x, y, r: { tree: 13, lamp: 7, hydrant: 6, bin: 8, bench: 10, planter: 10 }[kind], rot: idx * 1.1, tier: 1 });
            });
        }
    }
    // Cars, vans and buses along the roads (most of them driving), hydrants and bins.
    for (let k = 0; k < 14; k++) {
        const horiz = h(tx * 29 + k, ty * 17 + k, 20) > 0.5;
        const along = lerp(80, TILE - 80, h(tx * 19 + k, ty * 23 + k, 21));
        const lane = h(tx + k * 11, ty - k * 7, 22) > 0.5 ? 22 : TILE - 22;
        const vRoll = h(tx * 7 + k, ty * 13 + k, 23);
        let kind = 'car', r = 16, tier = 2;
        if (vRoll < 0.22) { kind = 'van'; r = 21; }
        else if (vRoll < 0.34) { kind = 'bus'; r = 27; tier = 3; }
        else if (vRoll > 0.82) { kind = vRoll > 0.91 ? 'hydrant' : 'bin'; r = kind === 'hydrant' ? 6 : 8; tier = 1; }
        const dir = lane < TILE / 2 ? 1 : -1;
        const drives = (kind === 'car' || kind === 'van' || kind === 'bus') && h(tx + k, ty - k, 25) > 0.35;
        out.push({ kind, x: ox + (horiz ? along : lane), y: oy + (horiz ? lane : along), r, color: CAR_COLORS[Math.floor(h(tx + k, ty + k, 24) * CAR_COLORS.length)],
            rot: horiz ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2), drive: drives ? (kind === 'bus' ? 28 : 42) : 0, tier });
    }
    w.tiles.set(id, out);
    return out;
}

function _bounds(cam, vw, vh) {
    const hw = vw / 2 / cam.zoom, hh = vh / 2 / cam.zoom;
    return { x0: Math.floor((cam.x - hw) / TILE) - 1, x1: Math.floor((cam.x + hw) / TILE) + 1, y0: Math.floor((cam.y - hh) / TILE) - 1, y1: Math.floor((cam.y + hh) / TILE) + 1 };
}

/** Every object in a tile some camera can see (and a margin), each once. */
function _live(w) {
    const seen = new Set(), list = [];
    w.players.forEach((p, i) => {
        const b = _bounds(p.cam, w.views[i].w, w.views[i].h);
        for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
            const id = x + ',' + y;
            if (!seen.has(id)) { seen.add(id); list.push(..._tile(w, x, y)); }
        }
    });
    if (w.tiles.size > 60 + 40 * w.players.length) {   // forget tiles far from every camera
        for (const key of w.tiles.keys()) {
            const [tx, ty] = key.split(',').map(Number);
            if (w.players.every(p => Math.abs(tx - p.cam.x / TILE) > 6 || Math.abs(ty - p.cam.y / TILE) > 6)) w.tiles.delete(key);
        }
    }
    return list;
}

// ── Rules ────────────────────────────────────────────────────────────────────
export function edible(o, holeR) {
    return holeR > (o.kind === 'building' ? o.r * 1.06 : o.kind === 'shop' ? o.r * 1.12 : o.r * 1.18);
}

const GROWTH = { hydrant: 0.16, lamp: 0.17, bin: 0.2, bench: 0.24, planter: 0.24, tree: 0.34, car: 0.68, van: 1.05, kiosk: 1.2, gazebo: 1.38, bus: 1.85, shop: 2.8, building: 5.4 };
function _growth(o, holeR) {
    // Small things barely move a big hole: hunt bigger prey.
    return (GROWTH[o.kind] || 0.18) * clamp((o.r / holeR) * 2, 0.1, 1) / (1 + (holeR - BASE_R) * 0.018);
}

function _swallowed(w, victim, by) {
    victim.r = Math.max(BASE_R, BASE_R + (victim.r - BASE_R) * 0.72);   // loses a quarter of what it grew
    victim.vx = victim.vy = 0;
    victim.respawn = 2.2; victim.invuln = 2.6; victim.danger = 0;
    const others = w.players.filter(q => q !== victim && q.respawn <= 0);
    const near = others.length ? others[Math.floor(w.rng() * others.length)] : victim;
    const a = w.rng() * Math.PI * 2;
    victim.x = near.x + Math.cos(a) * 320; victim.y = near.y + Math.sin(a) * 320;
    w.events.push({ type: 'swallowed', p: victim.id, by });
}

function _spawnRival(w) {
    const act = w.players.filter(p => p.respawn <= 0);
    const list = act.length ? act : w.players;
    const mx = list.reduce((a, p) => a + p.x, 0) / list.length, my = list.reduce((a, p) => a + p.y, 0) / list.length;
    const avg = list.reduce((a, p) => a + p.r, 0) / list.length;
    const first = w.rivalsEaten === 0, a = w.rng() * Math.PI * 2, d = first ? 760 : 880;
    const r = clamp(avg * (first ? 1.24 : 1.18 + Math.min(0.2, w.rivalsEaten * 0.04)), BASE_R * 1.22, MAX_R * 0.92);
    w.rival = { x: mx + Math.cos(a) * d, y: my + Math.sin(a) * d, vx: 0, vy: 0, r, heading: a + Math.PI, pulse: 0 };
    w.events.push({ type: 'rival', size: r / BASE_R });
}

/** One step. inputs[i] = { dx, dy }; anything missing is "let go". */
export function step(w, dt, inputs = []) {
    w.t += dt;
    const P = w.players;
    for (const p of P) {
        if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
        if (p.pulse > 0) p.pulse = Math.max(0, p.pulse - dt * 5);
        const follow = k => { p.cam.x += (p.x - p.cam.x) * (1 - Math.exp(-dt * k)); p.cam.y += (p.y - p.cam.y) * (1 - Math.exp(-dt * k)); };
        if (p.respawn > 0) { p.respawn = Math.max(0, p.respawn - dt); follow(5); continue; }
        let { dx = 0, dy = 0 } = inputs[p.id] || {};
        const mag = Math.hypot(dx, dy);
        if (mag > 1) { dx /= mag; dy /= mag; }
        const speed = 260 * Math.pow(p.r / BASE_R, 0.22), acc = 1 - Math.exp(-dt * 10);
        p.vx += (dx * speed - p.vx) * acc; p.vy += (dy * speed - p.vy) * acc;
        if (mag < 0.05) { const drag = Math.exp(-dt * 6); p.vx *= drag; p.vy *= drag; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (Math.hypot(p.vx, p.vy) > 10) p.heading = Math.atan2(p.vy, p.vx);
        const zoom = clamp(0.92 / Math.pow(p.r / BASE_R, 0.36), 0.34, 0.96);
        p.cam.zoom += (zoom - p.cam.zoom) * (1 - Math.exp(-dt * 3.5));
        follow(7);
        for (let i = p.falling.length - 1; i >= 0; i--) {   // what it ate, spinning down
            const f = p.falling[i];
            f.t += dt * 4.2; f.x = lerp(f.x, p.x, 1 - Math.exp(-dt * 12)); f.y = lerp(f.y, p.y, 1 - Math.exp(-dt * 12)); f.rot += f.spin * dt;
            if (f.t >= 1) p.falling.splice(i, 1);
        }
    }

    // The city: traffic drives, holes eat (the rival first, then whoever is closest in the list).
    const rv = w.rival;
    for (const o of _live(w)) {
        if (o.eaten) continue;
        if (o.drive) { o.x += Math.cos(o.rot) * o.drive * dt; o.y += Math.sin(o.rot) * o.drive * dt; }
        if (rv && edible(o, rv.r) && Math.hypot(o.x - rv.x, o.y - rv.y) < Math.max(rv.r * 0.85, rv.r - o.r * 0.15)) {
            o.eaten = true; rv.r = Math.min(MAX_R, rv.r + _growth(o, rv.r) * 0.45); rv.pulse = 0.8; continue;
        }
        for (const p of P) {
            if (p.respawn > 0 || !edible(o, p.r)) continue;
            if (Math.hypot(o.x - p.x, o.y - p.y) < Math.max(p.r * 0.88, p.r - o.r * 0.15)) {
                o.eaten = true;
                p.falling.push({ obj: o, x: o.x, y: o.y, rot: o.rot || 0, spin: (w.rng() > 0.5 ? 1 : -1) * (3 + w.rng() * 3), t: 0 });
                p.score += 1;
                p.r = Math.min(MAX_R, p.r + _growth(o, p.r));
                p.best = Math.max(p.best, sizeOf(p));
                p.pulse = 1;
                w.popups.push({ x: o.x, y: o.y, vy: -38, life: 1, color: p.rim, text: o.tier >= 4 ? 'HUGE!' : o.tier === 3 ? 'YUM!' : '+1' });
                w.events.push({ type: 'gulp', p: p.id, tier: o.tier });
                break;
            }
        }
    }

    // Hole eats hole: one at least 12% bigger swallows the other (not in the first GRACE seconds).
    if (w.t >= GRACE) for (const a of P) for (const b of P) {
        if (a === b || a.respawn > 0 || b.respawn > 0 || a.invuln > 0 || b.invuln > 0) continue;
        if (a.r > b.r * 1.12 && Math.hypot(a.x - b.x, a.y - b.y) < a.r * 0.8) {
            a.r = Math.min(MAX_R, a.r + clamp(b.r * 0.12, 2.5, 10)); a.score += 5; a.kos += 1; a.pulse = 1.3;
            a.best = Math.max(a.best, sizeOf(a));
            w.popups.push({ x: b.x, y: b.y, vy: -45, life: 1.4, color: a.rim, text: `${a.name} KO! 💥` });
            w.events.push({ type: 'ko', p: a.id, victim: b.id });
            _swallowed(w, b, a.name);
        }
    }

    // The Crimson Rival: hunts the nearest hole it can eat, runs from one that can eat it.
    if (w.rivalOn && !w.rival) {
        P.forEach(p => { p.danger = 0; });
        w.rivalTimer -= dt;
        if (w.rivalTimer <= 0) _spawnRival(w);
    } else if (w.rival) {
        const r = w.rival;
        r.r = Math.min(MAX_R, r.r + (0.1 + w.rivalsEaten * 0.025) * dt);
        if (r.pulse > 0) r.pulse = Math.max(0, r.pulse - dt * 4);
        let target = null, best = Infinity, flee = null;
        for (const p of P) {
            if (p.respawn > 0) { p.danger = 0; continue; }
            const d = Math.hypot(p.x - r.x, p.y - r.y);
            const threat = r.r > p.r * 1.03 && p.invuln <= 0;
            p.danger = threat ? clamp(1 - (d - r.r) / (340 + r.r * 2.2), 0, 1) * (0.78 + 0.22 * Math.sin(w.t * 9)) : 0;
            if (p.r > r.r * 1.08 && d < 520) flee = p;
            else if (d < best) { best = d; target = p; }
        }
        const focus = flee || target || P[0];
        const tx = focus.x - r.x, ty = focus.y - r.y, dist = Math.hypot(tx, ty) || 1;
        const base = 260 * Math.pow(r.r / BASE_R, 0.22);
        const sp = flee ? base * 0.76 : base * (dist > 750 ? 0.94 : 0.82);
        const ang = Math.atan2((ty / dist) * (flee ? -1 : 1), (tx / dist) * (flee ? -1 : 1)) + (flee ? Math.sin(w.t * 2.5) * 0.35 : 0);
        const acc = 1 - Math.exp(-dt * 4.5);
        r.vx += (Math.cos(ang) * sp - r.vx) * acc; r.vy += (Math.sin(ang) * sp - r.vy) * acc;
        r.x += r.vx * dt; r.y += r.vy * dt; r.heading = Math.atan2(r.vy, r.vx);
        for (const p of P) {
            if (!w.rival || p.respawn > 0) continue;
            const d = Math.hypot(p.x - r.x, p.y - r.y);
            if (r.r > p.r * 1.03 && p.invuln <= 0 && d < r.r * 0.78) _swallowed(w, p, 'the Rival');
            else if (p.r > r.r * 1.08 && d < p.r * 0.84) {
                p.r = Math.min(MAX_R, p.r + clamp(r.r * 0.14, 3.5, 13)); p.pulse = 1.4; p.score += 10;
                p.best = Math.max(p.best, sizeOf(p));
                w.rivalsEaten += 1;
                w.popups.push({ x: r.x, y: r.y, vy: -44, life: 1.5, color: p.rim, text: `${p.name} ATE THE RIVAL! 🔥` });
                w.events.push({ type: 'rivalEaten', p: p.id, n: w.rivalsEaten });
                w.rival = null; w.rivalTimer = 6;
                P.forEach(q => { q.danger = 0; });
            }
        }
    }

    for (let i = w.popups.length - 1; i >= 0; i--) { const u = w.popups[i]; u.y += u.vy * dt; u.life -= dt * 1.7; if (u.life <= 0) w.popups.splice(i, 1); }
}

/**
 * A bot hole: run from anything that can eat it, chase a hole or the rival it
 * can eat, else head for the best bite nearby. `skill` 0..1 sharpens it.
 */
export function botInput(w, i, skill = 0.55) {
    const p = w.players[i];
    if (p.respawn > 0) return { dx: 0, dy: 0 };
    const threats = [...w.players.filter(q => q !== p && q.respawn <= 0 && q.r > p.r * 1.12), ...(w.rival && w.rival.r > p.r * 1.03 ? [w.rival] : [])];
    for (const t of threats) {
        const d = Math.hypot(t.x - p.x, t.y - p.y);
        if (d < t.r + 140 + 120 * skill) return { dx: (p.x - t.x) / d, dy: (p.y - t.y) / d };
    }
    // Holes are hunted only after the grace, and only when one is near: a bot that
    // chased a kid across the city from the start would be no fun.
    const prey = [...w.players.filter(q => q !== p && w.t > GRACE + 5 && q.respawn <= 0 && q.invuln <= 0 && p.r > q.r * 1.2), ...(w.rival && p.r > w.rival.r * 1.1 ? [w.rival] : [])];
    for (const q of prey) {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < 180 + 180 * skill) return { dx: (q.x - p.x) / d, dy: (q.y - p.y) / d };
    }
    if (!p.aim || p.aim.o.eaten || w.t > p.aim.until || !edible(p.aim.o, p.r)) {
        let best = null, bestV = -1;
        const b = _bounds(p.cam, 500, 500);
        for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) for (const o of _tile(w, x, y)) {
            if (o.eaten || !edible(o, p.r)) continue;
            const d = Math.hypot(o.x - p.x, o.y - p.y);
            const v = (GROWTH[o.kind] || 0.2) / (60 + d) * (0.6 + 0.4 * w.rng());
            if (v > bestV) { bestV = v; best = o; }
        }
        p.aim = best ? { o: best, until: w.t + 2.5 } : null;
    }
    if (!p.aim) return { dx: Math.cos(w.t * 0.3 + i), dy: Math.sin(w.t * 0.3 + i) };
    const dx = p.aim.o.x - p.x, dy = p.aim.o.y - p.y, d = Math.hypot(dx, dy) || 1;
    const wob = (1 - skill) * 0.6 * Math.sin(w.t * 3 + i);
    return { dx: dx / d - wob * dy / d, dy: dy / d + wob * dx / d };
}

// ── Drawing ──────────────────────────────────────────────────────────────────
function _rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, rad);
    else { ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + h, rad); ctx.arcTo(x + w, y + h, x, y + h, rad); ctx.arcTo(x, y + h, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath(); }
}
function _box(ctx, x, y, w, h, r, fill) { ctx.fillStyle = fill; _rr(ctx, x, y, w, h, r); ctx.fill(); }
function _dot(ctx, x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function _ground(ctx, cam, vw, vh) {
    const b = _bounds(cam, vw, vh);
    for (let ty = b.y0; ty <= b.y1; ty++) for (let tx = b.x0; tx <= b.x1; tx++) {
        const x = tx * TILE, y = ty * TILE;
        ctx.fillStyle = '#9db0a6';
        ctx.fillRect(x, y, TILE, 48); ctx.fillRect(x, y + TILE - 48, TILE, 48); ctx.fillRect(x, y, 48, TILE); ctx.fillRect(x + TILE - 48, y, 48, TILE);
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2.5; ctx.setLineDash([14, 14]);
        ctx.beginPath(); ctx.moveTo(x + 48, y); ctx.lineTo(x + TILE - 48, y); ctx.moveTo(x, y + 48); ctx.lineTo(x, y + TILE - 48); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,.45)';
        for (let s = 0; s < 4; s++) { ctx.fillRect(x + 56, y + 6 + s * 10, 14, 5); ctx.fillRect(x + 6 + s * 10, y + 56, 5, 14); }
        _box(ctx, x + 48, y + 48, TILE - 96, TILE - 96, 14, '#f1efe0');
        _box(ctx, x + 58, y + 58, TILE - 116, TILE - 116, 10, '#d7e7d7');
        ctx.fillStyle = '#e8e7d8';
        ctx.fillRect(x + 58, y + TILE / 2 - 8, TILE - 116, 16); ctx.fillRect(x + TILE / 2 - 8, y + 58, 16, TILE - 116);
    }
}

function _shape(ctx, o, scale = 1, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    if (scale !== 1) ctx.scale(scale, scale);
    const k = o.kind;
    if (k === 'building') {
        const hw = o.w / 2, hh = o.h / 2;
        _box(ctx, -hw + 8, -hh + 10, o.w, o.h, 10, 'rgba(24,56,40,.16)');
        _box(ctx, -hw, -hh, o.w, o.h, 9, o.color);
        _box(ctx, -hw + 7, -hh + 7, o.w - 14, 7, 3, 'rgba(255,255,255,.32)');
        _box(ctx, -hw + o.w * 0.16, -hh + o.h * 0.2, o.w * 0.28, o.h * 0.2, 5, 'rgba(255,255,255,.45)');
        _box(ctx, -hw + o.w * 0.56, -hh + o.h * 0.54, o.w * 0.26, o.h * 0.22, 5, 'rgba(255,255,255,.28)');
        _box(ctx, -hw + o.w * 0.58, -hh + o.h * 0.18, o.w * 0.18, o.h * 0.16, 4, 'rgba(38,61,58,.25)');
        _box(ctx, -o.w * 0.09, hh - 10, o.w * 0.18, 10, 3, 'rgba(38,61,58,.38)');
    } else if (k === 'shop') {
        const hw = o.w / 2, hh = o.h / 2;
        _box(ctx, -hw + 5, -hh + 6, o.w, o.h, 8, 'rgba(24,56,40,.15)');
        _box(ctx, -hw, -hh, o.w, o.h, 7, o.color);
        _box(ctx, -hw + 6, hh - 11, o.w - 12, 9, 3, '#ffffff');
        ctx.fillStyle = 'rgba(220,82,74,.65)';
        for (let sx = -hw + 8; sx < hw - 12; sx += 12) ctx.fillRect(sx, hh - 11, 6, 9);
        _box(ctx, -hw + 8, -hh + 8, o.w - 16, o.h - 24, 5, 'rgba(255,255,255,.22)');
    } else if (k === 'kiosk') {
        const hw = o.w / 2, hh = o.h / 2;
        _box(ctx, -hw + 3, -hh + 4, o.w, o.h, 6, 'rgba(24,56,40,.14)');
        _box(ctx, -hw, -hh, o.w, o.h, 6, o.color);
        _box(ctx, -hw + 5, -hh + 5, o.w - 10, o.h - 10, 4, 'rgba(255,255,255,.35)');
    } else if (k === 'gazebo') {
        _dot(ctx, 4, 5, o.r, 'rgba(24,56,40,.14)');
        _dot(ctx, 0, 0, o.r, o.color);
        ctx.strokeStyle = '#ffffff88'; ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * o.r, Math.sin(a) * o.r); ctx.stroke(); }
        _dot(ctx, 0, 0, 5, '#c59d6d');
    } else if (k === 'car') {
        _box(ctx, -16, -9, 34, 20, 6, 'rgba(24,56,40,.16)');
        _box(ctx, -17, -9, 34, 18, 6, '#2d454c');
        _box(ctx, -15, -8, 30, 16, 5, o.color);
        _box(ctx, -6, -6, 13, 12, 3, '#cde8ea');
        ctx.fillStyle = '#fff5cc'; ctx.fillRect(12, -6, 3, 4); ctx.fillRect(12, 2, 3, 4);
    } else if (k === 'van') {
        _box(ctx, -21, -11, 44, 24, 6, 'rgba(24,56,40,.16)');
        _box(ctx, -22, -11, 44, 22, 6, o.color);
        _box(ctx, -17, -8, 22, 16, 3, 'rgba(255,255,255,.25)');
        _box(ctx, 8, -8, 9, 16, 3, '#cde8ea');
        ctx.fillStyle = '#fff5cc'; ctx.fillRect(19, -8, 3, 4); ctx.fillRect(19, 4, 3, 4);
    } else if (k === 'bus') {
        _box(ctx, -30, -13, 62, 28, 7, 'rgba(24,56,40,.18)');
        _box(ctx, -31, -13, 62, 26, 7, '#f0c44d');
        _box(ctx, -26, -10, 44, 20, 4, '#f7d87c');
        _box(ctx, 20, -10, 8, 20, 3, '#cde8ea');
        ctx.fillStyle = '#fff5cc'; ctx.fillRect(28, -9, 3, 5); ctx.fillRect(28, 4, 3, 5);
    } else if (k === 'tree') {
        _dot(ctx, 3, 4, 14, 'rgba(24,56,40,.15)'); _dot(ctx, 0, 0, 14, '#418a60'); _dot(ctx, -4, -4, 8, '#65ad7a');
    } else if (k === 'bench') {
        _box(ctx, -11, -5, 22, 10, 3, '#ab784b'); ctx.fillStyle = '#735338'; ctx.fillRect(-10, -1, 20, 2);
    } else if (k === 'lamp') {
        _dot(ctx, 3, 3, 7, 'rgba(24,56,40,.16)'); _dot(ctx, 0, 0, 6.5, '#4c635b'); _dot(ctx, 0, 0, 4, '#fff0a6');
    } else if (k === 'planter') {
        _box(ctx, -9, -8, 18, 16, 4, '#be9872'); _dot(ctx, 0, 0, 6, '#4d9966');
    } else if (k === 'hydrant') {
        _box(ctx, -5, -6, 10, 12, 3, '#dc6357'); _box(ctx, -7, -2, 14, 4, 2, '#c54942');
    } else if (k === 'bin') {
        _box(ctx, -7, -8, 14, 16, 3, '#678c85'); ctx.fillStyle = '#416962'; ctx.fillRect(-8, -8, 16, 3.5);
    }
    ctx.restore();
}

function _hole(ctx, w, p, zoom) {
    if (p.respawn > 0) return;
    const r = p.r * (1 + p.pulse * 0.08);
    ctx.save();
    if (p.invuln > 0 && Math.floor(w.t * 10) % 2 === 0) ctx.globalAlpha = 0.55;
    _dot(ctx, p.x, p.y, r + Math.max(3, r * 0.11), p.rim);
    const g = ctx.createRadialGradient(p.x - r * 0.12, p.y - r * 0.12, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, '#081014'); g.addColorStop(0.75, '#132229'); g.addColorStop(1, '#213842');
    _dot(ctx, p.x, p.y, r, g);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = Math.max(1.5, r * 0.06);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.88, Math.PI * 1.1, Math.PI * 1.65); ctx.stroke();
    _dot(ctx, p.x + Math.cos(p.heading) * r * 0.65, p.y + Math.sin(p.heading) * r * 0.65, Math.max(2.2, r * 0.09), p.glint);
    const fs = Math.max(11, Math.round(12 / Math.sqrt(zoom)));
    ctx.font = `900 ${fs}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center';
    const ly = p.y - r - Math.max(10, 10 / zoom);
    ctx.lineWidth = 3.5 / zoom; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(p.name, p.x, ly);
    ctx.fillStyle = p.rim; ctx.fillText(p.name, p.x, ly);
    ctx.restore();
}

const _rivalLook = (w, viewer) => {
    const r = w.rival;
    return r.r > viewer.r * 1.03 ? 'threat' : viewer.r > r.r * 1.08 ? 'prey' : 'even';
};
const RIVAL_COL = { threat: '#c92a3b', prey: '#1f9b72', even: '#d6972b' };

function _rival(ctx, w, viewer, zoom) {
    const rv = w.rival;
    if (!rv) return;
    const look = _rivalLook(w, viewer), r = rv.r * (1 + rv.pulse * 0.07);
    ctx.save();
    _dot(ctx, rv.x, rv.y, (r + 10) * (1 + Math.sin(w.t * (look === 'threat' ? 7 : 4)) * 0.08), look === 'threat' ? 'rgba(220,38,56,.22)' : look === 'prey' ? 'rgba(31,175,118,.24)' : 'rgba(235,168,42,.22)');
    _dot(ctx, rv.x, rv.y, r + Math.max(3, r * 0.1), RIVAL_COL[look]);
    const g = ctx.createRadialGradient(rv.x, rv.y, r * 0.1, rv.x, rv.y, r);
    g.addColorStop(0, '#14060a'); g.addColorStop(0.75, '#2b0d14'); g.addColorStop(1, look === 'threat' ? '#591622' : '#1b3a34');
    _dot(ctx, rv.x, rv.y, r, g);
    const c = Math.cos(rv.heading), s = Math.sin(rv.heading), ex = rv.x + c * r * 0.36, ey = rv.y + s * r * 0.36, es = Math.max(3, r * 0.11), sp = r * 0.26;
    const eye = look === 'threat' ? '#ff5964' : look === 'prey' ? '#aef5d2' : '#ffd166';
    _dot(ctx, ex - s * sp, ey + c * sp, es, eye); _dot(ctx, ex + s * sp, ey - c * sp, es, eye);
    ctx.font = `900 ${Math.max(12, Math.round(13 / Math.sqrt(zoom)))}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center';
    const label = `${(rv.r / BASE_R).toFixed(1)}×` + (look === 'prey' ? ' EAT!' : ''), ly = rv.y - r - Math.max(12, 12 / zoom);
    ctx.lineWidth = 4 / zoom; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(label, rv.x, ly);
    ctx.fillStyle = look === 'threat' ? '#b81d2c' : look === 'prey' ? '#157a57' : '#9c6811'; ctx.fillText(label, rv.x, ly);
    ctx.restore();
}

function _pointer(ctx, cam, tx, ty, rect, color, text) {
    const cx = rect.w / 2, cy = rect.h / 2;
    const sx = (tx - cam.x) * cam.zoom + cx, sy = (ty - cam.y) * cam.zoom + cy, pad = 28;
    if (sx > pad && sx < rect.w - pad && sy > pad && sy < rect.h - pad) return;
    const a = Math.atan2(sy - cy, sx - cx);
    const ix = clamp(cx + Math.cos(a) * (rect.w / 2 - pad), pad, rect.w - pad), iy = clamp(cy + Math.sin(a) * (rect.h / 2 - pad), pad, rect.h - pad);
    ctx.save(); ctx.translate(ix, iy);
    ctx.save(); ctx.rotate(a); ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -8); ctx.lineTo(-4, 0); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.font = '900 10px Nunito, system-ui, sans-serif'; ctx.textAlign = 'center';
    _box(ctx, -22, 11, 44, 16, 8, color); ctx.fillStyle = '#fff'; ctx.fillText(text, 0, 22.5);
    ctx.restore();
}

/**
 * One player's camera into `rect` ({ x, y, w, h, flip }): the city, every hole,
 * the rival, what's falling, popups, then the danger glow and arrows to the
 * rival and the other holes when they're off screen. `flip` turns the view
 * round for a player at the far end of a phone lying flat.
 */
export function drawView(ctx, w, i, rect) {
    const viewer = w.players[i], cam = viewer.cam;
    w.views[i] = { w: rect.w, h: rect.h };
    ctx.save();
    ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
    ctx.translate(rect.x, rect.y);
    if (rect.flip) { ctx.translate(rect.w, rect.h); ctx.rotate(Math.PI); }
    ctx.fillStyle = '#dce9dc'; ctx.fillRect(0, 0, rect.w, rect.h);

    ctx.save();
    ctx.translate(rect.w / 2, rect.h / 2); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -cam.y);
    _ground(ctx, cam, rect.w, rect.h);
    w.players.forEach(p => _hole(ctx, w, p, cam.zoom));
    _rival(ctx, w, viewer, cam.zoom);
    for (const p of w.players) {
        if (!p.falling.length || p.respawn > 0) continue;
        ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.04, 0, Math.PI * 2); ctx.clip();
        for (const f of p.falling) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); _shape(ctx, f.obj, Math.max(0.05, 1 - f.t), Math.max(0, 1 - f.t * 0.85)); ctx.restore(); }
        ctx.restore();
    }
    const hw = rect.w / 2 / cam.zoom + 180, hh = rect.h / 2 / cam.zoom + 180;
    const b = _bounds(cam, rect.w, rect.h), objs = [];
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) objs.push(..._tile(w, x, y));
    for (const pass of [0, 1]) for (const o of objs) {   // props and traffic, then the buildings over them
        if (o.eaten || (o.kind === 'building') !== (pass === 1)) continue;
        if (Math.abs(o.x - cam.x) > hw || Math.abs(o.y - cam.y) > hh) continue;
        ctx.save(); ctx.translate(o.x, o.y); if (pass === 0) ctx.rotate(o.rot || 0); _shape(ctx, o); ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.font = `900 ${Math.round(14 / Math.sqrt(cam.zoom))}px Nunito, system-ui, sans-serif`;
    for (const u of w.popups) { ctx.save(); ctx.globalAlpha = clamp(u.life, 0, 1); ctx.fillStyle = u.color; ctx.fillText(u.text, u.x, u.y); ctx.restore(); }
    ctx.restore();

    if (viewer.danger > 0.02) {
        const g = ctx.createRadialGradient(rect.w / 2, rect.h / 2, Math.min(rect.w, rect.h) * 0.25, rect.w / 2, rect.h / 2, Math.max(rect.w, rect.h) * 0.65);
        g.addColorStop(0, 'rgba(214,40,57,0)'); g.addColorStop(1, `rgba(214,40,57,${(viewer.danger * 0.55).toFixed(2)})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, rect.w, rect.h);
    }
    if (w.rival) _pointer(ctx, cam, w.rival.x, w.rival.y, rect, RIVAL_COL[_rivalLook(w, viewer)], `${(w.rival.r / BASE_R).toFixed(1)}×`);
    w.players.forEach(p => { if (p !== viewer && p.respawn <= 0) _pointer(ctx, cam, p.x, p.y, rect, p.rim, p.name.slice(0, 6)); });
    if (viewer.respawn > 0) {
        ctx.fillStyle = 'rgba(20,35,32,.45)'; ctx.fillRect(0, 0, rect.w, rect.h);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 22px Nunito, system-ui, sans-serif';
        ctx.fillText(`Swallowed! Back in ${Math.ceil(viewer.respawn)}…`, rect.w / 2, rect.h / 2 + 6);
    }
    ctx.restore();
}

/** Probes: where everyone is and how big. */
export function debugState(w) {
    return { t: +w.t.toFixed(2), tiles: w.tiles.size, rival: w.rival ? +(w.rival.r / BASE_R).toFixed(2) : 0,
             players: w.players.map(p => ({ size: +sizeOf(p).toFixed(2), score: p.score, x: Math.round(p.x), y: Math.round(p.y), respawn: p.respawn })) };
}
