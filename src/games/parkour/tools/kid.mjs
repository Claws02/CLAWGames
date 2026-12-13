// The kid test: does a CHILD get through this, not just the checker? From the start and every flag, simulated kids
// play to the next flag (or the goal), many times, at random moments of every loop, and we count how often they make it.
//
//   node tools/kid.mjs <course id | level file> [N=120] [skilled|careless]
//   import { kidTest } from './kid.mjs';  kidTest(level, { N, style, seed }) → [{ from, ok, n, fails }]
//
// A kid runs ▶, jumps near ledge edges, holds JUMP in the air (hold-to-grab), on a vine pumps with the swing (with a
// reaction lag) and lets go of JUMP on the forward swing once the swing "looks big enough" (A) as the rope passes θ in
// front of the peg, then presses JUMP again after a reaction delay. Rail vines: waits at the edge until the vine comes past.
//   skilled:  lag 0–4 frames, A 50–85°, θ 10–35°, watches hazards (85% of swings): stops pumping and picks another
//             moment when the swing or the let-go would hit spikes, a hammer or a ball; judges the ground ahead
//   careless: lag 0–14, A 0–70°, θ −15–40°, never looks, hops for no reason now and then
// With hazards (saws, balls, mines, boosts, glass, barrels, the chase…) kids also steer falls toward the safest column,
// wait at an edge while the drop looks deadly, jump saws they can see, and follow a knock or blast until they've landed.
// Pure simulation through the real step(): deterministic for a seed.
import { compile, step, spawnAt, NO_INPUT, snapshot, vineAnchor, moverPos } from '../core/World.js';
import { P } from '../core/Rules.js';

const HAZARDS = ['saw', 'ball', 'mine', 'boost', 'chase', 'glass', 'barrel', 'dropper', 'crusher', 'shooter'];
export const STYLES = {
    skilled: { lag: [0, 4], A: [50, 85], th: [10, 35], re: [3, 10], look: true },
    careless: { lag: [0, 14], A: [0, 70], th: [-15, 40], re: [4, 22] },
};

function makeRnd(seed) {
    let s = seed;
    const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
    return { rnd, U: (a, b) => a + rnd() * (b - a) };
}
const solid = (L, x, y) => { const t = L.grid[y]?.[x]; return t === '#' || t === 'I' || t === 'T' || t === 'W' || t === '=' || !!L.glassCell?.has(y * L.W + x); };

