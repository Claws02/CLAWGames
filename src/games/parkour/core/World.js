// ============================================================
// WORLD — compile a course, step it one fixed frame, snapshot it.
//
// Pure: no DOM, no Math.random, no clocks, no Math.sin/cos (only + − × ÷ and
// sqrt, which every engine rounds the same way). The game, the solver, the
// ghost replay and the QA probe all run THIS step(), so a route the checker
// proves is a route the player can run.
//
//   compile(level)          → world { L (static), s (state) }
//   step(world, input)      → events[]   (one frame, DT seconds)
//   snapshot(s) / restore(w, snap) / hashState(w)
//   toFlag(w)               → events[] | null   (the ↺ button: back to the last flag)
//
// input = { l, r, u, d, j }  booleans.
// Coordinates: tiles, x right, y DOWN (row 0 is the top of the map).
// Gravity can flip (flip zones): p.g = +1 falls down, −1 falls up. "Grounded"
// means standing on whatever gravity pulls you toward.
// ============================================================
import { DT, P, BOUNCE, SLIP, SWING, GRAV, TOYS, TILE, SOLID_TILES, TICK_TILES, COLORS } from './Rules.js';

const EPS = 1e-6;
export const NO_INPUT = Object.freeze({ l: false, r: false, u: false, d: false, j: false });
const TYPES = ['spring', 'cannon', 'fan', 'magnet', 'rope', 'vine', 'mover', 'seesaw', 'lowg', 'flip', 'coin', 'flag', 'portal', 'sign', 'bumper', 'bubble', 'train', 'plane', 'pogo', 'rack', 'button', 'gate', 'hook', 'duck', 'warp', 'slide', 'tube', 'wheel', 'hammer', 'dropper', 'crusher', 'boost', 'mine', 'shooter', 'saw', 'ball', 'chase', 'glass', 'barrel', 'lever', 'plate', 'door', 'key', 'lock', 'crate'];
/** Things you ride on top of: toy cars, elevators, trains. */
const isRide = d => !!d && (d.type === 'mover' || d.type === 'train' || d.type === 'duck');

// ── Compile ─────────────────────────────────────────────────────────────────
export function compile(level) {
    const map = level.map;
    const H = map.length, W = map[0].length;
    const grid = map.map(row => row.split(''));
    let start = null;
    const goals = [], crumbles = [], ticks = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = grid[y][x];
        if (c === TILE.START) { start = { x, y }; grid[y][x] = TILE.EMPTY; }
        if (c === TILE.GOAL) goals.push({ x, y });
        if (c === TILE.CRUMBLE) crumbles.push(y * W + x);
        if (TICK_TILES.has(c)) ticks.push(y * W + x);
    }
    const dev = {};
    for (const t of TYPES) dev[t] = [];
    const byId = {};
    (level.devices || []).forEach((d, i) => {
        const id = d.id || `${d.type}${i}`;
        const o = { ...d, id };
        (dev[o.type] ||= []).push(o);
        byId[id] = o;
    });
    // Jack-in-the-boxes are solid blocks you land on.
    const owned = new Map();
    for (const sp of dev.spring) owned.set(sp.y * W + sp.x, sp);
    // Toy trains loop along a path: precompute its segments; they ride like any mover.
    for (const tr of dev.train) {
        const pts = tr.path, seg = [];
        let len = 0;
        for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length];
            const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy);
            seg.push({ x: a[0], y: a[1], dx, dy, len: l });
            len += l;
        }
        tr._seg = seg; tr._len = len || 1;
        tr.x = pts[0][0]; tr.y = pts[0][1];
        tr.period = Math.max(2, Math.round(tr._len / (tr.speed * DT)));
        dev.mover.push(tr);
    }
    // Rubber duck boats ride like movers (and bob, and some sink).
    for (const dk of dev.duck) dev.mover.push(dk);
    // A toy Ferris wheel: its seats are little platforms riding round a circle (a 24-sided loop, from a
    // fixed table so every engine agrees), evenly spaced in time; they stay upright, so you stand on them.
    for (const wh of dev.wheel) {
        const n = Math.max(1, Math.round(wh.seats)), per = Math.max(2, Math.round(wh.period)), dir = wh.dir === -1 ? -1 : 1;
        const pts = [];
        for (let i = 0; i < 24; i++) { const u = RING[(dir > 0 ? i : 24 - i) % 24]; pts.push([wh.x + wh.r * u[0] - wh.w / 2, wh.y + wh.r * u[1]]); }
        wh._seats = [];
        for (let k = 0; k < n; k++) {
            const seat = { type: 'train', id: `${wh.id}-${k + 1}`, seat: wh.id, path: pts, w: wh.w, phase: Math.round((k * per) / n) };
            const seg = []; let len = 0;
            for (let i = 0; i < pts.length; i++) {
                const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy);
                seg.push({ x: a[0], y: a[1], dx, dy, len: l }); len += l;
            }
            seat._seg = seg; seat._len = len; seat.period = per; seat.speed = len / (per * DT);
            seat.x = pts[0][0]; seat.y = pts[0][1];
            dev.mover.push(seat); byId[seat.id] = seat; wh._seats.push(seat);
        }
    }
    // Playground slides: a straight chute from the top end down to `to`.
    for (const sl of dev.slide) {
        sl._dir = Math.sign(sl.to[0] - sl.x) || 1;
        sl._x0 = Math.min(sl.x, sl.to[0]); sl._x1 = Math.max(sl.x, sl.to[0]);
        sl._m = (sl.to[1] - sl.y) / ((sl.to[0] - sl.x) || 1);
        sl._c = 1 / Math.sqrt(1 + sl._m * sl._m);              // how much of its length is across
    }
    // Marble tubes: their centre line, measured.
    for (const tb of dev.tube) {
        const seg = []; let len = 0;
        for (let i = 0; i + 1 < tb.path.length; i++) {
            const a = tb.path[i], b = tb.path[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy);
            seg.push({ x: a[0], y: a[1], dx, dy, len: l }); len += l;
        }
        tb._seg = seg; tb._len = len || 1;
    }
    // Warp toy boxes are solid boxes you land on.
    const boxes = dev.warp.length ? new Map() : null;
    for (const b of dev.warp) boxes.set(b.y * W + b.x, b);
    // Where each ride goes (the solver keys its phase only near here).
    for (const m of dev.mover) {
        const xs = m.path ? m.path.map(q => q[0]) : [m.x, m.to[0]], ys = m.path ? m.path.map(q => q[1]) : [m.y, m.to[1]];
        m._box = { x0: Math.min(...xs), x1: Math.max(...xs) + m.w, y0: Math.min(...ys), y1: Math.max(...ys) };
    }
    // Toy-castle gates: which cells each one fills.
    const gateCell = dev.gate.length ? new Map() : null;
    for (const g of dev.gate) for (let y = g.y; y < g.y + g.h; y++) for (let x = g.x; x < g.x + g.w; x++) gateCell.set(y * W + x, g);
    // Glass panes: which cells each one fills (solid until smashed).
    const glassCell = dev.glass.length ? new Map() : null;
    for (const g of dev.glass) for (let y = g.y; y < g.y + g.h; y++) for (let x = g.x; x < g.x + g.w; x++) glassCell.set(y * W + x, g);
    // The Puzzle Wing: doors and locks fill cells; levers, plates, keys and locks each get a bit; colours an index.
    const doorCell = dev.door.length ? new Map() : null, lockCell = dev.lock.length ? new Map() : null;
    for (const d of dev.door) for (let y = d.y; y < d.y + d.h; y++) for (let x = d.x; x < d.x + d.w; x++) doorCell.set(y * W + x, d);
    for (const d of dev.lock) for (let y = d.y; y < d.y + d.h; y++) for (let x = d.x; x < d.x + d.w; x++) lockCell.set(y * W + x, d);
    for (const t of ['lever', 'plate', 'door', 'key', 'lock']) dev[t].forEach((d, i) => { d._i = i; d._c = Math.max(0, COLORS.indexOf(d.color || 'yellow')); });
    const puzzle = ['lever', 'plate', 'door', 'key', 'lock', 'crate'].some(t => dev[t].length);
    // Spike chases: how far each one sweeps.
    for (const c of dev.chase) c._len = c.dir === 'u' || c.dir === 'd' ? c.h : c.w;
    // Tick-tock blocks: the beat, and the cells near enough to one that its phase matters.
    const tick = Math.max(2, Math.round(level.tick?.period || TOYS.TICK));
    const nearTick = ticks.length ? new Uint8Array(W * H) : null;
    for (const k of ticks) {
        const tx = k % W, ty = (k - tx) / W;
        for (let y = Math.max(0, ty - 6); y <= Math.min(H - 1, ty + 6); y++) for (let x = Math.max(0, tx - 8); x <= Math.min(W - 1, tx + 8); x++) nearTick[y * W + x] = 1;
    }
    // Dart shooters: how far each one's darts fly (to the first wall along its line).
    for (const sh of dev.shooter) {
        const v = DART_DIR[sh.dir] || DART_DIR.r;
        sh._v = v;
        sh._x0 = sh.x + 0.5 + v[0] * 0.5; sh._y0 = sh.y + 0.5 + v[1] * 0.5;
        let n = 0, tx = sh.x + v[0], ty = sh.y + v[1];
        while (n < 60 && tx >= 0 && tx < W && ty >= 0 && ty < H && !SOLID_TILES.has(grid[ty][tx])) { n++; tx += v[0]; ty += v[1]; }
        sh._range = Math.max(0, n - TOYS.DART_LEN);
    }
    // The loop length of everything that moves on its own (movers, sweeping cannons):
    // the solver keys states by the phase within it.
    let cycle = 1;
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    for (const d of [...dev.mover, ...dev.vine.filter(v => v.to), ...dev.hammer, ...dev.crusher, ...dev.shooter, ...dev.saw.filter(v => v.to), ...dev.ball, ...dev.gate.filter(g => g.period), ...dev.cannon.filter(c => c.aim.length > 1), ...(ticks.length ? [{ period: tick }] : [])]) {
        const per = Math.max(1, Math.round(d.period || 1));
        cycle = (cycle * per) / gcd(cycle, per);
        if (cycle > 100000) cycle = 100000;
    }
    const L = { level, W, H, grid, start, goals, crumbles, ticks, tick, nearTick, gateCell, glassCell, doorCell, lockCell, puzzle, boxes, dev, byId, owned, cycle, hub: level.kind === 'hub' };
    const w = { L, s: null };
    w.s = initialState(L);
    return w;
}

function initialState(L) {
    const seesaw = {};
    for (const sw of L.dev.seesaw) seesaw[sw.id] = { m: sw.tilt || 0, pm: sw.tilt || 0, w: 0 };
    return {
        t: 0, p: spawnPlayer(L, L.start.x, L.start.y, 1),
        crumble: {}, seesaw, fired: {}, blown: {}, planes: {}, gates: {}, sink: {}, snapped: {}, drops: {}, chase: {}, glass: {}, fuse: {},
        pz: freshPuzzle(L, null), checkPz: null,
        coins: 0, check: -1, checkG: 1, checkPogo: false,
        won: false, deaths: 0,
    };
}

/** Puzzle state: levers on (lv), keys taken (kt), locks open (lo) as bits; crates where they are. From a flag's save, or the start. */
function freshPuzzle(L, save) {
    let lv = 0;
    for (const d of L.dev.lever) if (d.on) lv |= 1 << d._i;
    const cr = {};
    for (const c of L.dev.crate) cr[c.id] = { x: c.x, y: c.y, mx: 0, my: 0, f: 0, n: 0, fell: 0 };
    return { lv: save ? save.lv : lv, kt: save ? save.kt : 0, lo: save ? save.lo : 0, on: 0, pl: 0, plc: 0, cr };
}

function spawnPlayer(L, tx, ty, g) {
    return {
        x: tx + (1 - P.W) / 2, y: g > 0 ? ty + 1 - P.H : ty, vx: 0, vy: 0, g,
        grounded: true, ground: 'tile', gtile: TILE.SOLID, climb: false,
        coy: 0, buf: 0, prevJ: false, jumping: false,
        rope: null, ropeR: 0, cannon: null, cf: 0, regrab: 0, wet: false, lowg: false, bubble: null, bt: 0,
        wall: 0, wallSide: 0, wallT: 0, kick: 0, plane: null, fanV: 0, pogo: false, bounced: false, warpCool: 0,
        tube: null, td: 0, tubeCool: 0, lastVine: null, vineCool: 0, vt: 0, zoom: 0, pushId: null, pushD: 0, pushF: 0, pushReq: null,
        peak: g > 0 ? ty + 1 : -ty,      // the highest point since you left the ground (along gravity)
    };
}

// ── Shapes over time (pure functions of the frame) ─────────────────────────
const smooth = u => u * u * (3 - 2 * u);
/** A mover's top-left at frame t: smooth shuttle between (x, y) and `to`. */
export function moverPos(m, t) {
    if (m.path) {
        // A train: constant speed around its loop.
        let d = ((((t + (m.phase || 0)) * m.speed * DT) % m._len) + m._len) % m._len;
        for (const g of m._seg) {
            if (d <= g.len) { const u = g.len ? d / g.len : 0; return { x: g.x + g.dx * u, y: g.y + g.dy * u }; }
            d -= g.len;
        }
        return { x: m._seg[0].x, y: m._seg[0].y };
    }
    const per = Math.max(2, m.period);
    const ph = (((t + (m.phase || 0)) % per) + per) % per;
    const u = smooth(ph < per / 2 ? ph / (per / 2) : 2 - ph / (per / 2));
    return { x: m.x + (m.to[0] - m.x) * u, y: m.y + (m.to[1] - m.y) * u };
}
/** A wave: −1 … 1 and back over `per` frames (smooth, no trig). */
const wave = (t, per) => { const u = ((t % per) + per) % per / per, tri = u < 0.5 ? u * 2 : 2 - u * 2; return smooth(tri) * 2 - 1; };
/** Where a ride's top-left is now: a mover's path, plus a duck's bobbing and how far it has sunk. */
export function ridePos(w, m, t) {
    const q = moverPos(m, t);
    if (m.type === 'duck') q.y += wave(t + (m.phase || 0) + m.x * 7, TOYS.DUCK_WAVE) * TOYS.DUCK_BOB + (w.s.sink[m.id] || 0);
    return q;
}
/** A cannon's aim at frame t, as a unit vector (sweeping cannons swing between two aims). */
export function cannonAim(c, t) {
    let ax = c.aim[0][0], ay = c.aim[0][1];
    if (c.aim.length > 1) {
        const per = Math.max(2, c.period || 120);
        const ph = (((t + (c.phase || 0)) % per) + per) % per;
        const u = smooth(ph < per / 2 ? ph / (per / 2) : 2 - ph / (per / 2));
        ax += (c.aim[1][0] - ax) * u; ay += (c.aim[1][1] - ay) * u;
    }
    const n = Math.sqrt(ax * ax + ay * ay) || 1;
    return { x: ax / n, y: ay / n };
}
/** A seesaw's surface height at x (its pivot top is at y; slope m, y down). */
export const seesawY = (sw, m, x) => sw.y + m * (x - sw.x);
/** A slide's surface height at x. */
export const slideY = (sl, x) => sl.y + sl._m * (x - sl.x);

