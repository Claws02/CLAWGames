// ============================================================
// PORTA POTTY RACER: do the vehicles differ the way their cards say? No browser.
//
// Same upgrades (all at level 4) on every vehicle:
//   ground   gas only on the flat first roof of Neon Rooftops: the fastest speed reached on the wheels
//   glide    launched level at 14 m/s, 40 m up, hands off: how far it glides before it has sunk 40 m
//   climb    gas only on Snowy Slopes (slippery) for 12 s: how far it gets
//   clear    the game's pilot on every stage, every upgrade maxed: which stages it finishes
// Checks: the Turbo Throne is the fastest on the ground and glides the shortest; the Sky Loo glides the furthest by a
// wide margin and is the slowest on the ground; the Monster Dunny grips best (climbs furthest on snow); every vehicle
// finishes stage 1 maxed, and the Classic Potty and the Sky Loo finish every stage maxed.
//
// usage: node qa/potty-vehicles.mjs [--quick]      (--quick skips the 'clear' runs, which take a few minutes)
// ============================================================
import * as S from '../src/games/potty/Sim.js';

const DT = 1 / 60, QUICK = process.argv.includes('--quick');
const L4 = Object.fromEntries(S.UPGRADES.map(u => [u.id, 4])), MAX = Object.fromEntries(S.UPGRADES.map(u => [u.id, S.MAX_LEVEL]));

function ground(veh) {
    const r = S.createRun(7, L4, veh); let top = 0;     // Neon Rooftops: its first 40 m are a flat roof
    for (let t = 0; t < 6 && !r.over && r.body.x < 45; t += DT) { S.step(r, DT, { gas: true }); if (!S.airborne(r)) top = Math.max(top, r.body.vx); }
    return top;
}
function glide(veh) {
    const r = S.createRun(8, L4, veh), b = r.body, x0 = 70, y0 = 200;      // over Sky Islands' first gap and far above anything
    const dx = x0 - b.x, dy = y0 - b.y;
    b.x += dx; b.y += dy; b.vx = 14; b.vy = 0; b.a = 0.2; b.w = 0;
    for (const w of r.wheels) { w.x += dx; w.y += dy; w.vx = 14; w.vy = 0; w.ground = false; }
    r.wingOut = 1; r.air = 1;
    for (let t = 0; t < 60 && b.y > y0 - 40; t += DT) S.step(r, DT, {});
    return b.x - x0;
}
function climb(veh) {
    const r = S.createRun(2, L4, veh);
    for (let t = 0; t < 12 && !r.over; t += DT) S.step(r, DT, S.airborne(r) ? {} : { gas: true });
    return r.dist;
}
function clear(veh) {
    return S.STAGES.map((st, si) => {
        const r = S.createRun(si, MAX, veh);
        for (let t = 0; t < 400 && !r.over; t += DT) S.step(r, DT, S.pilotInput(r));
        return r.over === 'finish';
    });
}

const res = {};
for (const v of S.VEHICLES) {
    res[v.id] = { ground: ground(v.id), glide: glide(v.id), climb: climb(v.id), clear: QUICK ? null : clear(v.id) };
    const q = res[v.id];
    console.log(`${v.name.padEnd(14)} ground ${q.ground.toFixed(1)} m/s · glide ${Math.round(q.glide)} m · snow climb ${Math.round(q.climb)} m${q.clear ? ` · clears ${q.clear.map((ok, i) => ok ? i + 1 : '-').join(' ')}` : ''}`);
}
let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) bad++; };
const C = res.classic, T = res.turbo, M = res.monster, G = res.glider;
ok(T.ground > C.ground * 1.15 && T.ground > M.ground && T.ground > G.ground, 'the Turbo Throne is the fastest on the ground (15% over the Classic at least)');
ok(T.glide < C.glide, 'the Turbo Throne glides shorter than the Classic');
ok(G.glide > C.glide * 1.3 && G.glide > M.glide && G.glide > T.glide, 'the Sky Loo glides the furthest (30% over the Classic at least)');
ok(G.ground < C.ground && G.ground < T.ground, 'the Sky Loo is slower on the ground than the Classic');
ok(M.climb > C.climb, 'the Monster Dunny climbs further on snow than the Classic');
{ const st = v => S.stats(L4, v); ok(S.VEHICLES.every(v => st('monster').grip >= st(v.id).grip && st('monster').tank >= st(v.id).tank), 'the Monster Dunny has the most grip and the biggest tank'); }
if (!QUICK) {
    ok(Object.values(res).every(q => q.clear[0]), 'every vehicle finishes stage 1 with every upgrade maxed');
    ok(C.clear.every(Boolean), 'the Classic Potty finishes every stage maxed (no vehicle is needed to finish the game)');
    ok(G.clear.every(Boolean), 'the Sky Loo finishes every stage maxed');
}
console.log(bad ? `\nPOTTY VEHICLES FAIL (${bad})` : '\nPOTTY VEHICLES PASS');
if (bad) process.exit(1);