// Falls: steer toward the nearest column whose first thing below is floor, not spikes.
function steer(w, look) {
    const L = w.L, p = w.s.p, cx = p.x + P.W / 2, y0 = Math.floor(p.y + P.H);
    const depth = x => { if (x < 1 || x >= L.W - 1) return -99; for (let y = Math.max(0, y0 - 2); y < Math.min(L.H, y0 + look); y++) { const t = L.grid[y][x]; if (t === '^') return y - y0; if (t !== '.' && t !== 'v') return y > y0 ? look + 10 : -99; } return look; };
    let best = null, bs = -1e9;
    for (let x = Math.floor(cx) - 8; x <= Math.floor(cx) + 8; x++) { const dx = x + 0.5 - cx, sc = Math.min(depth(x - 1), depth(x), depth(x + 1)) + 0.01 * depth(x) - 0.6 * Math.abs(dx) - (Math.abs(p.vx) > 1 && Math.sign(dx) === -Math.sign(p.vx) ? 0.2 : 0); if (sc > bs) { bs = sc; best = x; } }
    const t = best + 0.5 - cx; return Math.abs(t) < 0.25 ? 0 : Math.sign(t);
}
function dropBad(w, jh) {
    const v = { L: w.L, s: snapshot(w.s) }, from = Math.round(w.s.p.y + P.H);
    for (let f = 0; f < 150; f++) {
        const p = v.s.p; const inp = { ...NO_INPUT, r: true, j: f < jh || !p.grounded };
        if (!p.grounded && p.vy > 2 && !p.rope && p.y + P.H > from + 2 && !v.L.dev.vine.some(q => Math.abs(q.x - (p.x + P.W / 2)) < 5 && p.y < q.y + q.len + 1)) { const d = steer(v, 24); inp.r = d > 0; inp.l = d < 0; }
        const ev = step(v, inp);
        if (ev.some(e => e.type === 'death')) return true;
        if (f > 20 && (v.s.p.grounded || v.s.p.rope)) return false;
    }
    return false;
}
function waitBad(w) {
    const v = { L: w.L, s: snapshot(w.s) };
    for (let f = 0; f < 40; f++) if (step(v, NO_INPUT).some(e => e.type === 'death')) return true;
    return false;
}
// Run on (jh 0) for ~0.6 s, or jump now and see where you land: back to the flag on the way?
function groundBad(w, jh, hz = 36) {
    const v = { L: w.L, s: snapshot(w.s) };
    let kicked = false, left = false, landed = -1, edgeJ = 0;
    for (let f = 0; f < (kicked ? 300 : jh ? 90 : hz); f++) {
        const q = v.s.p;
        if (!jh && q.grounded && edgeJ <= 0 && !solid(v.L, Math.floor(q.x + P.W + 0.4), Math.floor(q.y + P.H + 0.1))) edgeJ = 14;
        const inp = { ...NO_INPUT, r: true, j: f < jh || (jh > 0 && !q.grounded) || edgeJ-- > 0 };
        const ev = step(v, inp);
        if (ev.some(e => e.type === 'death')) return true;
        if (ev.some(e => ['boom', 'boost', 'kaboom', 'wham', 'smash'].includes(e.type))) kicked = true;
        if (!v.s.p.grounded) left = true;
        if (!v.s.p.grounded && !jh && !kicked && f > 2) return false;
        if ((jh || kicked) && left && v.s.p.grounded && landed < 0) landed = f;
        if (landed >= 0 && !v.s.p.grounded) landed = -1;
        if (landed >= 0 && f - landed >= 12) return false;
    }
    return false;
}
function swingBad(w) {
    const v = { L: w.L, s: snapshot(w.s) };
    for (let f = 0; f < 50; f++) {
        const p = v.s.p; if (!p.rope) return false;
        const ev = step(v, { ...NO_INPUT, j: true, r: p.vx > 0, l: p.vx <= 0 });
        if (ev.some(e => e.type === 'bonk' || e.type === 'death' || e.type === 'letgo' || e.type === 'wham')) return true;
    }
    return false;
}
function looksBad(w, reT, err) {
    const v = { L: w.L, s: snapshot(w.s) }; v.s.t += err; let r = reT; const from = w.s.p.rope;
    for (let f = 0; f < 120; f++) {
        const p = v.s.p; let j = false;
        if (f === 0) j = false; else if (r > 0) { r--; j = false; } else j = !p.grounded;
        const ev = step(v, { ...NO_INPUT, r: true, j });
        if (ev.some(e => e.type === 'bonk' || e.type === 'death' || e.type === 'wham')) return true;
        if (f > 0 && v.s.p.rope === from) return true;
        if (v.s.p.grounded || (f > 0 && v.s.p.rope)) return false;
    }
    return false;
}