// A circle as 24 fixed points (cos, sin of every 15°, y down: the first is due right, then clockwise).
const C15 = 0.9659258262890683, S15 = 0.25881904510252074, C30 = 0.8660254037844387, C45 = 0.7071067811865476;
const Q = [[1, 0], [C15, S15], [C30, 0.5], [C45, C45], [0.5, C30], [S15, C15]];
const RING = [...Q, ...Q.map(([c, s]) => [-s, c]), ...Q.map(([c, s]) => [-c, -s]), ...Q.map(([c, s]) => [s, -c])];
// Sine and cosine for a hammer's swing (|a| < 1.6), as plain sums: the same on every engine.
const sinP = a => { const a2 = a * a; return a * (1 - a2 / 6 * (1 - a2 / 20 * (1 - a2 / 42 * (1 - a2 / 72 * (1 - a2 / 110))))); };
const cosP = a => { const a2 = a * a; return 1 - a2 / 2 * (1 - a2 / 12 * (1 - a2 / 30 * (1 - a2 / 56 * (1 - a2 / 90)))); };
/** A swinging hammer at frame t: its swing angle (0 = hanging straight down) and where its head is. */
export function hammerAt(h, t) {
    const a = (h.amp || 0) * wave(t + (h.phase || 0), Math.max(2, h.period));
    return { a, x: h.x + h.len * sinP(a), y: h.y + h.len * cosP(a) };
}
/** A point along a marble tube, d tiles from its mouth (the end once d passes its length). */
const DART_DIR = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
const phaseOf = (d, t) => { const per = Math.max(2, Math.round(d.period)); return ((((t + (d.phase || 0)) % per) + per) % per); };
/** How many frames a gate has left open (0 = shut): a timed shutter by the clock, a castle gate by its button. */
export function gateLeft(w, g) {
    if (g.period) { const ph = phaseOf(g, w.s.t); return ph < g.open ? g.open - ph : 0; }
    return w.s.gates[g.id] || 0;
}
/** A crusher's top-left at frame t: waits up, slams to `to`, holds, lifts slowly back. Also how far down it is (0…1). */
export function crusherAt(c, t) {
    const per = Math.max(2, Math.round(c.period)), slam = c.slam || TOYS.CRUSH_SLAM, hold = c.hold || TOYS.CRUSH_HOLD, rise = c.rise || TOYS.CRUSH_RISE;
    const rest = Math.max(0, per - slam - hold - rise);
    let k = phaseOf(c, t), u;
    if (k < rest) u = 0;
    else if ((k -= rest) < slam) { const a = (k + 1) / slam; u = a * a; }
    else if ((k -= slam) < hold) u = 1;
    else { k -= hold; u = 1 - Math.min(1, (k + 1) / rise); }
    return { x: c.x + (c.to[0] - c.x) * u, y: c.y + (c.to[1] - c.y) * u, u, warn: u === 0 && phaseOf(c, t) >= rest - 30 };
}
/** The darts a shooter has in the air at frame t: their middles. */
export function dartsAt(sh, t) {
    const out = [], sp = (sh.speed || TOYS.DART_SPEED) * DT, per = Math.max(2, Math.round(sh.period));
    for (let a = phaseOf(sh, t); a * sp <= sh._range; a += per) {
        const d = a * sp + TOYS.DART_LEN / 2;
        out.push({ x: sh._x0 + sh._v[0] * d, y: sh._y0 + sh._v[1] * d });
    }
    return out;
}
/** A falling spike's box right now (it hangs in its tile, then drops). */
export function dropBox(w, d) {
    const st = w.s.drops[d.id];
    return { x: d.x + 0.15, y: d.y + 0.05 + (st && st.st === 2 ? st.y : 0), w: 0.7, h: 0.85, st: st ? st.st : 0, f: st ? st.f : 0 };
}
/** A buzzsaw's middle at frame t (sliding along its rail, if it has one). */
export function sawAt(v, t) { return v.to ? moverPos(v, t) : { x: v.x, y: v.y }; }
/** A wrecking ball's middle at frame t (it swings like a hammer, on a long chain). */
export const ballAt = (b, t) => hammerAt(b, t);
/** The spikes a chase has swept so far, as a box (null before it starts). */
export function chaseBox(w, c) {
    const st = w.s.chase?.[c.id];
    if (!st || st.d <= 0) return null;
    const d = st.d;
    if (c.dir === 'r') return { x: c.x, y: c.y, w: d, h: c.h };
    if (c.dir === 'l') return { x: c.x + c.w - d, y: c.y, w: d, h: c.h };
    if (c.dir === 'u') return { x: c.x, y: c.y + c.h - d, w: c.w, h: d };
    return { x: c.x, y: c.y, w: c.w, h: d };
}
/** Is a barrel standing (not blown, not about to blow)? */
export const barrelUp = (w, b) => !(b.id in w.s.fuse) && !(b.id in w.s.fired && w.s.t - w.s.fired[b.id] < TOYS.BARREL_BACK);
/** Is a glass pane whole? */
export const glassUp = (w, g) => !(g.id in (w.s.glass || {}));
export function tubeAt(tb, d) {
    let r = Math.max(0, d);
    for (const g of tb._seg) {
        if (r <= g.len) { const u = g.len ? r / g.len : 0; return { x: g.x + g.dx * u, y: g.y + g.dy * u }; }
        r -= g.len;
    }
    const last = tb.path[tb.path.length - 1];
    return { x: last[0], y: last[1] };
}

// ── Queries ─────────────────────────────────────────────────────────────────
export function tileAt(L, x, y) {
    if (x < 0 || x >= L.W || y < 0) return TILE.SOLID;   // side walls + the top are solid
    if (y >= L.H) return TILE.EMPTY;                      // below the map = falling out
    return L.grid[y][x];
}
/** Is a tick-tock block of this colour solid at frame t? Red the first half of each beat, blue the second. */
export const tickOn = (L, tile, t) => ((t % L.tick) < L.tick / 2) === (tile === TILE.TICK_RED);
/** Is tile (x, y) solid right now (map, fallen ABC blocks, jack-in-the-boxes, tick-tock blocks on their beat)? */
export function solidAt(w, x, y) {
    const t = tileAt(w.L, x, y);
    if (w.L.gateCell && x >= 0 && x < w.L.W && y >= 0 && y < w.L.H) {
        // A closed gate is a wall (and, like a tick-tock block, lets you out if it shuts around you).
        const k = y * w.L.W + x, g = w.L.gateCell.get(k);
        if (g && !(gateLeft(w, g) > 0)) return !w.ghost?.has(k);
    }
    if (w.L.glassCell && x >= 0 && x < w.L.W && y >= 0 && y < w.L.H) {
        const g = w.L.glassCell.get(y * w.L.W + x);
        if (g) return glassUp(w, g);
    }
    if (w.L.puzzle && x >= 0 && x < w.L.W && y >= 0 && y < w.L.H) {
        // Crates (where they're going, while they slide), shut colour doors (they let you out if they shut around you), locked boxes.
        if (crateAt(w, x, y, false)) return true;
        const k = y * w.L.W + x, d = w.L.doorCell?.get(k);
        if (d && !doorOpen(w, d)) return !w.ghost?.has(k);
        const lk = w.L.lockCell?.get(k);
        if (lk && !((w.s.pz.lo >> lk._i) & 1)) return true;
    }
    if (t === TILE.CRUMBLE) return (w.s.crumble[y * w.L.W + x]?.st || 0) < 2;
    // A tick-tock block that comes on around you lets you out first (w.ghost: the ones you were inside at the start of the frame).
    if (t === TILE.TICK_RED || t === TILE.TICK_BLUE) return tickOn(w.L, t, w.s.t) && !w.ghost?.has(y * w.L.W + x);
    if (SOLID_TILES.has(t)) return true;
    return w.L.owned.has(y * w.L.W + x) || !!w.L.boxes?.has(y * w.L.W + x);
}
/** Is a colour on (a lever of that colour on, or a plate of it pressed)? */
export const colourOn = (w, c) => ((w.s.pz.on >> c) & 1) === 1;
/** Is a colour door open right now? */
export const doorOpen = (w, d) => colourOn(w, d._c) !== !!d.shut;
/** Is a locked box open? */
export const lockOpen = (w, d) => ((w.s.pz.lo >> d._i) & 1) === 1;
/** Keys of colour c in your pocket (taken, not yet used on a lock). */
export function keysHeld(w, c) {
    const { L, s } = w;
    let n = 0;
    for (const k of L.dev.key) if (k._c === c && (s.pz.kt >> k._i) & 1) n++;
    for (const k of L.dev.lock) if (k._c === c && (s.pz.lo >> k._i) & 1) n--;
    return n;
}
/** Where a crate is drawn: its tile, or part-way to the next one while it slides or falls. */
export function crateBox(w, c) {
    const st = w.s.pz.cr[c.id], u = st.n ? st.f / st.n : 0;
    return { x: st.x + st.mx * u, y: st.y + st.my * u };
}
/**
 * The crate in cell (x, y), or null. `both`: a moving crate fills where it's from AND where it's going (for
 * crates and the floor under them); otherwise only where it's going (you follow a crate you push).
 */
function crateAt(w, x, y, both) {
    const cr = w.s.pz.cr;
    for (const id in cr) {
        const st = cr[id];
        if (st.n ? (st.x + st.mx === x && st.y + st.my === y) || (both && st.x === x && st.y === y) : st.x === x && st.y === y) return id;
    }
    return null;
}
const isWaterTile = (L, x, y) => tileAt(L, x, y) === TILE.WATER;
const isLadder = (L, x, y) => tileAt(L, x, y) === TILE.LADDER;
const overlaps = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
const playerOver = (p, x, y, w = 1, h = 1) => overlaps(p.x, p.y, P.W, P.H, x, y, w, h);
const inRect = (px, py, d) => px >= d.x && px < d.x + d.w && py >= d.y && py < d.y + d.h;

/** The door (portal) the hero is standing at, or null. Hub only. */
export function portalHere(w) {
    for (const pt of w.L.dev.portal) if (playerOver(w.s.p, pt.x + 0.2, pt.y, 0.6, 1)) return pt;
    return null;
}
/** Put the hero on tile (tx, ty), standing: back at the door of the course just played. */
export function spawnAt(w, tx, ty) {
    Object.assign(w.s.p, spawnPlayer(w.L, tx, ty, 1));
}
/**
 * Back to the last flag on purpose (the ↺ button): like a fall, minus the
 * fall: coins, time and the pogo stick you had at the flag are kept, and it
 * isn't counted as a death. Before the first flag there's nowhere to go back
 * to: null (the game restarts the course instead).
 */
export function toFlag(w) {
    const { L, s } = w;
    if (s.check < 0) return null;
    const f = L.dev.flag[s.check];
    s.p = spawnPlayer(L, f.x, f.y, s.checkG);
    s.p.pogo = s.checkPogo;
    s.chase = {};
    if (L.puzzle) s.pz = freshPuzzle(L, s.checkPz);
    return [{ type: 'retry' }];
}
/** Coins taken so far, as a count. */
export const coinCount = s => { let n = 0; for (let b = s.coins; b; b >>= 1) n += b & 1; return n; };

// ── Devices, once per frame ─────────────────────────────────────────────────
function updateCrumbles(w) {
    const { s } = w;
    for (const k in s.crumble) {
        const c = s.crumble[k];
        if (c.st === 1 && --c.f <= 0) { c.st = 2; c.f = SWING.CRUMBLE_BACK; }
        else if (c.st === 2 && --c.f <= 0) {
            const x = k % w.L.W, y = (k - x) / w.L.W;
            if (playerOver(s.p, x, y)) c.f = 1;          // never reappear inside the hero
            else delete s.crumble[k];
        }
    }
}

function updateBubbles(w) {
    const { s } = w;
    for (const k in s.blown) if (--s.blown[k] <= 0) delete s.blown[k];
    for (const k in s.planes) if (s.p.plane !== k && --s.planes[k] <= 0) delete s.planes[k];
    for (const k in s.gates) if (--s.gates[k] <= 0) delete s.gates[k];
    // Wobbly ducks sink while you stand on them and bob back up when you're off.
    for (const dk of w.L.dev.duck) {
        if (!dk.sink) continue;
        const on = s.p.grounded && s.p.ground === dk.id;
        const d = (s.sink[dk.id] || 0) + (on ? TOYS.DUCK_SINK : -TOYS.DUCK_FLOAT) * DT;
        if (d > 0) s.sink[dk.id] = Math.min(1.3, d); else delete s.sink[dk.id];
    }
}

/** The hook the sticky hand would catch: the nearest one in range, above you or level, with nothing in between. */
function aimHook(w, p) {
    const cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    let best = null, bd = TOYS.HAND_RANGE;
    for (const h of w.L.dev.hook) {
        const dx = h.x - cx, dy = h.y - cy;
        if (dy * p.g > 0.5) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > bd || d < 0.5) continue;
        let clear = true;
        for (let k = 1; k < 16 && clear; k++) { const u = k / 16; if (solidAt(w, Math.floor(cx + dx * u), Math.floor(cy + dy * u))) clear = false; }
        if (clear) { best = h; bd = d; }
    }
    return best;
}

/** Which side (−1 left, +1 right, 0 none) a velcro wall touches the hero on. */
function velcroSide(w, p, prefer) {
    const { L } = w;
    let left = false, right = false;
    const xl = Math.floor(p.x - 0.05), xr = Math.floor(p.x + P.W + 0.05);
    for (let ty = Math.floor(p.y + 0.1); ty <= Math.floor(p.y + P.H - 0.1); ty++) {
        if (tileAt(L, xl, ty) === TILE.VELCRO) left = true;
        if (tileAt(L, xr, ty) === TILE.VELCRO) right = true;
    }
    if (left && right) return prefer || -1;
    return left ? -1 : right ? 1 : 0;
}

