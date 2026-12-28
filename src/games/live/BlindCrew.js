// ============================================================
// BLIND CREW — the rules (no DOM: the host runs this, every screen draws it).
//
// Each crew sails one boat through a reef full of rocks nobody can see, except
// the NAVIGATOR, whose phone has the whole map. The navigator talks; the others
// steer (WHEEL), set the speed (ENGINE) and, in a crew of four, drop the HOOK
// that lifts treasure while a sonar tells them how close it is. Everyone swaps
// seats each leg. Hit a rock and a treasure goes overboard. Most treasure wins.
//
// Phone against TV: the TV shows the sea, the boats and any rock somebody has
// just hit, never the rest. Every phone shows a different piece. With no TV,
// the crew's phones carry that same blind chart, so nothing is missing.
//
// Noisy room? The navigator can also tap a call (LEFT, RIGHT, GO, SLOW, HOOK)
// that lights up on the crew's phones.
// ============================================================
import { rng, clamp, r2, dist, shuffle, Events, TEAMS } from './util.js';

const TURN = 1.7, TOP = 3.3, BOAT = 0.62, LIFT_S = 0.7, LIFT_V = 1.9, LIFT_R = 1.25, SWAP_S = 6;
export const ROLES = { nav: 'NAVIGATOR', wheel: 'WHEEL', engine: 'ENGINE', pilot: 'PILOT', hook: 'HOOK' };
const SEATS = { 1: ['pilot'], 2: ['nav', 'pilot'], 3: ['nav', 'wheel', 'engine'], 4: ['nav', 'wheel', 'engine', 'hook'], 5: ['nav', 'wheel', 'engine', 'hook', 'hook'] };
export const CALLS = ['left', 'right', 'go', 'slow', 'hook'];

/** How many boats a room makes: crews of two to four, and always a rival. */
export const boatsFor = n => (n < 4 ? 1 : n <= 8 ? 2 : 3);

