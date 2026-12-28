// ============================================================
// FLOOR IS LAVA — the rules (no DOM: the host runs this, every screen draws it).
//
// A floor of tiles over lava. Waves of tiles crack, then sink; a tile you stand
// on too long cracks too. LEAP clears a gap (and shoves whoever you land beside),
// then recharges. Three floors; you score for everyone you outlast.
//
// Nobody sits out: once you fall you're a lava crab, and tap a tile on your
// phone every few seconds to crack it under somebody.
//
// Phone against TV: the TV shows the whole floor. Only your phone shows your
// STAR, a tile near you that will survive the wave that is coming, before
// anything has started to crack.
// ============================================================
import { rng, clamp, r2, dist, stick, Events } from './util.js';

const FLOORS = 3, SPEED = 3.3, RAD = 0.3;
const LEAP_S = 0.42, LEAP_DIST = 2.35, LEAP_CD = 3.5;
const GHOST_CD = 4, HOT_S = 2.6, FLOOR_MAX_S = 50;
const OK = 0, CRACK = 1, GONE = 2;

export default {
    type: 'floorislava', min: 2, max: 12, stick: true, lerp: ['p'],

    create({ n, seed, quick = false }) {
        const rand = rng(seed), ev = new Events();
        const bots = Math.max(0, 4 - n), N = n + bots;
        const [C, R] = N <= 4 ? [9, 7] : N <= 8 ? [11, 8] : [13, 9];
        const floors = quick ? 1 : FLOORS;
        const P = Array.from({ length: N }, (_, i) => ({ i, bot: i >= n, away: false, score: 0, sx: 0, sy: 0 }));
        let tiles, waves, waveIn, plan, planAt, hints, t, floor = 0, ph, pt, done = false, order;

        const idx = (c, r) => r * C + c;
        const at = (x, y) => (x < 0 || y < 0 || x >= C || y >= R ? -1 : idx(Math.floor(x), Math.floor(y)));
        const cx = i => (i % C) + 0.5, cy = i => Math.floor(i / C) + 0.5;
        const alive = () => P.filter(p => !p.out);

        function begin() {
            floor++; t = 0; waves = 0; waveIn = 2.2; plan = null; hints = {}; order = [];
            tiles = Array.from({ length: C * R }, () => ({ st: OK, tm: 0, warn: 1, back: true, by: -1, hot: 0 }));
            P.forEach((p, k) => {
                const a = (k / N) * Math.PI * 2 + floor;
                Object.assign(p, { x: C / 2 + Math.cos(a) * C * 0.34, y: R / 2 + Math.sin(a) * R * 0.34, vx: 0, vy: 0, dir: a + Math.PI, air: 0, lx: 0, ly: 0,
                    cd: 0, out: false, fall: 0, ghost: 0, by: -1, byT: 0, goal: -1, think: 0 });
            });
        }
        begin(); ph = 'run'; pt = 0;

        // Which tiles the next wave takes. Never so many that nobody can stand.
        function pickWave() {
            const k = waves, share = Math.min(0.62, 0.2 + k * 0.045);
            const live = tiles.map((q, i) => i).filter(i => tiles[i].st === OK);
            const kind = Math.floor(rand() * 6), off = Math.floor(rand() * 3), bx = rand() * C, by = rand() * R;
            const want = i => {
                const c = i % C, r = Math.floor(i / C);
                if (kind === 0) return rand() < share;
                if (kind === 1) return (r + off) % 3 !== 0;
                if (kind === 2) return (c + off) % 3 !== 0;
                if (kind === 3) return dist(cx(i), cy(i), bx, by) < 1.6 + k * 0.28;
                if (kind === 4) return (c + r + off) % 2 === 0;
                return dist(cx(i), cy(i), bx, by) > Math.max(2.4, 5.2 - k * 0.3);
            };
            let set = live.filter(want);
            const keep = Math.max(Math.ceil(alive().length * 0.9), 4);
            const max = Math.min(live.length - keep, Math.ceil(live.length * (share + 0.15)));
            while (set.length > Math.max(0, max)) set.splice(Math.floor(rand() * set.length), 1);
            return new Set(set);
        }
        function crack(i, warn, by = -1, back = true) {
            const q = tiles[i];
            if (!q || q.st !== OK) return false;
            Object.assign(q, { st: CRACK, tm: warn, warn, by, back });
            return true;
        }
        function hint() {
            hints = {};
            for (const p of alive()) {
                let best = -1, bd = 1e9;
                tiles.forEach((q, i) => { if (q.st !== OK || plan.has(i)) return; const d = dist(p.x, p.y, cx(i), cy(i)); if (d < bd) { bd = d; best = i; } });
                hints[p.i] = best;
            }
        }
        function leap(p) {
            if (p.out || p.cd > 0 || p.air > 0) return;
            const l = Math.hypot(p.sx, p.sy);
            const dx = l > 0.2 ? p.sx / l : Math.cos(p.dir), dy = l > 0.2 ? p.sy / l : Math.sin(p.dir);
            p.air = LEAP_S; p.lx = dx * LEAP_DIST / LEAP_S; p.ly = dy * LEAP_DIST / LEAP_S; p.cd = LEAP_CD; p.dir = Math.atan2(dy, dx);
            ev.add('leap', p.x, p.y, p.i);
        }
        function land(p) {
            for (const q of P) {
                if (q === p || q.out || q.air > 0) continue;
                const d = dist(p.x, p.y, q.x, q.y);
                if (d < 1.05) { const a = d > 0.01 ? Math.atan2(q.y - p.y, q.x - p.x) : p.dir; q.vx += Math.cos(a) * 7.5; q.vy += Math.sin(a) * 7.5; q.by = p.i; q.byT = 2.2; ev.add('shove', q.x, q.y, q.i, p.i); }
            }
        }
        function drop(p, by) {
            const left = alive().length - 1;
            p.out = true; p.fall = 0.6; p.ghost = 1.2;
            p.score += (N - 1 - left) * 10;
            order.push(p.i);
            const k = p.byT > 0 ? p.by : by;
            if (k >= 0 && k !== p.i) P[k].score += 15;
            ev.add('fall', p.x, p.y, p.i, k >= 0 && k !== p.i ? k : -1);
        }
        function think(p, dt) {
            p.think -= dt;
            const here = at(p.x, p.y), q = tiles[here];
            const bad = i => i < 0 || tiles[i].st !== OK || (plan && plan.has(i) && planAt < 0.8);
            if (p.think <= 0 || bad(p.goal)) {
                p.think = 0.5 + rand() * 0.9;
                let best = -1, bd = 1e9;
                tiles.forEach((_, i) => { if (bad(i)) return; const d = dist(p.x, p.y, cx(i), cy(i)) + rand() * 2.2 + (i === here ? 1.4 : 0); if (d < bd) { bd = d; best = i; } });
                p.goal = best;
            }
            if (p.goal < 0) { p.sx = p.sy = 0; return; }
            const dx = cx(p.goal) - p.x, dy = cy(p.goal) - p.y, l = Math.hypot(dx, dy);
            p.sx = l > 0.12 ? dx / l * 0.92 : 0; p.sy = l > 0.12 ? dy / l * 0.92 : 0;
            const nx = at(p.x + p.sx * 0.75, p.y + p.sy * 0.75);
            if ((nx < 0 || tiles[nx].st === GONE || (q && q.st === CRACK && q.tm < 0.35)) && l > 0.7) leap(p);
            if (nx < 0 || (tiles[nx].st === GONE && p.air <= 0)) { if (p.cd > 0) { p.sx = p.sy = 0; } }
        }

        function run(dt) {
            t += dt;
            // The waves: planned (stars on the phones) → cracking → gone → back up.
            if (plan) {
                planAt -= dt;
                if (planAt <= 0) {
                    const warn = Math.max(0.95, 1.9 - waves * 0.07);
                    plan.forEach(i => crack(i, warn, -1, t < 30));
                    waves++; plan = null; waveIn = Math.max(1.5, 3.1 - waves * 0.13);
                    ev.add('wave');
                }
            } else if ((waveIn -= dt) <= 0) {
                plan = pickWave(); planAt = 1.3; hint();
            }
            if (t > FLOOR_MAX_S - 4) tiles.forEach((q, i) => crack(i, 2.2 + rand(), -1, false));
            tiles.forEach((q, i) => {
                if (q.st === CRACK && (q.tm -= dt) <= 0) { q.st = GONE; q.tm = 3.6; ev.list.length < 14 && ev.add('sink', cx(i), cy(i)); }
                else if (q.st === GONE && q.back && t < 32 && (q.tm -= dt) <= 0) { q.st = OK; q.by = -1; q.hot = 0; }
                q.busy = false;
            });
            for (const p of P) {
                p.cd = Math.max(0, p.cd - dt); p.byT = Math.max(0, p.byT - dt); p.fall = Math.max(0, p.fall - dt);
                if (p.out) { p.ghost = Math.max(0, p.ghost - dt); continue; }
                if (p.bot) think(p, dt);
                if (p.air > 0) {
                    p.x += p.lx * dt; p.y += p.ly * dt; p.air -= dt;
                    if (p.air <= 0) { p.air = 0; land(p); }
                } else {
                    p.x += (p.sx * SPEED + p.vx) * dt; p.y += (p.sy * SPEED + p.vy) * dt;
                    const f = Math.exp(-6 * dt); p.vx *= f; p.vy *= f;
                    if (Math.hypot(p.sx, p.sy) > 0.15) p.dir = Math.atan2(p.sy, p.sx);
                }
                p.x = clamp(p.x, RAD, C - RAD); p.y = clamp(p.y, RAD, R - RAD);
            }
            for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
                const p = P[a], q = P[b];
                if (p.out || q.out || p.air > 0 || q.air > 0) continue;
                const d = dist(p.x, p.y, q.x, q.y);
                if (d < RAD * 2 && d > 0.001) { const s = (RAD * 2 - d) / 2 / d; p.x -= (q.x - p.x) * s; p.y -= (q.y - p.y) * s; q.x += (q.x - p.x) * s; q.y += (q.y - p.y) * s; }
            }
            // Everyone caught on this instant goes together, so nobody outlasts anybody by array order.
            const falling = [];
            for (const p of P) {
                if (p.out || p.air > 0) continue;
                const i = at(p.x, p.y), q = tiles[i];
                if (!q || q.st === GONE) falling.push([p, q ? q.by : -1]);
                else if (q.st === OK) { q.busy = true; q.hot += dt; if (q.hot > HOT_S && t > 3) crack(i, 1.1, -1, t < 30); }
            }
            const before = alive().length;
            if (falling.length > 1) {
                falling.forEach(([p]) => { p.out = true; });
                const left = alive().length;
                falling.forEach(([p, by]) => {
                    p.fall = 0.6; p.ghost = 1.2; p.score += (N - left - falling.length) * 10; order.push(p.i);
                    const k = p.byT > 0 ? p.by : by; if (k >= 0 && k !== p.i) P[k].score += 15;
                    ev.add('fall', p.x, p.y, p.i, k >= 0 && k !== p.i ? k : -1);
                });
            } else falling.forEach(([p, by]) => drop(p, by));
            tiles.forEach(q => { if (!q.busy) q.hot = Math.max(0, q.hot - dt * 0.6); });
            const left = alive();
            if (left.length <= 1 || !left.some(p => !p.bot) || (before && !left.length)) {
                left.forEach(p => { p.score += (N - left.length) * 10 + (left.length === 1 ? 20 : 0); });
                ph = 'over'; pt = floor >= floors ? 2 : 4; ev.add('floorover', 0, 0, left.length === 1 ? left[0].i : -1);
            }
        }

        return {
            seats: N, bots, C, R,
            step(dt) {
                if (done) return;
                if (ph === 'run') run(dt);
                else if ((pt -= dt) <= 0) {
                    if (ph === 'ready') ph = 'run';
                    else if (floor >= floors) done = true;
                    else { begin(); ph = 'ready'; pt = 3; }
                }
            },
            input(s, m) {
                const p = P[s];
                if (!p || p.bot) return;
                if (m.k === 'm') [p.sx, p.sy] = stick(m);
                else if (m.k === 'b' && m.id === 'leap' && ph === 'run') leap(p);
                else if (m.k === 't' && p.out && p.ghost <= 0 && ph === 'run') {
                    if (crack(at(Number(m.x), Number(m.y)), 1.25, s, t < 30)) { p.ghost = GHOST_CD; ev.add('curse', Number(m.x), Number(m.y), s); }
                }
            },
            away(s, on) { const p = P[s]; if (p) { p.away = on; if (on) p.sx = p.sy = 0; } },
            get done() { return done; },
            view(s) {
                const me = s >= 0 ? P[s] : null;
                return {
                    ph, pt: r2(pt), f: floor, fs: floors, C, R, left: alive().length,
                    g: tiles.map(q => (q.st === OK ? (q.hot > HOT_S * 0.45 ? 'h' : '.') : q.st === GONE ? '#' : q.tm > q.warn * 0.66 ? '1' : q.tm > q.warn * 0.33 ? '2' : '3')).join(''),
                    p: P.map(p => [r2(p.x), r2(p.y), r2(p.dir), p.out ? (p.fall > 0 ? 2 : 1) : 0, r2(p.air > 0 ? Math.sin((1 - p.air / LEAP_S) * Math.PI) : 0)]),
                    me: me ? { cd: r2(me.cd / LEAP_CD), gh: r2(me.ghost), star: !me.out && plan ? hints[s] ?? -1 : -1 } : null,
                    ev: ev.view(),
                };
            },
            board() { return { seats: P.map(p => [p.score, p.out ? 'out' : '']) }; },
            result() {
                const scores = P.slice(0, n).map(p => p.score), best = Math.max(...scores);
                return { scores, won: scores.map((v, i) => (v === best ? i : -1)).filter(i => i >= 0) };
            },
            _: { P, tiles: () => tiles, get plan() { return plan; }, hints: () => hints, get ph() { return ph; }, at, think },
        };
    },
};