/** The tick-tock blocks the hero overlaps right now: they stay open for them until they're out. */
function ghostTicks(w) {
    const { L, s } = w;
    const p = s.p, g = new Set();
    for (let ty = Math.floor(p.y + EPS); ty <= Math.floor(p.y + P.H - EPS); ty++) for (let tx = Math.floor(p.x + EPS); tx <= Math.floor(p.x + P.W - EPS); tx++) {
        if (TICK_TILES.has(tileAt(L, tx, ty)) || L.gateCell?.has(ty * L.W + tx) || L.doorCell?.has(ty * L.W + tx)) g.add(ty * L.W + tx);
    }
    w.ghost = g;
}

function boxHitsSolid(w, p) {
    for (let ty = Math.floor(p.y + EPS); ty <= Math.floor(p.y + P.H - EPS); ty++) for (let tx = Math.floor(p.x + EPS); tx <= Math.floor(p.x + P.W - EPS); tx++) if (solidAt(w, tx, ty)) return true;
    return false;
}

function updateSeesaws(w) {
    const { L, s } = w;
    const p = s.p;
    for (const sw of L.dev.seesaw) {
        const st = s.seesaw[sw.id];
        st.pm = st.m;
        const riding = p.grounded && p.ground === sw.id;
        const cx = p.x + P.W / 2;
        const acc = riding ? SWING.SEESAW_PUSH * (cx - sw.x) : -SWING.SEESAW_RETURN * (st.m - (sw.tilt || 0));
        st.w += (acc - SWING.SEESAW_DAMP * st.w) * DT;
        st.m += st.w * DT;
        if (st.m > SWING.SEESAW_MAX) { st.m = SWING.SEESAW_MAX; st.w = Math.min(0, st.w); }
        if (st.m < -SWING.SEESAW_MAX) { st.m = -SWING.SEESAW_MAX; st.w = Math.max(0, st.w); }
    }
}

// ── The hero ────────────────────────────────────────────────────────────────
function respawn(w, ev, why) {
    const { L, s } = w;
    const f = s.check >= 0 ? L.dev.flag[s.check] : null;
    s.p = f ? spawnPlayer(L, f.x, f.y, s.checkG) : spawnPlayer(L, L.start.x, L.start.y, 1);
    if (f) s.p.pogo = s.checkPogo;                    // back at the flag with the pogo stick if you had it there
    s.chase = {};                                     // the spike chase waits for you to step in again
    if (L.puzzle) s.pz = freshPuzzle(L, f ? s.checkPz : null);   // levers, keys and locks as they were at the flag; crates home
    s.deaths++;
    ev.push({ type: 'death', why });
}

/** What the hero is in: balloon zone, water, fans and magnets pushing. */
function envAt(w) {
    const { L, s } = w;
    const p = s.p;
    const cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    let lowg = false;
    for (const z of L.dev.lowg) if (inRect(cx, cy, z)) { lowg = true; break; }
    const water = isWaterTile(L, Math.floor(cx), Math.floor(cy));
    return { lowg, water, cx, cy };
}

/**
 * Fans and magnets. In the air they push your speed directly; on the ground
 * they set a drift (like a belt) that you can run against. Returns the drift.
 */
function pushes(w, p, cx, cy, ground) {
    const { L } = w;
    let drift = 0;
    const capX = (ax, cap) => {
        if (ground) { drift += ax * 0.12; return; }
        p.vx += ax * DT;
        if (ax > 0 && p.vx > cap) p.vx = Math.max(cap, p.vx - ax * DT);
        if (ax < 0 && p.vx < -cap) p.vx = Math.min(-cap, p.vx - ax * DT);
    };
    for (const f of L.dev.fan) {
        if (!inRect(cx, cy, f)) continue;
        capX(f.ax, SLIP.FAN_MAX);
        const ay = f.ay * DT;
        p.vy += ay;
        if (ay > 0 && p.vy > SLIP.FAN_MAX) p.vy = Math.max(SLIP.FAN_MAX, p.vy - ay);
        if (ay < 0 && p.vy < -SLIP.FAN_MAX) p.vy = Math.min(-SLIP.FAN_MAX, p.vy - ay);
    }
    for (const m of L.dev.magnet) {
        const dx = m.x - cx, dy = m.y - cy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= m.r || d < 0.05) continue;
        const nx = dx / d, ny = dy / d;
        if (ground) drift += m.pull * nx * 0.12;
        else p.vx += m.pull * nx * DT;
        p.vy += m.pull * ny * DT;
        const toward = p.vx * nx + p.vy * ny;
        if (toward > SLIP.MAGNET_MAX) { p.vx -= (toward - SLIP.MAGNET_MAX) * nx; p.vy -= (toward - SLIP.MAGNET_MAX) * ny; }
    }
    return Math.max(-SLIP.FAN_MAX, Math.min(SLIP.FAN_MAX, drift));
}

const approach = (v, target, a) => (v < target ? Math.min(target, v + a) : Math.max(target, v - a));

function inCannon(w, input, jEdge, ev) {
    const { L, s } = w;
    const p = s.p, c = L.byId[p.cannon];
    p.x = c.x + 0.5 - P.W / 2; p.y = c.y + 0.5 - P.H / 2; p.vx = 0; p.vy = 0;
    p.cf++;
    if (jEdge && p.cf >= 4) p.buf = BOUNCE.CANNON_HOLD;        // a press while loading fires when ready
    if (p.cf >= BOUNCE.CANNON_HOLD && (jEdge || p.buf > 0)) {
        const a = cannonAim(c, s.t);
        const v = BOUNCE.CANNON_V * (c.power || 1);
        p.vx = a.x * v; p.vy = a.y * v;
        p.x += a.x * 0.6; p.y += a.y * 0.6;
        p.cannon = null; p.regrab = 20; p.jumping = false; p.buf = 0; p.grounded = false; p.coy = 0;
        s.fired[c.id] = s.t;
        ev.push({ type: 'cannon_fire', id: c.id });
    }
}

/** Inside a marble tube: you zoom along it (nothing you press matters) and shoot out of its far end. */
function inTube(w, ev) {
    const { L } = w;
    const p = w.s.p, tb = L.byId[p.tube];
    p.td += TOYS.TUBE_SPEED * DT;
    if (p.td < tb._len) {
        const q = tubeAt(tb, p.td);
        p.x = q.x - P.W / 2; p.y = q.y - P.H / 2; p.vx = 0; p.vy = 0;
        return;
    }
    const g = tb._seg[tb._seg.length - 1], n = g.len || 1, ux = g.dx / n, uy = g.dy / n, v = TOYS.TUBE_OUT * (tb.power || 1);
    const end = tb.path[tb.path.length - 1];
    p.x = end[0] + ux * 0.4 - P.W / 2; p.y = end[1] + uy * 0.4 - P.H / 2;
    p.vx = ux * v; p.vy = uy * v;
    p.tube = null; p.tubeCool = TOYS.TUBE_COOL; p.regrab = 12;
    p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0;
    p.peak = p.g > 0 ? p.y + P.H : -p.y;
    ev.push({ type: 'tube_out', id: tb.id });
}

/** Where a vine's peg is now: fixed, or riding its rail (to + period, eased like a toy car). */
export function vineAnchor(R, t) { return R.to ? moverPos(R, t) : { x: R.x, y: R.y }; }

/**
 * Hanging on a jungle vine. A real rope: it only pulls. HOLD JUMP to hang on; let go to fly with the
 * swing's speed. ◀ ▶ pushes along the swing: the way you're swinging builds it, the other way brakes.
 * Swing up past the peg and the rope goes slack (you fly free, still holding it) until it snaps tight
 * again, and the jolt takes the speed along the rope away. A breakaway vine (snap) gives way after
 * `snap` frames; a vine on a rail (to + period) carries its peg, and you, along.
 */
function onVine(w, input, ev) {
    const { L, s } = w;
    const p = s.p, R = L.byId[p.rope];
    p.vt++;
    if (!input.j) {
        // Let go: off you fly with the swing's speed, and a little lift.
        p.rope = null; p.vx *= SWING.VINE_FLING; p.vy = p.vy * SWING.VINE_FLING - p.g * SWING.VINE_UP;
        p.lastVine = R.id; p.vineCool = SWING.VINE_REGRAB; p.jumping = false; p.buf = 0;
        p.peak = p.g > 0 ? p.y + P.H : -p.y;
        ev.push({ type: 'fling', id: R.id });
        return;
    }
    if (R.snap && p.vt >= R.snap) {
        // A frayed vine gives way: you keep your speed and fall.
        s.snapped[R.id] = SWING.VINE_GROW;
        p.rope = null; p.lastVine = R.id; p.vineCool = SWING.VINE_REGRAB;
        p.peak = p.g > 0 ? p.y + P.H : -p.y;
        ev.push({ type: 'snap', id: R.id });
        return;
    }
    const A = vineAnchor(R, s.t), A0 = vineAnchor(R, s.t - 1);
    const avx = (A.x - A0.x) / DT, avy = (A.y - A0.y) / DT;
    const prev = { x: p.x, y: p.y };
    let cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    let dx = cx - A.x, dy = cy - A.y, d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    const dir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    const taut0 = d >= p.ropeR - 0.05, cy0 = cy, s0 = (p.vx - avx) ** 2 + (p.vy - avy) ** 2;
    let pumpW = 0;
    p.vy += P.G * p.g * DT;
    if (taut0 && dir) {
        // Pumping: a push along the swing (perpendicular to the rope), only while it's tight.
        const tx = dy / d, ty = -dx / d;                 // the tangent that points right under the peg
        p.vx += tx * dir * SWING.VINE_PUMP * DT; p.vy += ty * dir * SWING.VINE_PUMP * DT;
        pumpW = dir * SWING.VINE_PUMP * ((p.vx - avx) * tx + (p.vy - avy) * ty) * DT;    // the work your push does
    }
    if (!taut0) { p.vx *= 1 - SWING.VINE_DAMP * DT; p.vy *= 1 - SWING.VINE_DAMP * DT; }
    cx += p.vx * DT; cy += p.vy * DT;
    dx = cx - A.x; dy = cy - A.y; d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    if (d > p.ropeR) {
        // Tight: back onto the rope's circle, and the speed pulling away from the peg is gone.
        const nx = dx / d, ny = dy / d;
        cx = A.x + nx * p.ropeR; cy = A.y + ny * p.ropeR;
        const vr = (p.vx - avx) * nx + (p.vy - avy) * ny;
        if (vr > 0) { p.vx -= vr * nx; p.vy -= vr * ny; }
        if (taut0) {
            // Swinging on a tight rope keeps its energy (the step above alone would leak speed every
            // frame): only the drop or climb, your pumping and the gentle damping change it. A slack rope
            // snapping tight is NOT corrected: that jolt really does cost you.
            const rvx = p.vx - avx, rvy = p.vy - avy, sp = Math.sqrt(rvx * rvx + rvy * rvy);
            const want = Math.sqrt(Math.max(0, s0 + 2 * P.G * p.g * (cy - cy0) + 2 * pumpW)) * (1 - SWING.VINE_DAMP * DT);
            if (sp > 1e-4) { p.vx = avx + rvx * want / sp; p.vy = avy + rvy * want / sp; }
        }
    }
    const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (sp > SWING.VINE_MAX) { p.vx *= SWING.VINE_MAX / sp; p.vy *= SWING.VINE_MAX / sp; }
    p.x = cx - P.W / 2; p.y = cy - P.H / 2;
    if (boxHits(w, p.x, p.y)) {
        // Swung into a wall: you lose your grip there.
        p.x = prev.x; p.y = prev.y; p.vx = 0; p.vy = 0; p.rope = null;
        p.lastVine = R.id; p.vineCool = SWING.VINE_REGRAB;
        ev.push({ type: 'letgo', id: R.id });
    }
}

function onRope(w, input, jEdge, ev) {
    const { L, s } = w;
    const p = s.p, R = L.byId[p.rope];
    if (R.pull) p.ropeR = Math.max(TOYS.HAND_NEAR, p.ropeR - TOYS.HAND_PULL * DT);   // a pull hook reels you in
    const dir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    const prev = { x: p.x, y: p.y };
    p.vy += P.G * p.g * DT;
    p.vx += dir * SWING.PUMP * DT;
    p.vx *= 1 - SWING.DAMP * DT; p.vy *= 1 - SWING.DAMP * DT;
    let cx = p.x + P.W / 2 + p.vx * DT, cy = p.y + P.H / 2 + p.vy * DT;
    const dx = cx - R.x, dy = cy - R.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    const nx = dx / d, ny = dy / d;
    cx = R.x + nx * p.ropeR; cy = R.y + ny * p.ropeR;
    const vr = p.vx * nx + p.vy * ny;
    p.vx -= vr * nx; p.vy -= vr * ny;
    p.x = cx - P.W / 2; p.y = cy - P.H / 2;
    // A swing that would put the hero inside a wall stops there and lets go. A pull hook drags you
    // along the wall instead (up the face, or along the ceiling): it never drops you for touching one.
    if (boxHits(w, p.x, p.y)) {
        if (R.pull && !boxHits(w, prev.x, p.y)) { p.x = prev.x; p.vx = 0; }
        else if (R.pull && !boxHits(w, p.x, prev.y)) { p.y = prev.y; p.vy = 0; }
        else { p.x = prev.x; p.y = prev.y; p.vx = 0; p.vy = 0; p.rope = null; p.regrab = SWING.REGRAB; ev.push({ type: 'letgo', id: R.id }); return; }
    }
    // JUMP lets go. On a pull hook it hops you up off it (a full jump), and a press while it's still
    // reeling you in is kept: you hop the moment you arrive (like a cannon's press while loading).
    const reeling = R.pull && p.ropeR > TOYS.HAND_NEAR + EPS;
    if (reeling) { if (jEdge) p.buf = TOYS.HAND_KEEP; return; }
    if (jEdge || (R.pull && p.buf > 0)) {
        p.rope = null; p.vy -= p.g * (R.pull ? TOYS.HAND_HOP : SWING.LET_GO_UP); p.regrab = SWING.REGRAB; p.jumping = false; p.buf = 0;
        ev.push({ type: 'letgo', id: R.id });
    }
}

/** Would the hero's box at (x, y) overlap anything solid? */
function boxHits(w, x, y) {
    const x0 = Math.floor(x + EPS), x1 = Math.floor(x + P.W - EPS), y0 = Math.floor(y + EPS), y1 = Math.floor(y + P.H - EPS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solidAt(w, tx, ty)) return true;
    return false;
}