/** One kid's run from (st) to the next flag `nx` (or the goal). Returns 'win' or why not. */
function oneRun(level, st, nx, S, R, FALL) {
    const { rnd, U } = R;
    const w = compile(level); spawnAt(w, st.x, st.y); w.s.t = Math.floor(rnd() * 600);
    let edge = U(0.1, 1.1), jumpHold = Math.floor(U(10, 22)); const pause = Math.floor(U(0, 30));
    let stopF = 0, floorY = -1, sdir = 1, waitN = 0, looks = true, skipSwing = false, brake = 0, onVine = null, amp = 0, ready = false;
    let th = 0, A = 0, lag = 0, extra = 0, readyAt = 0, jHeld = 0, reT = -1, res = null, px = 0; const hist = [];
    for (let f = 0; f < 60 * 30 && !res; f++) {
        const p = w.s.p; let inp = { ...NO_INPUT, r: f >= pause };
        hist.push(p.vx);
        if (p.rope && w.L.byId[p.rope]?.type === 'vine') {
            const Rv = w.L.byId[p.rope], An = vineAnchor(Rv, w.s.t);
            if (onVine !== p.rope) { onVine = p.rope; amp = 0; ready = false; th = U(...S.th); A = Rv.to ? U(0, 40) : U(...S.A); brake = 0; lag = Math.floor(U(...S.lag)); extra = rnd() < 0.3 ? Math.floor(U(0, 90)) : 0; looks = rnd() > 0.15; skipSwing = false; }
            const a = Math.atan2(p.x + P.W / 2 - An.x, p.y + P.H / 2 - An.y) * 180 / Math.PI;
            // the spike chase is running: no time to pump a big swing, go as soon as it'll carry you
            if (Object.keys(w.s.chase || {}).length) { A = Math.min(A, S.look ? 30 : 20); extra = 0; }
            amp = Math.max(amp, Math.abs(a)); const railOk = !Rv.to || An.x >= Math.max(Rv.x, Rv.to[0]) - 2; if (!ready && amp >= A && railOk) { ready = true; readyAt = f; }
            const vlag = hist[Math.max(0, hist.length - 1 - lag)];
            inp = { ...NO_INPUT, j: true, r: vlag > 0, l: vlag <= 0 };
            if (S.look && f % 8 === 0 && brake <= 0 && swingBad(w)) brake = 40;
            if (brake > 0) { brake--; inp.r = vlag <= 0; inp.l = vlag > 0; }
            const want = ready && f - readyAt >= extra && p.vx > 0 && a >= th && a <= th + 45; const rt0 = Math.floor(U(...S.re));
            if (p.vx < 0) skipSwing = false;
            if (want && skipSwing) { /* waiting for the next swing */ }
            else if (want && S.look && looks && looksBad(w, rt0, Math.round(U(-8, 8)))) { th = U(...S.th); skipSwing = true; }
            else if (want) { inp.j = false; reT = rt0; }
        } else if (p.rope) { inp = { ...NO_INPUT, j: f % 30 < 20 }; onVine = null;
        } else if (p.cannon) { inp = { ...NO_INPUT, j: f % 24 < 12 }; reT = -1; onVine = null;
        } else {
            onVine = null;
            if (reT > 0) reT--;
            if (p.grounded) {
                reT = -1;
                const fx = Math.floor(p.x + P.W + edge), fy = Math.floor(p.y + P.H + 0.1);
                const onSl = w.L.dev.slide.some(sl => fx + 0.5 >= Math.min(sl.x, sl.to[0]) - 0.5 && fx + 0.5 <= Math.max(sl.x, sl.to[0]));
                // a rail vine ahead: wait at the edge until it's coming past, just in front of you
                const rail = w.L.dev.vine.find(v => v.to && Math.min(v.x, v.to[0]) <= p.x + 6 && Math.max(v.x, v.to[0]) >= p.x);
                if (!solid(w.L, fx, fy) && jHeld === 0 && rail) {
                    const a1 = vineAnchor(rail, w.s.t), a0 = vineAnchor(rail, w.s.t - 1);
                    if (!(a1.x > p.x + 0.5 && a1.x < p.x + 3.5 && a1.x >= a0.x)) { inp.r = false; inp.j = false; }
                    else jHeld = jumpHold;
                } else if ((!solid(w.L, fx, fy) || w.L.grid[fy - 1]?.[fx] === '^' || solid(w.L, Math.floor(p.x + P.W + 0.3), fy - 1)) && !onSl && jHeld === 0) jHeld = jumpHold;
            }
            // anyone jumps a saw rolling at them on the floor (they can see it)
            if (p.grounded && jHeld === 0 && w.L.dev.saw?.some(v => { const q = v.to ? moverPos(v, w.s.t) : v; const dx = q.x - (p.x + P.W); return Math.abs(q.y - (p.y + P.H)) < 1.3 && dx > 0.5 && dx < (S.look ? 1.8 : 2.4); })) jHeld = jumpHold;
            if (p.grounded && jHeld === 0 && !S.look && w.L.dev.barrel?.some(b => { const dx = b.x - (p.x + P.W); return Math.abs(b.y + 1 - (p.y + P.H)) < 0.5 && dx > 0.3 && dx < 1.6; }) && rnd() < 0.08) jHeld = jumpHold;
            if (FALL && w.s.p.grounded && S.look && jHeld === 0 && f % 3 === 0 && groundBad(w, 0)) { if (!groundBad(w, 14)) jHeld = 14; else if (groundBad(w, 0, 24) && !waitBad(w)) stopF = 3; }
            if (stopF > 0 && jHeld === 0) { stopF--; inp.r = false; inp.j = false; }
            if (FALL && w.s.p.grounded && S.look && jHeld === jumpHold && dropBad(w, jumpHold)) { jHeld = 0; inp.r = false; inp.j = false; waitN++; if (waitN % 90 === 89) { jumpHold = Math.floor(U(10, 22)); edge = U(0.1, 1.1); } }
            if (FALL && !S.look && jHeld === 0 && w.s.p.grounded && rnd() < 0.02) jHeld = Math.floor(U(6, 18));
            if (jHeld > 0) { inp.j = true; jHeld--; }
            else if (!p.grounded && reT !== 0 && reT !== -1) inp.j = false; else if (!p.grounded) inp.j = true;
        }
        const vineNear = w.L.dev.vine.some(v => Math.abs(v.x - (w.s.p.x + P.W / 2)) < 5 && w.s.p.y < v.y + v.len + 1);
        if (FALL && !w.s.p.grounded && !w.s.p.rope && w.s.p.vy > 2 && !vineNear && w.s.p.y + P.H > floorY + 2) {
            if (f % (S.look ? 1 : 12) === 0) sdir = (!S.look && rnd() < 0.3) ? 1 : steer(w, S.look ? 24 : 8);
            inp.r = sdir > 0; inp.l = sdir < 0;
        }
        if (w.s.p.grounded) floorY = Math.round(w.s.p.y + P.H);
        px = w.s.p.x;
        const ev = step(w, inp);
        if (ev.some(e => e.type === 'win')) res = 'win';
        else if (ev.some(e => e.type === 'death')) res = `fell x${Math.round(px / 2) * 2} ${ev.find(e => e.type === 'death').why || ''}`.trim();
        else if (nx && w.s.p.grounded && w.s.p.x + P.W / 2 > nx.x - 1.5 && Math.abs(w.s.p.y + P.H - (nx.y + 1)) < 0.6) res = 'win';
    }
    return res || `stuck x${Math.round(w.s.p.x)} y${Math.round(w.s.p.y)}${w.s.p.rope ? ' on ' + w.s.p.rope : ''}`;
}

