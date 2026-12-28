// ============================================================
// CAPTURE THE PEARL — the rules (no DOM: the host runs this, every screen draws it).
//
// Two crews, a reef split down the middle. Each side has three clams and only
// one holds the pearl. Cross over, sit on a clam to open it, and carry the real
// pearl home to your nest. On your own half you can tag: a tagged raider floats
// home in a bubble and the pearl hides again. First to four (five in a small room), or ahead at time.
//
// Phone against TV: the TV shows the whole reef and which clams have been
// tried. Only your crew's phones show which of YOUR clams is the real one, so
// guard it without giving it away. DASH recharges: timing, not tapping.
// ============================================================
import { rng, clamp, r2, dist, shuffle, stick, Events, TEAMS } from './util.js';

const TIME_S = 150, SUDDEN_S = 40;
const RAID = 4.7, GUARD = 4.35, CARRY = 4.25, DASH_S = 0.34, DASH_X = 2.1, DASH_CD = 4;
const OPEN_S = 0.9, SNAP_S = 1, BUBBLE_S = 3, TAG_R = 0.74, BUSY_S = 0.9, CLAM_R = 1, GUARD_R = 1.9, NEST_R = 1.25, RAD = 0.42;

export default {
    type: 'pearlraid', min: 2, max: 12, stick: true, lerp: ['p'],

    create({ n, seed, quick = false }) {
        const rand = rng(seed), ev = new Events();
        const N = Math.max(6, n + (n % 2)), bots = N - n;
        const TO = N <= 8 ? 5 : 4, W = 20 + N, H = r2(W * 9 / 16);
        // Real players are split evenly; bots fill whichever crew is short.
        const deal = shuffle([...Array(n).keys()], rand), team = [];
        deal.forEach((s, k) => { team[s] = k % 2; });
        for (let i = n; i < N; i++) team[i] = team.filter(x => x === 0).length < N / 2 ? 0 : 1;
        const P = team.map((tm, i) => ({ i, tm, bot: i >= n, away: false, own: 0, sx: 0, sy: 0, dash: 0, cd: 0, bub: 0, stun: 0, busy: 0, open: 0, clam: -1, carry: false, dir: tm ? Math.PI : 0, x: 0, y: 0, think: 0, tgt: -1 }));
        const side = tm => (tm ? -1 : 1), X = (tm, d) => (tm ? W - d : d);
        const clams = [0, 1].map(tm => [0.17, 0.5, 0.83].map(f => ({ x: X(tm, 2.1), y: H * f, st: 0 })));
        const nests = [0, 1].map(tm => ({ x: X(tm, W * 0.21), y: H / 2 }));
        const real = [0, 1].map(() => Math.floor(rand() * 3));
        const rocks = [];
        for (const [fx, fy, r] of [[0.33, 0.24, 0.95], [0.33, 0.76, 0.95], [0.42, 0.5, 0.8]]) { rocks.push([W * fx, H * fy, r]); rocks.push([W * (1 - fx), H * fy, r]); }
        rocks.push([W / 2, H * 0.14, 1.1], [W / 2, H * 0.86, 1.1]);
        const caps = [0, 0];
        let left = quick ? 40 : TIME_S, sudden = false, done = false, over = 0, winner = -1;

        const home = p => { const mates = P.filter(q => q.tm === p.tm), k = mates.indexOf(p); p.x = X(p.tm, 4.2 + (k % 2) * 1.1); p.y = H * (k + 1) / (mates.length + 1); };
        P.forEach(home);
        const mine = (tm, x) => (tm ? x > W / 2 : x < W / 2);
        const hide = tm => { real[tm] = Math.floor(rand() * 3); clams[tm].forEach(c => { c.st = 0; }); };

        function tag(p, by) {
            if (p.carry) { p.carry = false; hide(1 - p.tm); ev.add('saved', p.x, p.y, by.i, 1 - p.tm); by.own += 15; }
            else ev.add('tag', p.x, p.y, p.i, by.i);
            by.own += 5; by.busy = BUSY_S;               // claws full: the next raider gets a gap
            p.bub = BUBBLE_S; p.open = 0; p.clam = -1; p.dash = 0;
            p.bx = p.x; p.by = p.y;
        }
        const steer = (p, x, y) => { const dx = x - p.x, dy = y - p.y, l = Math.hypot(dx, dy) || 1; p.sx = dx / l; p.sy = dy / l; return l; };
        function think(p, dt) {
            p.think -= dt;
            const foe = 1 - p.tm, mates = P.filter(q => q.tm === p.tm), guard = mates.indexOf(p) % 2 === 1;
            const near = (list, x, y) => list.reduce((b, q) => { const d = dist(q.x, q.y, x, y); return d < b.d ? { q, d } : b; }, { q: null, d: 1e9 });
            if (p.carry) {
                const c = near(P.filter(q => q.tm === foe && !q.bub && !q.busy), p.x, p.y);
                steer(p, nests[p.tm].x, nests[p.tm].y);
                if (!mine(p.tm, p.x) && c.d < 3.2) { p.sy += (p.y - c.q.y) / c.d * 0.9; if (c.d < 2.1) dash(p); }
            } else if (guard || mine(p.tm, p.x) && P.some(q => q.tm === foe && q.carry)) {
                const raiders = P.filter(q => q.tm === foe && !q.bub && mine(p.tm, q.x) && (q.carry || dist(q.x, q.y, p.x, p.y) < 7));
                const run = raiders.find(q => q.carry), c = run ? { q: run, d: dist(run.x, run.y, p.x, p.y) } : near(raiders, p.x, p.y);
                if (c.q) { steer(p, c.q.x - c.q.sx * 0.4, c.q.y - c.q.sy * 0.4); if (c.d < 2.2 && c.d > 1 && rand() < dt * 2) dash(p); }
                else { const g = clams[p.tm][(real[p.tm] + mates.indexOf(p)) % 3]; if (steer(p, X(p.tm, 5.2), g.y) < 0.6) p.sx = p.sy = 0; }
            } else {
                if (p.think <= 0 || p.tgt < 0 || clams[foe][p.tgt].st) {
                    const shut = clams[foe].map((c, i) => i).filter(i => !clams[foe][i].st);
                    p.tgt = shut.length ? shut[Math.floor(rand() * shut.length)] : -1; p.think = 7 + rand() * 4;
                }
                if (p.tgt < 0) { steer(p, X(p.tm, W * 0.42), H / 2); return avoid(p); }
                const g = clams[foe][p.tgt];
                if (steer(p, g.x, g.y) < 0.5) p.sx = p.sy = 0;
                const c = near(P.filter(q => q.tm === foe && !q.bub && !q.busy), p.x, p.y);
                if (!mine(p.tm, p.x) && c.d < 2.6 && dist(p.x, p.y, g.x, g.y) > 1.2) { p.sx += (p.x - c.q.x) / c.d * 0.8; p.sy += (p.y - c.q.y) / c.d * 0.8; if (c.d < 1.7) dash(p); }
            }
            avoid(p);
        }
        function avoid(p) {
            for (const [x, y, r] of rocks) { const d = dist(p.x, p.y, x, y); if (d < r + 1.1) { const s = (r + 1.1 - d) * 1.4; p.sx += (p.x - x) / d * s + (p.y > y ? 0 : 0); p.sy += (p.y >= y ? 1 : -1) * s * 0.7; } }
            const l = Math.hypot(p.sx, p.sy); if (l > 0.95) { p.sx *= 0.95 / l; p.sy *= 0.95 / l; }
        }
        function dash(p) { if (p.cd > 0 || p.bub || p.stun) return; p.dash = DASH_S; p.cd = DASH_CD; ev.add('dash', p.x, p.y, p.i); }

        function step(dt) {
            left -= dt;
            for (const p of P) {
                p.cd = Math.max(0, p.cd - dt); p.dash = Math.max(0, p.dash - dt); p.stun = Math.max(0, p.stun - dt); p.busy = Math.max(0, p.busy - dt);
                if (p.bub) {
                    // The bubble drifts home on its own.
                    p.bub = Math.max(0, p.bub - dt);
                    const k = 1 - p.bub / BUBBLE_S, hx = X(p.tm, 4.2), hy = H / 2 + ((p.i % 5) - 2) * 1.4, e = k * k * (3 - 2 * k);
                    p.x = p.bx + (hx - p.bx) * e; p.y = p.by + (hy - p.by) * e;
                    if (!p.bub) ev.add('pop', p.x, p.y, p.i);
                    continue;
                }
                if (p.bot) think(p, dt);
                if (p.stun) continue;
                const v = (p.carry ? CARRY : mine(p.tm, p.x) ? GUARD : RAID) * (p.dash ? DASH_X : 1) * (p.bot ? 0.93 : 1);
                let dx = p.sx, dy = p.sy;
                if (p.dash && Math.hypot(dx, dy) < 0.3) { dx = Math.cos(p.dir); dy = Math.sin(p.dir); }
                p.x += dx * v * dt; p.y += dy * v * dt;
                if (Math.hypot(p.sx, p.sy) > 0.15) p.dir = Math.atan2(p.sy, p.sx);
                for (const [x, y, r] of rocks) { const d = dist(p.x, p.y, x, y), m = r + RAD; if (d < m && d > 0.001) { p.x = x + (p.x - x) / d * m; p.y = y + (p.y - y) / d * m; } }
                // Guards can't sit on their own shut clams: the raider always gets a chance.
                for (const c of clams[p.tm]) { const d = dist(p.x, p.y, c.x, c.y); if (!c.st && d < GUARD_R) { const a = d > 0.01 ? Math.atan2(p.y - c.y, p.x - c.x) : 0; p.x = c.x + Math.cos(a) * GUARD_R; p.y = c.y + Math.sin(a) * GUARD_R; } }
                p.x = clamp(p.x, RAD, W - RAD); p.y = clamp(p.y, RAD, H - RAD);
            }
            for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
                const p = P[a], q = P[b];
                if (p.bub || q.bub) continue;
                const d = dist(p.x, p.y, q.x, q.y);
                if (p.tm !== q.tm && d < TAG_R) {
                    const def = mine(p.tm, p.x) && mine(p.tm, q.x) ? p : mine(q.tm, q.x) && mine(q.tm, p.x) ? q : null, off = def === p ? q : p;
                    if (def && !def.stun && !def.busy) { tag(off, def); continue; }
                }
                if (d < RAD * 2 && d > 0.001) { const s = (RAD * 2 - d) / 2 / d, ex = (q.x - p.x) * s, ey = (q.y - p.y) * s; p.x -= ex; p.y -= ey; q.x += ex; q.y += ey; }
            }
            for (const p of P) {
                if (p.bub || p.stun) continue;
                const foe = 1 - p.tm, k = p.carry ? -1 : clams[foe].findIndex(c => !c.st && dist(p.x, p.y, c.x, c.y) < CLAM_R);
                if (k !== p.clam) { p.clam = k; p.open = 0; }
                if (k >= 0 && (p.open += dt) >= OPEN_S) {
                    p.open = 0; p.clam = -1;
                    const c = clams[foe][k];
                    if (k === real[foe]) { c.st = 2; p.carry = true; p.own += 20; ev.add('grab', c.x, c.y, p.i, foe); }
                    else { c.st = 1; p.stun = SNAP_S; p.own += 5; ev.add('snap', c.x, c.y, p.i, foe); }
                }
                if (p.carry && dist(p.x, p.y, nests[p.tm].x, nests[p.tm].y) < NEST_R) {
                    p.carry = false; p.own += 40; caps[p.tm]++; hide(foe); ev.add('score', p.x, p.y, p.i, p.tm);
                    if (caps[p.tm] >= TO || sudden) return finish(p.tm);
                }
            }
            if (left <= 0) {
                if (caps[0] !== caps[1]) finish(caps[0] > caps[1] ? 0 : 1);
                else if (!sudden && !quick) { sudden = true; left = SUDDEN_S; ev.add('sudden'); }
                else finish(-1);
            }
        }
        function finish(w) { winner = w; over = 2.5; left = Math.max(0, left); ev.add('over', 0, 0, -1, w); }

        return {
            seats: N, bots,
            step(dt) { if (done) return; if (over > 0) { if ((over -= dt) <= 0) done = true; return; } step(dt); },
            input(s, m) {
                const p = P[s];
                if (!p || p.bot) return;
                if (m.k === 'm') [p.sx, p.sy] = stick(m);
                else if (m.k === 'b' && m.id === 'dash') dash(p);
            },
            // A phone that drops off mid-game: the reef plays its crab until it's back.
            away(s, on) { const p = P[s]; if (p) { p.away = on; p.bot = on; p.sx = p.sy = 0; } },
            get done() { return done; },
            view(s) {
                const me = s >= 0 ? P[s] : null;
                return {
                    W, H, tl: r2(Math.max(0, left)), sd: sudden ? 1 : 0, w: over > 0 || done ? winner : -2, tm: P.map(p => p.tm), rk: rocks.map(a => a.map(r2)),
                    cl: clams.map(c => c.map(q => [r2(q.x), r2(q.y), q.st])), ns: nests.map(q => [r2(q.x), r2(q.y)]),
                    p: P.map(p => [r2(p.x), r2(p.y), r2(p.dir), (p.carry ? 1 : 0) | (p.bub ? 2 : 0) | (p.stun ? 4 : 0) | (p.dash ? 8 : 0) | (p.busy ? 16 : 0), r2(p.open / OPEN_S)]),
                    // Only this crew's phones are ever told which of their clams is real.
                    me: me ? { tm: me.tm, cd: r2(me.cd / DASH_CD), real: real[me.tm] } : null,
                    ev: ev.view(),
                };
            },
            board() { return { teams: [0, 1].map(k => ({ ...TEAMS[k], score: caps[k], of: TO })), seats: P.map(p => [p.own, p.carry ? 'pearl' : p.bub ? 'bubble' : '', p.tm]) }; },
            result() {
                // The crew's pearls come first; who did what sorts a crew's own order.
                const scores = P.slice(0, n).map(p => caps[p.tm] * 100 + Math.min(95, p.own));
                return { scores, won: P.slice(0, n).filter(p => p.tm === winner).map(p => p.i), title: winner < 0 ? 'A TIE!' : `${TEAMS[winner].name} CREW WINS ${caps[winner]}-${caps[1 - winner]}!` };
            },
            _: { P, caps, clams, real, nests, get left() { return left; }, W, H },
        };
    },
};