function inBubble(w, input, jEdge, ev) {
    const { L, s } = w;
    const p = s.p, b = L.byId[p.bubble];
    const dir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    p.bt++;
    const pop = (vy, why) => {
        p.bubble = null; p.vy = vy; p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0; p.regrab = 12;
        p.peak = p.g > 0 ? p.y + P.H : -p.y;
        ev.push({ type: 'pop', id: b.id, why });
    };
    if (jEdge && p.bt > 4) return pop(-p.g * P.JUMP_V * TOYS.BUBBLE_POP, 'jump');
    if (p.bt >= TOYS.BUBBLE_LIFE) return pop(0, 'time');
    // It drifts where you steer, floats against gravity, and fans blow it about.
    let tx = dir * TOYS.BUBBLE_STEER, ty = -p.g * (b.rise ?? TOYS.BUBBLE_RISE);
    const cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    for (const f of L.dev.fan) if (inRect(cx, cy, f)) { tx += f.ax * 0.25; ty += f.ay * 0.25; }
    p.vx = approach(p.vx, Math.max(-SLIP.FAN_MAX, Math.min(SLIP.FAN_MAX, tx)), TOYS.BUBBLE_EASE * DT);
    p.vy = approach(p.vy, Math.max(-SLIP.FAN_MAX, Math.min(SLIP.FAN_MAX, ty)), TOYS.BUBBLE_EASE * DT);
    const ox = p.x, oy = p.y;
    p.x += p.vx * DT; p.y += p.vy * DT;
    if (boxHitsSolid(w, p)) { p.x = ox; p.y = oy; p.vx = 0; pop(0, 'wall'); }       // touch anything: pop
}

/**
 * Riding a paper plane: it flies on by itself. Hold JUMP to pull up (it slows
 * down as it climbs), let go and it glides down (speeding up again). Too slow
 * and it stalls. ◀/▶ the way it flies dives; the other way lets go. Fans
 * blow it about. Touching anything ends the flight (you hop off onto it).
 */
function onPlane(w, input, jEdge, ev) {
    const { L, s } = w;
    const p = s.p, pl = L.byId[p.plane], g = p.g;
    const drop = why => {
        p.plane = null; s.planes[pl.id] = TOYS.PLANE_BACK; p.regrab = 12;
        p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0;
        p.peak = g > 0 ? p.y + P.H : -p.y;
        ev.push({ type: 'unplane', id: pl.id, why });
    };
    if (pl.dir > 0 ? input.l : input.r) { p.vy = Math.min(p.vy, 0) - g * 3; return drop('off'); }
    let sp = Math.abs(p.vx);
    const dive = pl.dir > 0 ? input.r : input.l;
    if (input.j) p.vy = Math.max(-TOYS.PLANE_CLIMB, (p.vy * g - TOYS.PLANE_LIFT * DT)) * g;
    else p.vy = approach(p.vy * g, dive ? TOYS.PLANE_DIVE : TOYS.PLANE_SINK, TOYS.PLANE_SETTLE * (dive ? 2 : 1) * DT) * g;
    // Fans carry the plane: an updraft lifts it (without costing it speed), a tailwind speeds it along.
    const cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    let carryV = 0;
    for (const f of L.dev.fan) if (inRect(cx, cy, f)) { carryV += f.lift ?? f.ay * TOYS.PLANE_FAN; sp += f.ax * pl.dir * TOYS.PLANE_FAN * DT; }
    p.fanV = approach(p.fanV || 0, carryV, 20 * DT);
    sp += (TOYS.PLANE_TRADE * p.vy * g - TOYS.PLANE_LOSS) * DT;
    if (sp < TOYS.PLANE_MIN) p.vy += g * P.G * 0.6 * DT;           // stalled: it drops
    sp = Math.max(0, Math.min(TOYS.PLANE_MAX, sp));
    p.vx = pl.dir * sp;
    const ox = p.x, oy = p.y;
    p.x += p.vx * DT;
    if (boxHitsSolid(w, p)) { p.x = ox; p.vx = 0; return drop('crash'); }
    p.y += (p.vy + p.fanV) * DT;
    if (boxHitsSolid(w, p)) { p.y = oy; p.vy = 0; p.fanV = 0; return drop('land'); }
}

function ladderMove(w, input, jEdge, dir) {
    const { L, s } = w;
    const p = s.p;
    const cx = Math.floor(p.x + P.W / 2);
    let onLadder = false;
    for (let ty = Math.floor(p.y + EPS); ty <= Math.floor(p.y + P.H - EPS); ty++) if (isLadder(L, cx, ty)) onLadder = true;
    const ladderBelow = isLadder(L, cx, Math.floor(p.y + P.H + EPS));
    if (!p.climb && p.g > 0 && ((input.u && onLadder) || (input.d && p.grounded && ladderBelow))) {
        p.climb = true; p.vx = 0; p.vy = 0; p.jumping = false;
        p.x = cx + (1 - P.W) / 2;
        if (input.d && !onLadder) p.y += 0.05;
    }
    if (!p.climb) return;
    if (jEdge) { p.climb = false; p.vy = -P.JUMP_V * P.LADDER_JUMP; p.vx = dir * P.RUN; p.jumping = true; p.buf = 0; }
    else if (!onLadder && !(input.d && ladderBelow)) p.climb = false;
    else if (dir !== 0 && !input.u && !input.d) { p.climb = false; p.vx = dir * P.RUN * 0.6; }
    else { p.vx = 0; p.vy = ((input.d ? 1 : 0) - (input.u ? 1 : 0)) * P.CLIMB; }
}