export default {
    type: 'blindcrew', min: 2, max: 12, lerp: ['b'], angle: true,

    create({ n, seed, quick = false }) {
        const rand = rng(seed), ev = new Events();
        const crews = boatsFor(n), B = Math.max(2, crews);          // a lone crew races the reef's own boat
        const W = B > 2 ? 28 : 24, H = W * 0.75;
        const crewOf = [], place = [];
        shuffle([...Array(n).keys()], rand).forEach((s, k) => { crewOf[s] = k % crews; place[s] = Math.floor(k / crews); });
        const size = Array.from({ length: B }, (_, b) => crewOf.filter(x => x === b).length);
        const legs = quick ? 2 : Math.max(3, ...size), LEG_S = quick ? 14 : legs > 3 ? 45 : 50;
        const away = new Array(n).fill(false);
        let leg = 0, tl = LEG_S, swap = 0, done = false, over = 0;
        const rocks = [], loot = [];

        const starts = B > 2 ? [[0.12, 0.2], [0.88, 0.2], [0.5, 0.88]] : [[0.12, 0.5], [0.88, 0.5]];
        const boats = Array.from({ length: B }, (_, b) => ({ b, bot: b >= crews, x: W * starts[b][0], y: H * starts[b][1], h: 0, v: 0, wheel: 0, gas: 0, hook: false, lift: 0, stun: 0, score: 0, call: null, callT: 0, auto: { t: 0, tgt: -1 } }));
        boats.forEach(q => { q.h = Math.atan2(H / 2 - q.y, W / 2 - q.x); });
        const clear = (x, y, r, gap) => rocks.every(q => dist(q.x, q.y, x, y) > q.r + r + gap);
        for (let k = 0, want = B > 2 ? 15 : 12; k < 900 && rocks.length < want; k++) {
            const r = 0.65 + rand() * 0.75, x = 1.6 + rand() * (W - 3.2), y = 1.6 + rand() * (H - 3.2);
            if (clear(x, y, r, 1.9) && boats.every(q => dist(q.x, q.y, x, y) > 3.4)) rocks.push({ x, y, r, seen: 0 });
        }
        function place1(big, nx, ny) {
            for (let k = 0; k < 200; k++) {
                const x = nx != null ? nx + (rand() - 0.5) * 4 : 1.2 + rand() * (W - 2.4), y = ny != null ? ny + (rand() - 0.5) * 4 : 1.2 + rand() * (H - 2.4);
                if (x < 1 || y < 1 || x > W - 1 || y > H - 1 || !clear(x, y, 0, 0.75)) continue;
                if (loot.some(q => dist(q.x, q.y, x, y) < 2) || boats.some(q => dist(q.x, q.y, x, y) < 2)) continue;
                loot.push({ x, y, v: big ? 3 : 1 }); return;
            }
        }
        const refill = () => { while (loot.filter(q => q.v === 1).length < B + 3) { const k = loot.length; place1(false); if (loot.length === k) break; } if (!loot.some(q => q.v === 3)) place1(true); };
        refill();

        const roleOf = s => { const c = size[crewOf[s]]; return SEATS[Math.min(5, c)][(place[s] + leg) % c] || 'hook'; };
        const has = (b, role) => crewOf.some((c, s) => c === b && !away[s] && roleOf(s) === role);
        const nearest = q => loot.reduce((a, l) => { const d = dist(q.x, q.y, l.x, l.y); return d < a.d ? { l, d } : a; }, { l: null, d: 1e9 });

        // The reef's own hand on whatever nobody is holding: a rival boat, or a seat whose phone dropped off.
        function auto(q, dt) {
            q.auto.t -= dt;
            if (q.auto.t <= 0 || !loot.includes(q.auto.l)) { q.auto.l = loot.slice().sort((a, b) => dist(q.x, q.y, a.x, a.y) / a.v ** 0.4 - dist(q.x, q.y, b.x, b.y) / b.v ** 0.4)[Math.floor(rand() * Math.min(2, loot.length))]; q.auto.t = 9; }
            const l = q.auto.l;
            if (!l) return { wheel: 0, gas: 0.3, hook: false };
            let dx = l.x - q.x, dy = l.y - q.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
            for (const k of rocks) { const e = dist(q.x, q.y, k.x, k.y), m = k.r + 2.1; if (e < m) { const s = (m - e) * 1.1; dx += (q.x - k.x) / e * s - (q.y - k.y) / e * s * 0.6; dy += (q.y - k.y) / e * s + (q.x - k.x) / e * s * 0.6; } }
            let a = Math.atan2(dy, dx) - q.h; a = Math.atan2(Math.sin(a), Math.cos(a));
            return { wheel: clamp(a * 1.6, -1, 1), gas: d < 2.2 ? 0.3 : Math.abs(a) > 1 ? 0.35 : 0.62, hook: d < LIFT_R + 0.3 };
        }

        function sail(dt) {
            tl -= dt;
            for (const k of rocks) k.seen = Math.max(0, k.seen - dt);
            for (const q of boats) {
                q.callT = Math.max(0, q.callT - dt); q.stun = Math.max(0, q.stun - dt);
                const a = auto(q, dt), pilot = has(q.b, 'pilot');
                const wheel = pilot || has(q.b, 'wheel') ? q.wheel : a.wheel;
                const gas = pilot || has(q.b, 'engine') ? q.gas : a.gas * (q.bot ? 0.55 : 1);   // the reef's boat dawdles
                // Only a crew of four has somebody on the hook; otherwise it drops by itself when you slow down.
                const slow = Math.abs(q.v) < LIFT_V, hook = has(q.b, 'hook') ? q.hook : slow;
                q.down = hook;
                if (q.stun > 0) q.v *= Math.exp(-2.5 * dt);
                else {
                    q.v += clamp(gas * TOP - q.v, -2.6 * dt, 2.2 * dt);
                    q.h += wheel * TURN * dt * (0.35 + 0.65 * Math.min(1, Math.abs(q.v) / 1.6)) * (q.v < -0.1 ? -1 : 1);
                }
                q.x += Math.cos(q.h) * q.v * dt; q.y += Math.sin(q.h) * q.v * dt;
                if (q.x < BOAT || q.x > W - BOAT || q.y < BOAT || q.y > H - BOAT) { q.x = clamp(q.x, BOAT, W - BOAT); q.y = clamp(q.y, BOAT, H - BOAT); q.v *= Math.exp(-3 * dt); }
                for (const k of rocks) {
                    const d = dist(q.x, q.y, k.x, k.y), m = k.r + BOAT;
                    if (d >= m) continue;
                    const nx = (q.x - k.x) / (d || 1), ny = (q.y - k.y) / (d || 1);
                    q.x = k.x + nx * m; q.y = k.y + ny * m; k.seen = 5;
                    if (q.stun > 0 || Math.abs(q.v) < 0.5) continue;
                    q.v = -q.v * 0.45; q.stun = 1.1; q.lift = 0;
                    ev.add('crash', q.x, q.y, q.b, q.score > 0 ? 1 : 0);
                    if (q.score > 0) { q.score--; place1(false, q.x + nx * 1.5, q.y + ny * 1.5); }
                }
                const { l, d } = nearest(q);
                if (l && d < LIFT_R && hook && slow && q.stun <= 0) {
                    if ((q.lift += dt / LIFT_S) >= 1) { q.lift = 0; q.score += l.v; loot.splice(loot.indexOf(l), 1); ev.add('loot', l.x, l.y, q.b, l.v); refill(); }
                } else q.lift = Math.max(0, q.lift - dt * 2);
            }
            for (let a = 0; a < B; a++) for (let b = a + 1; b < B; b++) {
                const p = boats[a], q = boats[b], d = dist(p.x, p.y, q.x, q.y);
                if (d >= BOAT * 2 || d < 0.001) continue;
                const s = (BOAT * 2 - d) / 2 / d, ex = (q.x - p.x) * s, ey = (q.y - p.y) * s;
                p.x -= ex; p.y -= ey; q.x += ex; q.y += ey;
                if (Math.abs(p.v) + Math.abs(q.v) > 1.5) ev.add('bump', (p.x + q.x) / 2, (p.y + q.y) / 2, a, b);
                p.v *= 0.5; q.v *= 0.5;
            }
            if (tl <= 0) {
                if (leg + 1 >= legs) { over = 2.5; ev.add('over'); }
                else { leg++; swap = SWAP_S; tl = LEG_S; boats.forEach(q => { q.wheel = 0; q.gas = 0; q.hook = false; q.v = 0; q.call = null; q.callT = 0; }); ev.add('swap'); }
            }
        }

        return {
            seats: n, bots: 0, boats: B,
            step(dt) {
                if (done) return;
                if (over > 0) { if ((over -= dt) <= 0) done = true; return; }
                if (swap > 0) { swap = Math.max(0, swap - dt); if (!swap) ev.add('sail'); return; }
                sail(dt);
            },
            input(s, m) {
                if (!(s < n)) return;
                const q = boats[crewOf[s]], role = roleOf(s), v = clamp(Number(m.v) || 0, -1, 1);
                if (swap > 0 || over > 0) return;
                if (m.k === 's' && m.id === 'wheel' && (role === 'wheel' || role === 'pilot')) q.wheel = v;
                else if (m.k === 's' && m.id === 'gas' && (role === 'engine' || role === 'pilot')) q.gas = Math.max(-0.45, v);
                else if (m.k === 'h' && m.id === 'hook' && role === 'hook') q.hook = !!m.d;
                else if (m.k === 'b' && role === 'nav' && CALLS.includes(m.id)) { q.call = m.id; q.callT = 1.8; ev.add('call', 0, 0, q.b, CALLS.indexOf(m.id)); }
            },
            away(s, on) { away[s] = on; const q = boats[crewOf[s]]; if (on && q) { const r = roleOf(s); if (r === 'wheel' || r === 'pilot') q.wheel = 0; if (r === 'hook') q.hook = false; } },
            get done() { return done; },
            view(s) {
                const role = s >= 0 ? roleOf(s) : null, q = s >= 0 ? boats[crewOf[s]] : null, nav = role === 'nav';
                const v = {
                    W, H, leg: leg + 1, legs, tl: r2(tl), sw: r2(swap), w: over > 0 || done ? 1 : 0,
                    b: boats.map(p => [r2(p.x), r2(p.y), r2(p.h), r2(p.v), (p.stun > 0 ? 1 : 0) | (p.down ? 2 : 0), r2(p.lift)]),
                    rk: rocks.filter(k => nav || k.seen > 0).map(k => [r2(k.x), r2(k.y), r2(k.r)]),
                    ro: crewOf.map((c, i) => [c, roleOf(i)]), ev: ev.view(),
                };
                if (nav) v.lo = loot.map(l => [r2(l.x), r2(l.y), l.v]);
                if (q) {
                    v.me = { b: q.b, role, wheel: r2(q.wheel), gas: r2(q.gas), call: q.callT > 0 ? q.call : null };
                    if (role === 'hook' || role === 'pilot') v.me.sonar = r2(clamp(1 - (nearest(q).d - LIFT_R) / 7, 0, 1));
                    if (role !== 'nav') v.me.in = nearest(q).d < LIFT_R ? 1 : 0;
                }
                return v;
            },
            board() {
                return { teams: boats.map((q, k) => ({ ...TEAMS[k], name: q.bot ? 'REEF BOT' : TEAMS[k].name, score: q.score })), seats: crewOf.map((c, s) => [boats[c].score, roleOf(s), c]) };
            },
            result() {
                const best = Math.max(...boats.map(q => q.score)), top = boats.filter(q => q.score === best);
                const scores = crewOf.map(c => boats[c].score * 10);
                const title = top.length > 1 ? 'A TIE!' : top[0].bot ? `THE REEF BOT WINS ${best}-${boats[0].score}!` : `${TEAMS[top[0].b].name} CREW WINS WITH ${best}!`;
                return { scores, won: top.length > 1 ? [] : crewOf.map((c, i) => (c === top[0].b ? i : -1)).filter(i => i >= 0), title };
            },
            _: { boats, rocks, loot, roleOf, crewOf, auto, size, get leg() { return leg; }, get swap() { return swap; } },
        };
    },
};