/** Every leg (start → flag 1 → … → goal), N kids each. Legs: [{ from, to, ok, n, rate, fails }] */
export function kidTest(level, { N = 120, style = 'skilled', seed = 12345, legs = null } = {}) {
    const S = STYLES[style]; if (!S) throw new Error(`no kid style '${style}'`);
    const R = makeRnd(seed);
    const FALL = level.kidFall ?? (level.devices || []).some(d => HAZARDS.includes(d.type));
    const L0 = compile(level).L;
    const flags = (level.devices || []).filter(d => d.type === 'flag').sort((a, b) => a.x - b.x);
    const starts = [{ x: L0.start.x, y: L0.start.y, name: 'start' }, ...flags.map(f => ({ x: f.x, y: f.y, name: f.id || `flag@${f.x},${f.y}` }))];
    const out = [];
    for (let si = 0; si < starts.length; si++) {
        if (legs && !legs.includes(si)) continue;
        const st = starts[si], nx = starts[si + 1] || null;
        let ok = 0; const fails = {};
        for (let n = 0; n < N; n++) { const r = oneRun(level, st, nx, S, R, FALL); if (r === 'win') ok++; else fails[r] = (fails[r] || 0) + 1; }
        out.push({ from: st.name, to: nx ? nx.name : 'goal', ok, n: N, rate: ok / N, fails: Object.entries(fails).sort((a, b) => b[1] - a[1]).slice(0, 4) });
    }
    return out;
}

// CLI
if (import.meta.url === `file://${process.argv[1]}`) {
    const arg = process.argv[2], N = +(process.argv[3] || 120), only = process.argv[4];
    if (!arg) { console.log('usage: node tools/kid.mjs <course id | level file> [N] [skilled|careless]'); process.exit(1); }
    let level;
    if (arg.endsWith('.js')) level = (await import(new URL(arg, `file://${process.cwd()}/`).href)).default;
    else { const { byId } = await import('../levels/index.js'); level = byId[arg]; if (!level) { console.log(`no course '${arg}'`); process.exit(1); } }
    for (const style of only ? [only] : ['skilled', 'careless']) {
        const r = kidTest(level, { N, style });
        let run = 1;
        for (const g of r) { run *= g.rate; console.log(`${level.id} ${style.padEnd(8)} ${g.from.padEnd(10)} → ${g.to.padEnd(10)} ${String(g.ok).padStart(3)}/${g.n}  ${JSON.stringify(g.fails)}`); }
        console.log(`${level.id} ${style.padEnd(8)} whole run ≈ ${(run * 100).toFixed(0)}%`);
    }
}