function movePlayer(w, input, ev, carry) {
    const { L, s } = w;
    const p = s.p;
    const dir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    const jEdge = input.j && !p.prevJ;
    p.prevJ = input.j;
    if (jEdge) p.buf = P.BUFFER;
    else if (p.buf > 0) p.buf--;
    if (p.regrab > 0) p.regrab--;
    if (p.kick > 0) p.kick--;
    if (p.warpCool > 0) p.warpCool--;
    if (p.tubeCool > 0) p.tubeCool--;
    if (p.vineCool > 0) p.vineCool--;
    if (p.zoom > 0) p.zoom--;
    p.bounced = false;

    if (p.tube) return inTube(w, ev);
    if (p.cannon) return inCannon(w, input, jEdge, ev);
    if (p.rope) return L.byId[p.rope].type === 'vine' ? onVine(w, input, ev) : onRope(w, input, jEdge, ev);
    if (p.bubble) return inBubble(w, input, jEdge, ev);
    if (p.plane) return onPlane(w, input, jEdge, ev);
    // The sticky hand: JUMP in the air (not a jump off the ground or a wall) fires it at a hook in range.
    if (jEdge && L.dev.hook.length && !p.grounded && p.coy <= 0 && p.wallT <= 0 && !p.climb && !p.wet && p.regrab <= 0) {
        const h = aimHook(w, p);
        if (h) {
            const dx = p.x + P.W / 2 - h.x, dy = p.y + P.H / 2 - h.y;
            p.rope = h.id; p.ropeR = Math.max(1, Math.sqrt(dx * dx + dy * dy));
            p.buf = 0; p.jumping = false;
            ev.push({ type: 'hand', id: h.id });
            return;
        }
    }

    const g = p.g;
    // Riding a toy car: it carries you.
    if (carry) { p.x += carry.dx; p.y += carry.dy; }

    const env = envAt(w);
    if (env.water !== p.wet) { p.wet = env.water; ev.push({ type: env.water ? 'splash' : 'unsplash' }); }
    if (env.water && p.pogo) { p.pogo = false; ev.push({ type: 'pogo_off', why: 'water' }); }
    p.lowg = env.lowg;
    ladderMove(w, input, jEdge, dir);

    if (!p.climb) {
        // Fans and magnets first: in the air they push, on the ground they drift you.
        const drift = pushes(w, p, env.cx, env.cy, p.grounded);
        // ── Across ──
        const run = P.RUN * (env.water ? GRAV.WATER_RUN : 1);
        const onSlide = p.grounded && L.byId[p.ground]?.type === 'slide' ? L.byId[p.ground] : null;
        if (onSlide) {
            // A slide: you can't stop on it. It speeds you up downhill (more on a steep one); ◀ ▶ only help or hold back a little.
            const sl = onSlide, steep = Math.abs(sl._m) * sl._c;
            const acc = (TOYS.SLIDE_ACC * (0.4 + steep) + dir * sl._dir * TOYS.SLIDE_PUSH) * sl._c;
            p.vx = approach(p.vx, sl._dir * TOYS.SLIDE_MAX * sl._c, Math.max(1, acc) * DT);
        } else if (p.grounded) {
            const gt = p.gtile;
            const belt = gt === TILE.BELT_L ? -SLIP.CONVEYOR : gt === TILE.BELT_R ? SLIP.CONVEYOR : 0;
            const ice = gt === TILE.ICE;
            const a = dir !== 0 ? (ice ? SLIP.ICE_ACC : P.ACC_GROUND) : (ice ? SLIP.ICE_FRICTION : P.FRICTION);
            // Just off a boost pad: the floor only drags you back to a run gently (unless you push against it).
            if (p.zoom > 0 && Math.abs(p.vx) > run && dir !== -Math.sign(p.vx)) p.vx = approach(p.vx, Math.sign(p.vx) * run, P.AIR_DRAG * 2 * DT);
            else p.vx = approach(p.vx, dir * run + belt + drift, a * DT);
        } else if (dir !== 0 && Math.sign(p.vx) === dir && Math.abs(p.vx) > run) {
            p.vx -= dir * Math.min(Math.abs(p.vx) - run, P.AIR_DRAG * DT);      // a launch keeps its speed
        } else if (dir !== 0) {
            p.vx = approach(p.vx, dir * run, P.ACC_AIR * (p.kick > 0 ? 0.25 : 1) * DT);   // just off a velcro wall: gentle steering
        } else if (Math.abs(p.vx) > run) {
            p.vx = approach(p.vx, 0, P.AIR_DRAG * DT);
        } else if (p.kick <= 0) {
            p.vx = approach(p.vx, 0, P.ACC_AIR * 0.25 * DT);
        }

        // ── Up and down ──
        let G = P.G, maxFall = P.MAX_FALL, jumpV = P.JUMP_V;
        if (env.lowg) { G *= GRAV.LOW; maxFall = GRAV.LOW_FALL; jumpV *= GRAV.LOW_JUMP; }
        if (env.water) { G *= GRAV.WATER; maxFall = GRAV.WATER_FALL; }
        p.vy += G * g * DT;
        if (g > 0) p.vy = Math.min(maxFall, p.vy); else p.vy = Math.max(-maxFall, p.vy);

        // Velcro walls: touching one in the air you slide down it slowly; JUMP kicks you off it.
        const side = !p.grounded && !env.water ? velcroSide(w, p, dir) : 0;
        p.wall = side;
        if (side) { p.wallSide = side; p.wallT = TOYS.WALL_COYOTE; } else if (p.wallT > 0) p.wallT--;
        if (side && p.vy * g > TOYS.WALL_SLIDE) p.vy = g * TOYS.WALL_SLIDE;

        if (env.water) {
            if (jEdge) {
                // Head above the surface → leap out; under it → a swim stroke.
                const headRow = Math.floor(g > 0 ? p.y + 0.25 : p.y + P.H - 0.25);
                const out = !isWaterTile(L, Math.floor(env.cx), headRow);
                p.vy = -g * (out ? GRAV.LEAP : GRAV.SWIM);
                p.grounded = false; p.coy = 0; p.buf = 0; p.jumping = out;
                ev.push({ type: out ? 'leap' : 'swim' });
            }
        } else if (p.buf > 0 && (p.grounded || p.coy > 0)) {
            p.vy = -g * jumpV;
            const dev = L.byId[p.ground];
            if (isRide(dev) && carry) { p.vx += carry.dx / DT; if (carry.dy * g < 0) p.vy += carry.dy / DT; }   // jump off a car: keep its speed (and its lift)
            if (dev && dev.type === 'seesaw') {
                const st = s.seesaw[dev.id];
                const vs = st.w * (p.x + P.W / 2 - dev.x);                       // the plank's speed under you
                if (vs < 0) p.vy += vs;                                         // a rising end throws you higher
            }
            p.grounded = false; p.coy = 0; p.buf = 0; p.jumping = true;
            ev.push({ type: 'jump' });
        } else if (p.buf > 0 && !p.grounded && p.wallT > 0) {
            p.vy = -g * TOYS.WALL_JUMP_V; p.vx = -p.wallSide * TOYS.WALL_KICK;
            p.kick = TOYS.WALL_STEER; p.jumping = true; p.buf = 0; p.wallT = 0; p.wall = 0;
            ev.push({ type: 'walljump', side: p.wallSide });
        }
        if (p.jumping && !input.j && p.vy * -g > P.JUMP_CUT) p.vy = -g * P.JUMP_CUT;
        if (p.vy * g >= 0) p.jumping = false;
    }

    // ── Move across, stop at walls ──
    p.x += p.vx * DT;
    // A Ferris wheel seat is a little gondola with sides: you can't walk off one, only jump off.
    if (p.grounded && L.byId[p.ground]?.seat) {
        const st = L.byId[p.ground], q = moverPos(st, s.t);
        if (p.x < q.x) { p.x = q.x; p.vx = Math.max(0, p.vx); } else if (p.x + P.W > q.x + st.w) { p.x = q.x + st.w - P.W; p.vx = Math.min(0, p.vx); }
    }
    {
        const y0 = Math.floor(p.y + EPS), y1 = Math.floor(p.y + P.H - EPS);
        let hit = null;
        if (p.vx > 0) {
            const tx = Math.floor(p.x + P.W - EPS);
            for (let ty = y0; ty <= y1; ty++) if (solidAt(w, tx, ty)) { p.x = tx - P.W; p.vx = 0; hit = [tx, ty, 1]; break; }
        } else if (p.vx < 0) {
            const tx = Math.floor(p.x + EPS);
            for (let ty = y0; ty <= y1; ty++) if (solidAt(w, tx, ty)) { p.x = tx + 1; p.vx = 0; hit = [tx, ty, -1]; break; }
        }
        if (L.puzzle && L.dev.crate.length) {
            // Leaning on a crate (pushing into it, standing): it slides once you've leaned long enough. One already
            // sliding away from you: you follow it, never into it.
            if (hit && dir === hit[2]) { const id = crateAt(w, hit[0], hit[1], false); if (id) p.pushReq = { id, d: dir }; }
            for (const id in s.pz.cr) {
                const st = s.pz.cr[id];
                if (!st.n || st.my) continue;
                const b = crateBox(w, L.byId[id]);
                if (!overlaps(p.x, p.y, P.W, P.H, b.x, b.y + 0.02, 1, 0.96)) continue;
                if (st.mx > 0 && p.x < b.x) { p.x = b.x - P.W; p.vx = Math.min(p.vx, 1 / (st.n * DT)); if (dir > 0) p.pushReq = { id, d: 1 }; }
                else if (st.mx < 0 && p.x > b.x) { p.x = b.x + 1; p.vx = Math.max(p.vx, -1 / (st.n * DT)); if (dir < 0) p.pushReq = { id, d: -1 }; }
            }
        }
    }

    // ── Move up/down, land ──
    const prevY = p.y;
    p.y += p.vy * DT;
    const wasGrounded = p.grounded, wasGround = p.ground;
    p.grounded = false;
    let impact = 0;
    const x0 = Math.floor(p.x + EPS), x1 = Math.floor(p.x + P.W - EPS);
    const cxT = Math.floor(p.x + P.W / 2);
    const pickTile = ty => {   // the tile you're standing on: the one under your middle if it's solid
        const kind = tx => (L.owned.has(ty * L.W + tx) ? 'spring' : L.boxes?.has(ty * L.W + tx) ? 'warp' : tileAt(L, tx, ty));
        if (solidAt(w, cxT, ty)) return kind(cxT);
        for (let tx = x0; tx <= x1; tx++) if (solidAt(w, tx, ty)) return kind(tx);
        return TILE.SOLID;
    };
    if (p.vy > 0) {
        const bottom = p.y + P.H, prevBottom = prevY + P.H;
        const ty = Math.floor(bottom);
        let land = null;
        for (let tx = x0; tx <= x1; tx++) {
            const t = tileAt(L, tx, ty);
            const oneway = g > 0 && (t === TILE.ONEWAY || (t === TILE.LADDER && !isLadder(L, tx, ty - 1) && !p.climb && !input.d));
            if (solidAt(w, tx, ty) || (oneway && prevBottom <= ty + EPS)) {
                if (!land || ty < land.y) land = { y: ty, ground: 'tile' };
            }
            // On a pogo stick, spikes are something to bounce on (off their tips).
            const tip = ty + TOYS.POGO_TIP;
            if (p.pogo && g > 0 && t === TILE.SPIKES && prevBottom <= tip + EPS && bottom >= tip && (!land || tip < land.y)) land = { y: tip, ground: 'tile', tip: true };
        }
        if (g > 0) {
            for (const m of L.dev.mover) {
                if (m.type === 'duck' && (s.sink[m.id] || 0) > TOYS.DUCK_UNDER) continue;   // gone under
                const mp = ridePos(w, m, s.t);
                const riding = wasGrounded && wasGround === m.id;
                const prevTop = ridePos(w, m, s.t - 1).y;    // where its top was a frame ago
                if (p.x < mp.x + m.w && p.x + P.W > mp.x && (riding || prevBottom <= prevTop + EPS) && bottom >= mp.y) {
                    if (!land || mp.y <= land.y) land = { y: mp.y, ground: m.id };
                }
            }
            for (const sw of L.dev.seesaw) {
                const st = s.seesaw[sw.id];
                const cx = p.x + P.W / 2;
                if (cx < sw.x - sw.half || cx > sw.x + sw.half) continue;
                const surf = seesawY(sw, st.m, cx), prevSurf = seesawY(sw, st.pm, cx);
                const riding = wasGrounded && wasGround === sw.id;
                if ((riding || prevBottom <= prevSurf + 0.05) && bottom >= surf - (riding ? 0.3 : 0)) {
                    if (!land || surf <= land.y) land = { y: surf, ground: sw.id };
                }
            }
            for (const sl of L.dev.slide) {
                const cx = p.x + P.W / 2;
                if (cx < sl._x0 || cx > sl._x1) continue;
                const surf = slideY(sl, cx), prevSurf = slideY(sl, Math.max(sl._x0, Math.min(sl._x1, cx - p.vx * DT)));
                const riding = wasGrounded && wasGround === sl.id;
                if ((riding || prevBottom <= prevSurf + 0.05) && bottom >= surf - (riding ? 0.6 : 0)) {
                    if (!land || surf <= land.y) land = { y: surf, ground: sl.id };
                }
            }
        }
        if (land) {
            p.y = land.y - P.H; impact = p.vy; p.vy = 0;
            if (g > 0) {
                p.grounded = true; p.ground = land.ground; p.climb = false;
                p.gtile = land.tip ? TILE.SPIKES : land.ground === 'tile' ? pickTile(land.y) : TILE.SOLID;
            } else p.jumping = false;
        } else if (g > 0 && wasGrounded && L.byId[wasGround]?.type === 'slide') {
            // Off the end of a slide: away you fly (flicked up if it has a lip); still over it, stay on it.
            const sl = L.byId[wasGround], cx = p.x + P.W / 2;
            if (cx >= sl._x0 && cx <= sl._x1) { p.y = slideY(sl, cx) - P.H; p.vy = 0; p.grounded = true; p.ground = sl.id; p.gtile = TILE.SOLID; }
            else if ((cx - sl.to[0]) * sl._dir > 0) {
                if (sl.lip) p.vy = Math.min(p.vy, -TOYS.SLIDE_LIP * sl.lip * Math.min(1, Math.abs(p.vx) / TOYS.SLIDE_MAX));
                ev.push({ type: 'whee', id: sl.id });
            }
        } else if (g > 0 && wasGrounded && L.byId[wasGround]?.type === 'seesaw') {
            // Walking off a tilting ruler downhill: stay on it if it's right under you.
            const sw = L.byId[wasGround], cx = p.x + P.W / 2;
            if (cx >= sw.x - sw.half && cx <= sw.x + sw.half) { p.y = seesawY(sw, s.seesaw[sw.id].m, cx) - P.H; p.vy = 0; p.grounded = true; p.ground = sw.id; }
        }
    } else if (p.vy < 0) {
        const ty = Math.floor(p.y);
        for (let tx = x0; tx <= x1; tx++) if (solidAt(w, tx, ty)) {
            p.y = ty + 1; impact = p.vy; p.vy = 0;
            if (g < 0) { p.grounded = true; p.ground = 'tile'; p.gtile = pickTile(ty); }
            else p.jumping = false;
            break;
        }
    }
    if (p.climb) p.grounded = false;
    if (p.grounded) p.coy = P.COYOTE;
    else if (wasGrounded && !p.climb && p.vy * g >= 0) p.coy = P.COYOTE - 1;
    else if (p.coy > 0) p.coy--;
    if (p.grounded && !wasGrounded) ev.push({ type: 'land', v: Math.abs(impact) });
    // How far you've fallen: feet height along gravity, from the highest point.
    const along = g > 0 ? p.y + P.H : -p.y;
    const fell = Math.max(0, along - p.peak);
    if (!p.grounded) { p.peak = Math.min(p.peak, along); return; }
    p.peak = along;
    // ── What you landed on ──
    // A warp toy box: land on it and you pop out of its twin (upside down if that one's on the ceiling).
    if (L.boxes && !wasGrounded && p.warpCool <= 0) {
        const ty = g > 0 ? Math.floor(p.y + P.H + EPS) : Math.floor(p.y - EPS);
        for (let tx = x0; tx <= x1; tx++) {
            const box = L.boxes.get(ty * L.W + tx);
            if (!box || (box.g || 1) !== g) continue;
            const to = L.byId[box.to];
            if (!to) continue;                               // (its twin's been taken away: the checker's `needs`)
            const tg = to.g || 1;
            if (tg !== g) ev.push({ type: 'flip', dir: tg < 0 ? 'up' : 'down' });
            p.g = tg;
            p.x = to.x + (1 - P.W) / 2;
            p.y = tg > 0 ? to.y - P.H - 0.02 : to.y + 1.02;
            p.vy = -tg * TOYS.WARP_POP;
            p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0; p.warpCool = TOYS.WARP_COOL;
            p.peak = tg > 0 ? p.y + P.H : -p.y;
            ev.push({ type: 'warp', from: box.id, to: to.id });
            return;
        }
    }
    if (p.gtile === TILE.SPONGE) {
        // A sponge gives back most of the speed of the fall (from its height, so the fall-speed cap doesn't blunt it).
        const vin = Math.sqrt(2 * P.G * fell);
        const v = Math.max(BOUNCE.MIN, Math.min(BOUNCE.MAX, vin * BOUNCE.KEEP + (input.j ? BOUNCE.HELD : 0)));
        p.vy = -g * v; p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0;
        ev.push({ type: 'bounce', v });
        return;
    }
    if (L.owned.size) {
        const ty = g > 0 ? Math.floor(p.y + P.H + EPS) : Math.floor(p.y - EPS);
        for (let tx = x0; tx <= x1; tx++) {
            const sp = L.owned.get(ty * L.W + tx);
            if (!sp || p.ground !== 'tile') continue;
            const v = BOUNCE.SPRING_V * (sp.power || 1);
            p.vy = -g * v; p.vx = (sp.dx || 0) * (sp.kick || 8);
            p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0;
            s.fired[sp.id] = s.t;
            ev.push({ type: 'spring', id: sp.id });
            return;
        }
    }
    // A pogo stick bounces you off whatever you land on: from the height you fell, more with JUMP held.
    if (p.pogo) {
        const vin = Math.sqrt(2 * P.G * fell);
        const v = Math.max(TOYS.POGO_MIN, Math.min(TOYS.POGO_MAX, vin * TOYS.POGO_KEEP + (input.j ? TOYS.POGO_HELD : 0)));
        p.vy = -g * v; p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0; p.bounced = true;
        ev.push({ type: 'pogo', v });
        return;
    }
    // ABC blocks start to wobble under you.
    if (L.crumbles.length) {
        const ty = g > 0 ? Math.floor(p.y + P.H + EPS) : Math.floor(p.y - EPS);
        for (let tx = x0; tx <= x1; tx++) {
            if (tileAt(L, tx, ty) !== TILE.CRUMBLE) continue;
            const k = ty * L.W + tx;
            if (!s.crumble[k]) { s.crumble[k] = { st: 1, f: SWING.CRUMBLE_SHAKE }; ev.push({ type: 'wobble', k }); }
        }
    }
}

function grabs(w, ev) {
    const { L, s } = w;
    const p = s.p;
    if (p.rope || p.cannon || p.bubble || p.plane || p.tube || p.regrab > 0) return;
    const cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    if (p.tubeCool <= 0) for (const tb of L.dev.tube) {
        // A marble tube's mouth: come close and in you go.
        const m = tb.path[0], dx = cx - m[0], dy = cy - m[1];
        if (dx * dx + dy * dy > TOYS.TUBE_GRAB * TOYS.TUBE_GRAB) continue;
        p.tube = tb.id; p.td = 0; p.vx = 0; p.vy = 0;
        p.grounded = false; p.coy = 0; p.jumping = false; p.climb = false; p.buf = 0; p.wall = 0; p.wallT = 0;
        ev.push({ type: 'tube_in', id: tb.id });
        return;
    }
    for (const pl of L.dev.plane) {
        // A paper plane on its stand: touch it and you're riding it.
        if (s.planes[pl.id] || !playerOver(p, pl.x - 1, pl.y - 0.5, 2, 0.8)) continue;
        p.plane = pl.id; s.planes[pl.id] = TOYS.PLANE_BACK;
        p.x = pl.x - P.W / 2; p.y = pl.y - P.H;
        p.vx = pl.dir * TOYS.PLANE_CRUISE; p.vy = 0;
        p.grounded = false; p.coy = 0; p.jumping = false; p.climb = false; p.buf = 0; p.wall = 0; p.wallT = 0;
        ev.push({ type: 'plane', id: pl.id });
        return;
    }
    for (const b of L.dev.bubble) {
        if (s.blown[b.id]) continue;
        const dx = cx - b.x, dy = cy - b.y;
        if (dx * dx + dy * dy > TOYS.BUBBLE_GRAB * TOYS.BUBBLE_GRAB) continue;
        p.bubble = b.id; p.bt = 0;
        p.x = b.x - P.W / 2; p.y = b.y - P.H / 2;
        p.vx *= 0.3; p.vy = 0; p.grounded = false; p.coy = 0; p.jumping = false; p.climb = false; p.buf = 0;
        s.blown[b.id] = TOYS.BUBBLE_BACK;
        ev.push({ type: 'bubble', id: b.id });
        return;
    }
    if (!p.grounded) {
        for (const R of L.dev.vine) {
            // Hold JUMP as you pass a vine to catch it, anywhere along it: the rope to your hands is how long your swing is.
            if (!w.input?.j || s.snapped[R.id] > 0) continue;
            if (R.id === p.lastVine && p.vineCool > 0) continue;
            const A = vineAnchor(R, s.t);
            if (Math.abs(cx - A.x) > SWING.VINE_GRAB) continue;
            if (cy < A.y + SWING.VINE_TOP || cy > A.y + R.len + SWING.VINE_GRAB) continue;
            const dx = cx - A.x, dy = cy - A.y;
            const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
            p.rope = R.id; p.ropeR = Math.max(Math.min(SWING.VINE_SHORT, R.len), Math.min(R.len, d)); p.vt = 0;
            // The jolt of catching: only the speed along the swing carries on, and not all of it.
            const nx = dx / d, ny = dy / d, vr = p.vx * nx + p.vy * ny;
            if (vr > 0) { p.vx -= vr * nx; p.vy -= vr * ny; }
            p.vx *= SWING.VINE_CATCH; p.vy *= SWING.VINE_CATCH;
            p.jumping = false; p.climb = false;
            ev.push({ type: 'grab', id: R.id });
            return;
        }
        for (const R of L.dev.rope) {
            if (Math.abs(cx - R.x) > SWING.GRAB) continue;
            if (cy < R.y + R.len * 0.4 || cy > R.y + R.len + SWING.GRAB) continue;
            const dx = cx - R.x, dy = cy - R.y;
            const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
            p.rope = R.id; p.ropeR = Math.max(1, Math.min(R.len, d));
            const nx = dx / d, ny = dy / d;
            const vr = p.vx * nx + p.vy * ny;
            p.vx -= vr * nx; p.vy -= vr * ny;
            p.jumping = false; p.climb = false;
            ev.push({ type: 'grab', id: R.id });
            return;
        }
    }
    for (const c of L.dev.cannon) {
        if (playerOver(p, c.x + 0.15, c.y + 0.15, 0.7, 0.7)) {
            p.cannon = c.id; p.cf = 0; p.vx = 0; p.vy = 0; p.grounded = false; p.jumping = false; p.buf = 0;
            ev.push({ type: 'cannon_in', id: c.id });
            return;
        }
    }
}

/**
 * Pinball bumpers: touch one and it pops you up and away from its middle:
 * off its left side you fly up-left, off its right side up-right, land on top
 * and you go straight up. Hit it from underneath and it knocks you down.
 */
function bumpers(w, ev) {
    const { L, s } = w;
    const p = s.p;
    if (p.cannon || p.tube || !L.dev.bumper.length) return;
    const cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    for (const b of L.dev.bumper) {
        const dx = cx - b.x, dy = cy - b.y;
        const d = Math.sqrt(dx * dx + dy * dy), reach = b.r + TOYS.BUMP_REACH;
        if (d >= reach) continue;
        if (b.id in s.fired && s.t - s.fired[b.id] < TOYS.BUMP_COOL) continue;
        const pw = b.power || 1;
        const side = Math.abs(dx) < b.r * 0.75 ? 0 : Math.sign(dx);   // on top: straight up (keeping half your run)
        const under = dy * p.g > reach * 0.6;                  // your middle well past its middle, along gravity
        if (p.bubble) { ev.push({ type: 'pop', id: p.bubble, why: 'bump' }); p.bubble = null; p.regrab = 12; }
        if (p.rope) { p.rope = null; p.regrab = SWING.REGRAB; }
        p.vx = side ? side * TOYS.BUMP_SIDE * pw : p.vx * 0.5;
        p.vy = under ? p.g * TOYS.BUMP_DOWN * pw : -p.g * TOYS.BUMP_V * pw;
        p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0; p.climb = false;
        p.peak = p.g > 0 ? p.y + P.H : -p.y;
        s.fired[b.id] = s.t;
        ev.push({ type: 'bump', id: b.id });
        return;
    }
}

/**
 * Swinging hammers: the head bonks you the way it's swinging (away from it if it's at the end of
 * its swing) and up. Never back to the flag by itself: the pit you're knocked into does that.
 */
function hammers(w, ev) {
    const { L, s } = w;
    const p = s.p;
    if (p.cannon || p.tube || !L.dev.hammer.length) return;
    const cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    for (const h of L.dev.hammer) {
        if (h.id in s.fired && s.t - s.fired[h.id] < TOYS.HAMMER_COOL) continue;
        const hd = hammerAt(h, s.t), r = h.r || TOYS.HAMMER_HEAD;
        const nx = Math.max(p.x, Math.min(hd.x, p.x + P.W)), ny = Math.max(p.y, Math.min(hd.y, p.y + P.H));
        if ((nx - hd.x) ** 2 + (ny - hd.y) ** 2 > r * r) continue;
        const was = hammerAt(h, s.t - 1);
        const swing = Math.abs(hd.x - was.x) > 0.01 ? Math.sign(hd.x - was.x) : Math.sign(cx - hd.x) || 1;
        if (p.bubble) { ev.push({ type: 'pop', id: p.bubble, why: 'bonk' }); p.bubble = null; }
        if (p.rope) { if (L.byId[p.rope].type === 'vine') { p.lastVine = p.rope; p.vineCool = SWING.VINE_REGRAB; } p.rope = null; }
        if (p.plane) { s.planes[p.plane] = TOYS.PLANE_BACK; ev.push({ type: 'unplane', id: p.plane, why: 'bonk' }); p.plane = null; }
        p.vx = swing * TOYS.HAMMER_BONK; p.vy = -p.g * TOYS.HAMMER_UP;
        p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0; p.climb = false; p.regrab = 12;
        p.peak = p.g > 0 ? p.y + P.H : -p.y;
        s.fired[h.id] = s.t;
        ev.push({ type: 'bonk', id: h.id });
        return;
    }
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Does the hero's box (a hair smaller) touch a circle? */
const touchesCircle = (p, x, y, r) => {
    const nx = clamp(x, p.x + 0.05, p.x + P.W - 0.05), ny = clamp(y, p.y + 0.05, p.y + P.H - 0.05);
    return (nx - x) ** 2 + (ny - y) ** 2 < r * r;
};
const circleBox = (x, y, r, bx, by, bw, bh) => { const nx = clamp(x, bx, bx + bw), ny = clamp(y, by, by + bh); return (nx - x) ** 2 + (ny - y) ** 2 < r * r; };

/** Glass panes coming back, and the spike chase creeping along. Once a frame, before you move. */
function updateRound3(w, ev) {
    const { L, s } = w;
    const p = s.p;
    for (const id in s.glass) {
        if (--s.glass[id] > 0) continue;
        const g = L.byId[id];
        if (playerOver(p, g.x, g.y, g.w, g.h)) s.glass[id] = 1; else delete s.glass[id];   // never back around the hero
    }
    for (const c of L.dev.chase) {
        let st = s.chase[c.id];
        if (!st) {
            if (p.tube || !inRect(p.x + P.W / 2, p.y + P.H / 2, c)) continue;
            st = s.chase[c.id] = { d: 0, f: c.delay ?? TOYS.CHASE_DELAY };
            ev.push({ type: 'chase', id: c.id });
        }
        if (st.f > 0) st.f--;
        else if (st.d < c._len) st.d = Math.min(c._len, st.d + (c.speed || TOYS.CHASE_SPEED) * DT);
    }
}

function smashPane(w, ev, g) {
    w.s.glass[g.id] = TOYS.GLASS_BACK;
    ev.push({ type: 'smash', id: g.id, x: g.x + g.w / 2, y: g.y + g.h / 2 });
}
/** Glass: a hard landing, a fast hit side-on or a hard bump from below smashes a pane, and you crash on through. */
function glassHits(w, ev, vx0, vy0) {
    const { L, s } = w;
    const p = s.p;
    if (!L.glassCell || p.tube || p.cannon || p.rope) return;
    const at = (x, y) => { const g = x >= 0 && y >= 0 && x < L.W && y < L.H ? L.glassCell.get(y * L.W + x) : null; return g && glassUp(w, g) ? g : null; };
    const fall = vy0 * p.g;
    if (fall >= TOYS.GLASS_V && p.vy * p.g < fall * 0.5) {
        const fy = p.g > 0 ? Math.floor(p.y + P.H + 0.05) : Math.floor(p.y - 0.05);
        const g = at(Math.floor(p.x + 0.02), fy) || at(Math.floor(p.x + P.W - 0.02), fy);
        if (g) { smashPane(w, ev, g); p.vy = vy0 * TOYS.GLASS_KEEP; p.grounded = false; p.coy = 0; p.jumping = false; return; }
    }
    if (-fall >= TOYS.GLASS_V && p.vy * p.g > fall * 0.5) {
        const hy = p.g > 0 ? Math.floor(p.y - 0.05) : Math.floor(p.y + P.H + 0.05);
        const g = at(Math.floor(p.x + 0.02), hy) || at(Math.floor(p.x + P.W - 0.02), hy);
        if (g) { smashPane(w, ev, g); p.vy = vy0 * TOYS.GLASS_KEEP; return; }
    }
    if (Math.abs(vx0) >= TOYS.GLASS_VX && Math.abs(p.vx) < Math.abs(vx0) * 0.5) {
        const sx = vx0 > 0 ? Math.floor(p.x + P.W + 0.05) : Math.floor(p.x - 0.05);
        for (let y = Math.floor(p.y + 0.05); y <= Math.floor(p.y + P.H - 0.05); y++) {
            const g = at(sx, y);
            if (g) { smashPane(w, ev, g); p.vx = vx0 * TOYS.GLASS_KEEP; return; }
        }
    }
}

/** KABOOM: a barrel throws you away from it and up, smashes glass near it and sets off barrels near it. */
function blast(w, ev, b) {
    const { L, s } = w;
    const p = s.p;
    const mx = b.x + 0.5, my = b.y + 0.5, R = TOYS.BARREL_R;
    s.fired[b.id] = s.t;
    ev.push({ type: 'kaboom', id: b.id, x: mx, y: my });
    for (const o of L.dev.barrel) if (o !== b && barrelUp(w, o) && (o.x - b.x) ** 2 + (o.y - b.y) ** 2 <= (R + 0.5) ** 2) s.fuse[o.id] = TOYS.BARREL_FUSE;
    for (const g of L.dev.glass) if (glassUp(w, g) && circleBox(mx, my, R, g.x, g.y, g.w, g.h)) smashPane(w, ev, g);
    // A blast flips levers near it, away from it (a lever right of the barrel goes on, left of it off).
    for (const lv of L.dev.lever) if (circleBox(mx, my, R, lv.x + 0.25, lv.y + 0.15, 0.5, 0.85)) setLever(w, ev, lv, lv.x + 0.5 > mx ? 1 : 0, 'boom');
    if (p.tube || p.cannon || !circleBox(mx, my, R, p.x, p.y, P.W, P.H)) return;
    const dx = p.x + P.W / 2 - mx, dy = p.y + P.H / 2 - my, d = Math.sqrt(dx * dx + dy * dy) || 1;
    knockLoose(w, ev, 'boom');
    p.vx = (dx / d) * TOYS.BARREL_V;
    p.vy = -p.g * (TOYS.BARREL_UP + 6 * Math.max(0, (-dy * p.g) / d));
    p.regrab = 12;
}
/** Barrels: touched by you, a dart, a saw, a wrecking ball, a crusher or a falling spike, or a blast near them (a chain). */
function barrels(w, ev) {
    const { L, s } = w;
    if (!L.dev.barrel.length) return;
    const p = s.p;
    for (const id in s.fuse) if (--s.fuse[id] <= 0) { delete s.fuse[id]; blast(w, ev, L.byId[id]); }
    for (const b of L.dev.barrel) {
        if (!barrelUp(w, b)) continue;
        const bx = b.x + 0.15, by = b.y + 0.1, bw = 0.7, bh = 0.9;
        let go = !p.tube && !p.cannon && playerOver(p, bx, by, bw, bh);
        for (const sh of L.dev.shooter) { if (go) break; for (const d of dartsAt(sh, s.t)) if (overlaps(d.x - 0.35, d.y - 0.35, 0.7, 0.7, bx, by, bw, bh)) { go = true; break; } }
        for (const c of L.dev.crusher) { if (go) break; const at = crusherAt(c, s.t); go = overlaps(at.x, at.y, c.w, c.h, bx, by, bw, bh); }
        for (const v of L.dev.saw) { if (go) break; const c = sawAt(v, s.t); go = circleBox(c.x, c.y, v.r || TOYS.SAW_R, bx, by, bw, bh); }
        for (const q of L.dev.ball) { if (go) break; const c = ballAt(q, s.t); go = circleBox(c.x, c.y, q.r || TOYS.BALL_R, bx, by, bw, bh); }
        for (const d of L.dev.dropper) { if (go) break; const db = dropBox(w, d); go = db.st === 2 && overlaps(db.x, db.y, db.w, db.h, bx, by, bw, bh); }
        for (const c of L.dev.crate) { if (go) break; if (s.pz.cr[c.id].n) { const q = crateBox(w, c); go = overlaps(q.x, q.y, 1, 1, bx, by, bw, bh); } }   // a crate pushed or dropped into it
        if (go) blast(w, ev, b);
    }
}

/** Let go of whatever you're riding or hanging on (a blast or a bonk). */
function knockLoose(w, ev, why) {
    const { L, s } = w;
    const p = s.p;
    if (p.bubble) { ev.push({ type: 'pop', id: p.bubble, why }); p.bubble = null; }
    if (p.rope) { if (L.byId[p.rope].type === 'vine') { p.lastVine = p.rope; p.vineCool = SWING.VINE_REGRAB; } p.rope = null; p.regrab = SWING.REGRAB; }
    if (p.plane) { s.planes[p.plane] = TOYS.PLANE_BACK; ev.push({ type: 'unplane', id: p.plane, why }); p.plane = null; }
    p.grounded = false; p.coy = 0; p.jumping = false; p.buf = 0; p.climb = false;
    p.peak = p.g > 0 ? p.y + P.H : -p.y;
}

/**
 * The Happy Wheels pieces: falling spikes, crushers and darts (back to the flag), landmines (BOOM, up you
 * go) and boost pads (ZOOM). Returns true if the hero was sent back to the flag.
 */
function traps(w, ev) {
    const { L, s } = w;
    const p = s.p;
    const cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    const hit = (x, y, ww, hh) => overlaps(p.x + 0.05, p.y + 0.05, P.W - 0.1, P.H - 0.1, x, y, ww, hh);
    // Falling spikes: pass under one and it shakes, then drops; it breaks on whatever it hits and grows back.
    for (const d of L.dev.dropper) {
        let st = s.drops[d.id];
        if (!st) {
            if (!p.tube && Math.abs(cx - (d.x + 0.5)) < (d.reach || TOYS.DROP_REACH) && p.y > d.y + 0.5 && p.y < d.y + (d.depth || 14)) {
                st = s.drops[d.id] = { st: 1, f: TOYS.DROP_WARN, y: 0, vy: 0 };
                ev.push({ type: 'shake', id: d.id });
            }
        } else if (st.st === 1) {
            if (--st.f <= 0) { st.st = 2; st.y = 0; st.vy = 0; }
        } else if (st.st === 2) {
            st.vy = Math.min(TOYS.DROP_MAX, st.vy + TOYS.DROP_G * DT);
            st.y += st.vy * DT;
            const tip = d.y + 0.9 + st.y;
            if (tip > L.H + 2 || solidAt(w, d.x, Math.floor(tip))) { st.st = 3; st.f = TOYS.DROP_BACK; ev.push({ type: 'crash', id: d.id, x: d.x + 0.5, y: Math.min(L.H, tip) }); }
        } else if (--st.f <= 0) delete s.drops[d.id];
        if (p.tube) continue;
        const b = dropBox(w, d);
        if (b.st !== 3 && hit(b.x, b.y, b.w, b.h)) { respawn(w, ev, 'spikes'); return true; }
    }
    if (p.tube || p.cannon) return false;
    for (const c of L.dev.crusher) {
        const at = crusherAt(c, s.t);
        if (hit(at.x, at.y, c.w, c.h)) { respawn(w, ev, 'crush'); return true; }
    }
    for (const v of L.dev.saw) {
        const c = sawAt(v, s.t);
        if (touchesCircle(p, c.x, c.y, v.r || TOYS.SAW_R)) { respawn(w, ev, 'saw'); return true; }
    }
    for (const c of L.dev.chase) {
        const b = chaseBox(w, c);
        if (b && hit(b.x, b.y, b.w, b.h)) { respawn(w, ev, 'chase'); return true; }
    }
    for (const b of L.dev.ball) {
        // A wrecking ball knocks you the way it's swinging (and off a vine): never back to the flag by itself.
        if (b.id in s.fired && s.t - s.fired[b.id] < TOYS.BALL_COOL) continue;
        const c = ballAt(b, s.t);
        if (!touchesCircle(p, c.x, c.y, b.r || TOYS.BALL_R)) continue;
        const was = ballAt(b, s.t - 1);
        const swing = Math.abs(c.x - was.x) > 0.01 ? Math.sign(c.x - was.x) : Math.sign(cx - c.x) || 1;
        knockLoose(w, ev, 'wham');
        p.vx = swing * TOYS.BALL_BONK; p.vy = -p.g * TOYS.BALL_UP; p.regrab = 12;
        s.fired[b.id] = s.t;
        ev.push({ type: 'wham', id: b.id });
        break;
    }
    for (const sh of L.dev.shooter) {
        const along = sh._v[0] !== 0, lw = along ? TOYS.DART_LEN : 0.3, lh = along ? 0.3 : TOYS.DART_LEN;
        for (const d of dartsAt(sh, s.t)) if (hit(d.x - lw / 2, d.y - lh / 2, lw, lh)) { respawn(w, ev, 'dart'); return true; }
    }
    for (const m of L.dev.mine) {
        if (m.id in s.fired && s.t - s.fired[m.id] < TOYS.MINE_BACK) continue;
        if (!playerOver(p, m.x + 0.15, m.y + 0.65, 0.7, 0.35)) continue;
        const dx = cx - (m.x + 0.5);
        knockLoose(w, ev, 'boom');
        p.vx += Math.abs(dx) < 0.1 ? 0 : Math.sign(dx) * TOYS.MINE_SIDE;
        p.vy = -p.g * TOYS.MINE_V * (m.power || 1);
        s.fired[m.id] = s.t;
        ev.push({ type: 'boom', id: m.id });
        break;
    }
    for (const b of L.dev.boost) {
        if (p.rope || p.bubble || p.plane || p.vy * p.g < -0.5) continue;
        if (!playerOver(p, b.x, b.y + 0.7, b.w || 2, 0.3)) continue;
        if (p.zoom < TOYS.BOOST_TIME - 6) ev.push({ type: 'boost', id: b.id });
        p.vx = b.dir * TOYS.BOOST * (b.power || 1);
        p.zoom = TOYS.BOOST_TIME;
        if (b.lift) { p.vy = -p.g * b.lift; p.grounded = false; p.coy = 0; p.jumping = false; p.peak = p.g > 0 ? p.y + P.H : -p.y; }
    }
    return false;
}

function zones(w, ev) {
    const { L, s } = w;
    const p = s.p;
    const cx = p.x + P.W / 2, cy = p.y + P.H / 2;
    for (const f of L.dev.flip) {
        if (!inRect(cx, cy, f)) continue;
        const want = f.dir === 'up' ? -1 : 1;
        if (p.g !== want) { p.g = want; p.grounded = false; p.coy = 0; p.jumping = false; p.climb = false; ev.push({ type: 'flip', dir: f.dir }); }
    }
    L.dev.coin.forEach((c, i) => {
        if (s.coins & (1 << i)) return;
        if (playerOver(p, c.x + 0.2, c.y + 0.2, 0.6, 0.6)) { s.coins |= 1 << i; ev.push({ type: 'coin', i }); }
    });
    L.dev.flag.forEach((f, i) => {
        if (s.check === i) return;
        if (playerOver(p, f.x + 0.2, f.y, 0.6, 1)) { s.check = i; s.checkG = p.g; s.checkPogo = p.pogo; s.checkPz = { lv: s.pz.lv, kt: s.pz.kt, lo: s.pz.lo }; ev.push({ type: 'flag', i }); }
    });
    for (const pg of L.dev.pogo) if (!p.pogo && !p.plane && playerOver(p, pg.x + 0.15, pg.y, 0.7, 1)) { p.pogo = true; ev.push({ type: 'pogo_on', id: pg.id }); }
    for (const rk of L.dev.rack) if (p.pogo && playerOver(p, rk.x + 0.15, rk.y, 0.7, 1)) { p.pogo = false; ev.push({ type: 'pogo_off', why: 'rack' }); }
    for (const b of L.dev.button) {
        // Standing on a button holds its gate open (and keeps it open a while after you step off).
        if (!playerOver(p, b.x + 0.1, b.y + 0.6, 0.8, 0.4)) continue;
        if (!(s.gates[b.gate] > 0)) ev.push({ type: 'click', id: b.id, gate: b.gate });
        s.gates[b.gate] = b.time || TOYS.GATE_TIME;
    }
}

/** The Puzzle Wing, on touch: run through a lever to flip it, take a key, open a locked box you walk into (from the side). */
function puzzleTouch(w, ev) {
    const { L, s } = w;
    const p = s.p, pz = s.pz;
    for (const lv of L.dev.lever) {
        if (!playerOver(p, lv.x + 0.25, lv.y + 0.15, 0.5, 0.85)) continue;
        if (p.vx > TOYS.LEVER_V) setLever(w, ev, lv, 1, 'hero');
        else if (p.vx < -TOYS.LEVER_V) setLever(w, ev, lv, 0, 'hero');
    }
    for (const k of L.dev.key) {
        if ((pz.kt >> k._i) & 1 || !playerOver(p, k.x + 0.2, k.y + 0.15, 0.6, 0.7)) continue;
        pz.kt |= 1 << k._i;
        ev.push({ type: 'key', id: k.id });
    }
    for (const lk of L.dev.lock) {
        // (Only walking into its side: standing on a locked box, or bumping it from below, leaves it shut, so a box is a step too.)
        if (lockOpen(w, lk) || !overlaps(p.x - 0.06, p.y + 0.1, P.W + 0.12, P.H - 0.2, lk.x, lk.y, lk.w, lk.h) || keysHeld(w, lk._c) <= 0) continue;
        pz.lo |= 1 << lk._i;
        ev.push({ type: 'unlock', id: lk.id, x: lk.x + lk.w / 2, y: lk.y + lk.h / 2 });
    }
}
/** Set a lever on (1) or off (0); `once` levers only leave the way they started. */
function setLever(w, ev, lv, on, by) {
    const pz = w.s.pz, cur = (pz.lv >> lv._i) & 1;
    if (cur === on || lv.frozen || (lv.once && cur !== (lv.on ? 1 : 0))) return;   // (frozen: the checker's `needs`, a lever nobody can flip)
    pz.lv ^= 1 << lv._i;
    ev.push({ type: 'lever', id: lv.id, on: !!on, by });
}
/** Which plates are pressed (by you or a crate), so which colours are on. */
function updateColours(w, ev) {
    const { L, s } = w;
    const p = s.p, pz = s.pz;
    let pl = 0, plc = 0;
    for (const pt of L.dev.plate) {
        let crate = false;
        for (const id in pz.cr) { const st = pz.cr[id]; if (!st.n && st.x === pt.x && st.y === pt.y) crate = true; }
        if (crate) plc |= 1 << pt._i;
        if (crate || (!p.tube && playerOver(p, pt.x + 0.05, pt.y + 0.75, 0.9, 0.25))) pl |= 1 << pt._i;
    }
    for (const pt of L.dev.plate) {
        const b = 1 << pt._i;
        if ((pl & b) !== (pz.pl & b)) ev.push({ type: pl & b ? 'plate' : 'unplate', id: pt.id });
    }
    let on = 0;
    for (const lv of L.dev.lever) if ((pz.lv >> lv._i) & 1) on |= 1 << lv._c;
    for (const pt of L.dev.plate) if ((pl >> pt._i) & 1) on |= 1 << pt._c;
    pz.pl = pl; pz.plc = plc; pz.on = on;
}
/** Can a crate go into cell (x, y)? Not into walls, shut doors, locks, glass, other crates (where they are or are going), or you. */
function crateFree(w, x, y) {
    const { L, s } = w;
    if (x < 0 || x >= L.W || y < 0) return false;
    if (y >= L.H) return true;
    if (solidAt(w, x, y) || crateAt(w, x, y, true)) return false;
    const t = tileAt(L, x, y);
    if (t === TILE.LADDER) return false;
    const p = s.p;
    return !overlaps(p.x, p.y, P.W, P.H, x + 0.02, y + 0.02, 0.96, 0.96);
}
/** A crate lost in spikes, water or a pit goes home (once nothing's in the way there: until then it's away, x -1). */
function crateHome(w, ev, c) {
    const st = w.s.pz.cr[c.id];
    ev.push({ type: 'poof', id: c.id, x: st.x + 0.5, y: Math.min(w.L.H - 0.5, st.y + 0.5) });
    Object.assign(st, { x: -1, y: -1, mx: 0, my: 0, f: 0, n: 0, fell: 0 });
}
/**
 * Crates, a tile at a time: lean on one (standing, pushing into it) for CRATE_WAIT frames and it slides a tile
 * (and the next straight away while you keep pushing); one with nothing under it falls; a belt carries it.
 * Lower crates move first (a stack falls together). A crate that drops CRATE_SMASH tiles onto glass smashes it.
 */
function updateCrates(w, ev) {
    const { L, s } = w;
    const p = s.p, pz = s.pz;
    const push = p.pushReq; p.pushReq = null;          // (in the state, not the world: the solver restores states)
    if (push && p.grounded) { p.pushF = p.pushId === push.id && p.pushD === push.d ? p.pushF + 1 : 1; p.pushId = push.id; p.pushD = push.d; }
    else { p.pushF = 0; p.pushId = null; p.pushD = 0; }
    const list = L.dev.crate.slice().sort((a, b) => pz.cr[b.id].y - pz.cr[a.id].y || (a.x - b.x));
    for (const c of list) {
        const st = pz.cr[c.id];
        if (st.x < 0) { if (crateFree(w, c.x, c.y)) { st.x = c.x; st.y = c.y; ev.push({ type: 'poof', id: c.id, x: c.x + 0.5, y: c.y + 0.5 }); } continue; }
        if (st.n) {
            if (++st.f < st.n) continue;
            st.x += st.mx; st.y += st.my;
            const fell = st.my > 0;
            st.mx = 0; st.my = 0; st.f = 0; st.n = 0;
            if (fell) st.fell++;
            const t = tileAt(L, st.x, st.y);
            if (st.y >= L.H || t === TILE.SPIKES || t === TILE.SPIKES_DOWN || t === TILE.WATER || t === TILE.FISH) { crateHome(w, ev, c); continue; }
            if (fell && !crateFree(w, st.x, st.y + 1) && st.y + 1 < L.H) {
                const g = L.glassCell?.get((st.y + 1) * L.W + st.x);
                if (g && glassUp(w, g) && st.fell >= TOYS.CRATE_SMASH) smashPane(w, ev, g);
                else ev.push({ type: 'thud', id: c.id, x: st.x + 0.5, y: st.y + 1 });
            }
        }
        const below = st.y + 1;
        const t = tileAt(L, st.x, below);
        const support = below < L.H && (solidAt(w, st.x, below) || crateAt(w, st.x, below, true) || t === TILE.ONEWAY);
        if (!support) {
            const bad = below >= L.H || t === TILE.SPIKES || t === TILE.WATER || t === TILE.FISH;
            if (bad || crateFree(w, st.x, below)) { st.my = 1; st.n = TOYS.CRATE_FALL; st.f = 0; }
            continue;
        }
        st.fell = 0;
        let d = 0, n = 0;
        if (p.pushId === c.id && p.pushF >= TOYS.CRATE_WAIT) { d = p.pushD; n = TOYS.CRATE_PUSH; }
        else if (t === TILE.BELT_L || t === TILE.BELT_R) { d = t === TILE.BELT_L ? -1 : 1; n = TOYS.CRATE_BELT; }
        if (d && crateFree(w, st.x + d, st.y)) {
            st.mx = d; st.n = n; st.f = 0;
            if (n === TOYS.CRATE_PUSH) ev.push({ type: 'shove', id: c.id });
        }
    }
}

function hazards(w, ev) {
    const { L, s } = w;
    const p = s.p;
    if (p.y > L.H + 1 || p.y < -3) return respawn(w, ev, 'fell');
    if (p.tube) return;                                   // safe inside a marble tube
    const x0 = Math.floor(p.x), x1 = Math.floor(p.x + P.W), y0 = Math.floor(p.y), y1 = Math.floor(p.y + P.H);
    const onDuck = p.grounded && L.byId[p.ground]?.type === 'duck';
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const t = tileAt(L, tx, ty);
        if (t === TILE.SPIKES && playerOver(p, tx + 0.1, ty + 0.5, 0.8, 0.5)) return respawn(w, ev, 'spikes');
        if (t === TILE.SPIKES_DOWN && playerOver(p, tx + 0.1, ty, 0.8, 0.5)) return respawn(w, ev, 'spikes');
        // The fish bite when you fall in: not while you stand on a rubber duck (until it goes under, however
        // it bobs and sinks), and not as you jump up out of one.
        if (t === TILE.FISH && !onDuck && p.vy * p.g >= 0 && playerOver(p, tx, ty + 0.5, 1, 0.5)) return respawn(w, ev, 'fish');
    }
}

function checkGoal(w, ev) {
    const { L, s } = w;
    for (const g of L.goals) if (playerOver(s.p, g.x + 0.25, g.y + 0.1, 0.5, 0.8)) { s.won = true; ev.push({ type: 'win' }); return; }
}

// ── Step ────────────────────────────────────────────────────────────────────
export function step(w, input = NO_INPUT) {
    const { L, s } = w;
    const ev = [];
    if (s.won) return ev;
    s.t++;
    if (L.ticks.length || L.gateCell || L.doorCell) ghostTicks(w);
    updateCrumbles(w);
    updateSeesaws(w);
    updateBubbles(w);
    let carry = null;
    const p = s.p;
    if (p.grounded && isRide(L.byId[p.ground])) {
        const m = L.byId[p.ground], a = ridePos(w, m, s.t - 1), b = ridePos(w, m, s.t);
        carry = { dx: b.x - a.x, dy: b.y - a.y };
    }
    for (const id in s.snapped) if (--s.snapped[id] <= 0) delete s.snapped[id];   // breakaway vines grow back
    if (L.dev.glass.length || L.dev.chase.length) updateRound3(w, ev);
    if (L.puzzle) { updateCrates(w, ev); updateColours(w, ev); }
    const vx0 = p.vx, vy0 = p.vy;
    movePlayer(w, input, ev, carry);
    glassHits(w, ev, vx0, vy0);
    w.input = input;
    grabs(w, ev);
    bumpers(w, ev);
    hammers(w, ev);
    barrels(w, ev);
    if (traps(w, ev)) return ev;
    zones(w, ev);
    if (L.puzzle) puzzleTouch(w, ev);
    hazards(w, ev);
    if (!L.hub) checkGoal(w, ev);
    return ev;
}

// ── Snapshots and the solver's key ─────────────────────────────────────────
export function snapshot(s) {
    const crumble = {};
    for (const k in s.crumble) crumble[k] = { st: s.crumble[k].st, f: s.crumble[k].f };
    const seesaw = {};
    for (const k in s.seesaw) seesaw[k] = { ...s.seesaw[k] };
    const drops = {};
    for (const k in s.drops || {}) drops[k] = { ...s.drops[k] };
    const chase = {};
    for (const k in s.chase || {}) chase[k] = { ...s.chase[k] };
    const pz = s.pz ? { ...s.pz, cr: {} } : null;
    if (pz) for (const k in s.pz.cr) pz.cr[k] = { ...s.pz.cr[k] };
    return { ...s, pz, p: { ...s.p }, crumble, seesaw, fired: { ...s.fired }, blown: { ...s.blown }, planes: { ...s.planes }, gates: { ...s.gates }, sink: { ...s.sink }, snapped: { ...(s.snapped || {}) }, drops, chase, glass: { ...(s.glass || {}) }, fuse: { ...(s.fuse || {}) } };
}
export function restore(w, snap) { w.s = snapshot(snap); }

/** The moment matters only near things that move on its own (toy cars, swinging cannons): their phases, as a key. */
function timedKey(L, s, p) {
    let k = '';
    const ph = (d, per) => Math.floor(((((s.t + (d.phase || 0)) % per) + per) % per) / 6);
    if (p.cannon) { const c = L.byId[p.cannon]; return c.aim.length > 1 ? `,t${ph(c, c.period)}` : ''; }
    for (const m of L.dev.mover) {
        // Standing near a car's track (waiting for it, riding it) or right beside the car itself.
        const b = m._box, at = moverPos(m, s.t);
        const beside = p.x > at.x - 3 && p.x < at.x + m.w + 3 && p.y > at.y - 4 && p.y < at.y + 3;
        const nearTrack = p.grounded && p.x > b.x0 - 10 && p.x < b.x1 + 10 && (!m.path || (p.y > b.y0 - 6 && p.y < b.y1 + 4));
        // Riding it or right beside it: its phase to 6 frames. Just waiting somewhere near its track: coarser
        // (a sixteenth of its loop), or every spot on a long ledge × every moment is a separate state.
        if (p.ground === m.id || beside) k += `,${m.id}${ph(m, m.period)}`;
        else if (nearTrack) k += `,${m.id}~${Math.floor(((((s.t + (m.phase || 0)) % m.period) + m.period) % m.period) / Math.max(6, Math.round(m.period / 16)))}`;
    }
    for (const c of L.dev.cannon) if (c.aim.length > 1 && Math.abs(p.x - c.x) < 3 && Math.abs(p.y - c.y) < 3) k += `,${c.id}${ph(c, c.period)}`;
    for (const h of L.dev.hammer) {
        // A hammer's swing matters within reach of it (to 6 frames), a little way off coarser (you'll walk into it soon).
        const dx = Math.abs(p.x + P.W / 2 - h.x), dy = p.y - h.y;
        // (On a vine you're swinging anyway: a coarser phase, or the search drowns in swings × hammer moments.)
        if (dx < h.len + 1.5 && dy > -2 && dy < h.len + 2) k += p.rope && L.byId[p.rope].type === 'vine' ? `,${h.id}:${Math.floor(((((s.t + (h.phase || 0)) % h.period) + h.period) % h.period) / Math.max(6, Math.round(h.period / 16)))}` : `,${h.id}${ph(h, h.period)}`;
        else if (dx < h.len + 8 && dy > -3 && dy < h.len + 3) k += `,${h.id}~${Math.floor(((((s.t + (h.phase || 0)) % h.period) + h.period) % h.period) / Math.max(6, Math.round(h.period / 12)))}`;
    }
    // Crushers, dart shooters and timed shutters: their moment matters near them (to 6 frames), a little way
    // off coarser (you'll be there soon). On a vine coarser still, or the search drowns in swings × moments.
    const vineOn = p.rope && L.byId[p.rope].type === 'vine';
    const near = (d, x0, x1, y0, y1) => {
        const per = Math.max(2, Math.round(d.period)), cx = p.x + P.W / 2;
        if (cx > x0 - 4 && cx < x1 + 4 && p.y > y0 - 5 && p.y < y1 + 4) k += vineOn ? `,${d.id}:${Math.floor(phaseOf(d, s.t) / Math.max(6, Math.round(per / 20)))}` : `,${d.id}${Math.floor(phaseOf(d, s.t) / 6)}`;
        else if (cx > x0 - 14 && cx < x1 + 14 && p.y > y0 - 10 && p.y < y1 + 8) k += `,${d.id}~${Math.floor(phaseOf(d, s.t) / Math.max(6, Math.round(per / 12)))}`;
    };
    for (const c of L.dev.crusher) near(c, Math.min(c.x, c.to[0]), Math.max(c.x, c.to[0]) + c.w, Math.min(c.y, c.to[1]), Math.max(c.y, c.to[1]) + c.h);
    for (const sh of L.dev.shooter) {
        const ex = sh._x0 + sh._v[0] * (sh._range + TOYS.DART_LEN), ey = sh._y0 + sh._v[1] * (sh._range + TOYS.DART_LEN);
        near(sh, Math.min(sh._x0, ex), Math.max(sh._x0, ex), Math.min(sh._y0, ey), Math.max(sh._y0, ey));
    }
    for (const g of L.dev.gate) if (g.period) near(g, g.x, g.x + g.w, g.y, g.y + g.h);
    for (const v of L.dev.saw) if (v.to) { const r = v.r || TOYS.SAW_R; near(v, Math.min(v.x, v.to[0]) - r, Math.max(v.x, v.to[0]) + r, Math.min(v.y, v.to[1]) - r, Math.max(v.y, v.to[1]) + r); }
    for (const b of L.dev.ball) { const r = b.r || TOYS.BALL_R; near(b, b.x - b.len - r, b.x + b.len + r, b.y - r, b.y + b.len + r); }
    for (const v of L.dev.vine) {
        // A vine on a rail: where its peg is matters while you're on it or near it.
        if (!v.to) continue;
        const a = vineAnchor(v, s.t);
        if (p.rope === v.id || (Math.abs(p.x - a.x) < v.len + 4 && p.y > a.y - 3 && p.y < a.y + v.len + 4)) k += `,${v.id}${ph(v, v.period)}`;
        else if (Math.abs(p.x - a.x) < v.len + 12) k += `,${v.id}~${Math.floor(((((s.t + (v.phase || 0)) % v.period) + v.period) % v.period) / Math.max(6, Math.round(v.period / 12)))}`;
    }
    if (L.nearTick) {
        const cx = Math.floor(p.x + P.W / 2), cy = Math.floor(p.y + P.H / 2);
        if (cx >= 0 && cy >= 0 && cx < L.W && cy < L.H && L.nearTick[cy * L.W + cx]) k += `,k${Math.floor((s.t % L.tick) / 6)}`;
    }
    return k;
}

/** A coarse key for a state: two states with the same key play out (nearly) the same. */
export function hashState(w, withCoins = false) {
    const { L, s } = w;
    const p = s.p;
    // In a bubble you drift slowly and your height follows from how long you've been in: a coarser key.
    // On a vine the swing is a point on a circle and its speed: a coarser key too.
    const onVine = p.rope && L.byId[p.rope].type === 'vine';
    let k = p.bubble ? `${Math.round(p.x * 3)},${Math.round(p.y * 3)},${Math.round(p.vx)},b` :
        onVine ? `${Math.round(p.x * 2)},${Math.round(p.y * 2)},${Math.round(p.vx / 2)},${Math.round(p.vy / 2)},v` :
        `${Math.round(p.x * 6)},${Math.round(p.y * 6)},${Math.round(p.vx)},${Math.round(p.vy / 2)},${p.grounded ? 1 : 0}${p.g},${p.climb ? 1 : 0}`;
    if (p.rope) k += `,r${p.rope}${L.byId[p.rope].type !== 'rope' ? ':' + Math.round(p.ropeR * 2) + (p.buf > 0 ? 'j' : '') : ''}`;
    if (p.warpCool > 0) k += ',W';
    if (p.vineCool > 0) k += `,V${p.lastVine}`;
    if (p.rope && L.byId[p.rope].snap) k += `,h${Math.floor(p.vt / 8)}`;
    for (const id in s.snapped) { const v = L.byId[id]; if (Math.abs(v.x - p.x) < 14) k += `,x${id}:${Math.floor(s.snapped[id] / 30)}`; }
    if (p.tube) k += `,u${p.tube}:${Math.floor(p.td * 2)}`;
    else if (p.tubeCool > 0) k += ',U';
    for (const id in s.sink) { const d = L.byId[id], at = moverPos(d, s.t); if (Math.abs(at.x - p.x) < 8 && Math.abs(at.y - p.y) < 6) k += `,s${id}:${Math.round(s.sink[id] * 5)}`; }
    if (p.cannon) k += `,c${p.cannon}:${Math.min(p.cf, 13)}`;
    if (p.bubble) k += `,b${p.bubble}:${Math.floor(p.bt / 40)}`;
    if (p.plane) k += `,p${p.plane}:${Math.round(p.fanV / 2)}`;
    if (p.pogo) k += ',P';
    if (p.zoom > 0) k += `,z${Math.floor(p.zoom / 10)}`;
    for (const id in s.drops) { const d = L.byId[id], st = s.drops[id]; if (Math.abs(d.x - p.x) < 14 && p.y > d.y - 4) k += `,d${id}:${st.st}:${st.st === 2 ? Math.round(st.y * 2) : Math.floor(st.f / 10)}`; }
    for (const c of L.dev.chase) {
        // The chase: how far ahead of its spikes you are (to a quarter tile) is what matters.
        const st = s.chase[c.id];
        if (!st) continue;
        const f = st.d, rel = c.dir === 'r' ? p.x - (c.x + f) : c.dir === 'l' ? (c.x + c.w - f) - (p.x + P.W) : c.dir === 'u' ? (c.y + c.h - f) - (p.y + P.H) : p.y - (c.y + f);
        k += `,C${c.id}:${st.f > 0 ? 'f' + Math.floor(st.f / 6) : f >= c._len ? 'E' : Math.min(60, Math.round(rel * 4))}`;
    }
    for (const id in s.glass) { const g = L.byId[id]; if (Math.abs(g.x - p.x) < 16 && Math.abs(g.y - p.y) < 12) k += `,G${id}:${Math.floor(s.glass[id] / 30)}`; }
    for (const id in s.fuse) k += `,f${id}:${s.fuse[id]}`;
    for (const b of L.dev.barrel) if (b.id in s.fired && s.t - s.fired[b.id] < TOYS.BARREL_BACK && Math.abs(b.x - p.x) < 12) k += `,e${b.id}:${Math.floor((s.t - s.fired[b.id]) / 30)}`;
    for (const b of L.dev.ball) if (b.id in s.fired && s.t - s.fired[b.id] < TOYS.BALL_COOL) k += `,l${b.id}`;
    for (const m of L.dev.mine) if (m.id in s.fired && s.t - s.fired[m.id] < TOYS.MINE_BACK && Math.abs(m.x - p.x) < 10) k += `,m${m.id}:${Math.floor((s.t - s.fired[m.id]) / 30)}`;
    if (p.wall || p.kick > 0) k += `,w${p.wall}${p.kick > 0 ? 'k' : ''}`;
    for (const id in s.planes) { const d = L.byId[id]; if (id !== p.plane && Math.abs(d.x - p.x) < 8 && Math.abs(d.y - p.y) < 8) k += `,q${id}`; }
    for (const id in s.gates) {
        // An open gate matters (and how long it has left) while you're anywhere near it.
        const gt = L.byId[id];
        if (gt && Math.abs(gt.x - p.x) < 24 && Math.abs(gt.y - p.y) < 14) k += `,g${id}:${Math.floor(s.gates[id] / 12)}`;
    }
    for (const b in s.blown) { const d = L.byId[b]; if (Math.abs(d.x - p.x) < 6 && Math.abs(d.y - p.y) < 6) k += `,o${b}`; }
    if (L.cycle > 1) k += timedKey(L, s, p);
    for (const c in s.crumble) {
        // Fallen blocks matter while you're near them; behind you, they just come back.
        const x = c % L.W, y = (c - x) / L.W;
        if (Math.abs(x + 0.5 - (p.x + P.W / 2)) < 6 && Math.abs(y - p.y) < 6) k += `,${c}:${s.crumble[c].st}`;
    }
    for (const sw of L.dev.seesaw) {
        // A ruler's tilt matters while you're on it or about to be; away from it, it just settles back.
        if (Math.abs(p.x + P.W / 2 - sw.x) > sw.half + 2 || p.y + P.H > sw.y + sw.half * SWING.SEESAW_MAX + 0.5) continue;
        const st = s.seesaw[sw.id];
        k += `,${sw.id}:${Math.round(st.m * 10)}:${Math.round(st.w * 2)}`;
    }
    if (L.puzzle) {
        // Puzzles: every lever, key, lock and crate matters wherever you are.
        const pz = s.pz;
        k += `,Z${pz.lv}.${pz.kt}.${pz.lo}`;
        for (const c of L.dev.crate) { const st = pz.cr[c.id]; k += `,c${st.x}.${st.y}${st.n ? `>${st.mx}${st.my}:${st.f >> 2}` : ''}`; }
        if (p.pushF > 0 || p.pushReq) k += `,F${Math.min(p.pushF, TOYS.CRATE_WAIT)}${p.pushReq ? p.pushReq.id + p.pushReq.d : ''}`;
    }
    if (withCoins) k += `,$${s.coins}`;
    return k;
}
