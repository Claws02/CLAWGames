import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, KINDS, MISSIONS, REGIONS, TRUCKS, UPGRADES, mission, rankOf, stats } from '../src/data.js';
import { BLOCK, DT, createRun, chunkObjects, onRoad, pullAt, step } from '../src/sim.js';
import { buy, clean, daily, dayKey, isOpen, settle, swapMission } from '../src/career.js';
import { driver, DRIVERS } from './drivers.mjs';
const lv = n => Object.fromEntries(UPGRADES.map(u => [u.id, n]));
const play = (o, D, each) => { const run = createRun(o), f = driver(D); let n = 0; while (run.phase !== 'over' && n++ < 60 * 240) { step(run, f(run)); if (each) each(run); } return run; };

test('every region ends for every driver, and no number goes bad', () => {
    for (const r of REGIONS) for (const [name, D] of Object.entries(DRIVERS)) for (let s = 1; s <= 3; s++) {
        const run = play({ region: r.id, seed: s * 71, levels: lv(s * 3), truck: TRUCKS[s].id }, D, q => { for (const k of ['x', 'z', 'y', 'vx', 'vz', 'dir', 'yaw', 'held', 'hp']) assert.ok(Number.isFinite(q[k]), `${r.id} ${name} ${k}`); assert.ok(q.held >= 0 && q.airborne.length <= 46); });
        assert.equal(run.phase, 'over', `${r.id} ${name}`); assert.ok(run.stats.banked >= 0);
    }
});
test('the same seed and input give the same chase', () => {
    const a = play({ region: 'pines', seed: 9 }, DRIVERS.normal), b = play({ region: 'pines', seed: 9 }, DRIVERS.normal);
    assert.deepEqual(a.stats, b.stats);
});
test('footage counts only after it is uploaded', () => {
    const run = createRun({ region: 'prairie', seed: 3 }); const f = driver({ target: 30, hold: 5, skill: 1 }); let had = 0;
    while (run.phase === 'chase' && !run.stats.banks) { had = run.held; step(run, f(run)); assert.ok(run.stats.banks || run.stats.probes || run.stats.banked === 0); }
    assert.ok(run.stats.maxBank > 0 && Math.abs(run.stats.maxBank - had) < 5 && run.held === 0);
});
test('getting thrown costs three quarters of what you hold', () => {
    const run = createRun({ region: 'prairie', seed: 4 }); run.held = 1000; const v = run.vort[0]; run.x = v.x; run.z = v.z; step(run, {}); const e = run.events.find(q => q.e === 'toss');
    assert.ok(e && Math.abs(e.keep - 250) < 1 && Math.abs(e.lost - 750) < 1); let n = 0; while (run.phase !== 'over' && n++ < 1200) step(run, {}); assert.equal(run.end, 'tossed'); assert.ok(run.stats.air > 20);
});
test('money zones pay more as they get closer, and tires buy distance', () => {
    for (let i = 1; i < BANDS.length; i++) assert.ok(BANDS[i].r < BANDS[i - 1].r && BANDS[i].m > BANDS[i - 1].m);
    const reach = l => { const s = stats(lv(l)); return 14 * Math.log(34 * 1.4 / (s.accel * s.grip)); };
    assert.ok(reach(0) > 8 && reach(10) < 0, `${reach(0)} ${reach(10)}`); assert.ok(pullAt(1, 0) > pullAt(1, 20));
});
test('a new driver can survive the first storm by keeping some distance', () => {
    let n = 0; for (let s = 0; s < 20; s++) n += play({ region: 'prairie', seed: 100 + s, first: true }, DRIVERS.normal).end === 'survived'; assert.ok(n >= 17, `${n} of 20`);
});
test('doing nothing is never the best plan, and hugging the edge is not either', () => {
    const avg = D => { let t = 0; for (let s = 0; s < 12; s++) t += play({ region: 'prairie', seed: 40 + s, levels: lv(3) }, D).stats.banked; return t / 12; };
    const idle = (() => { let t = 0; for (let s = 0; s < 12; s++) { const run = createRun({ region: 'prairie', seed: 40 + s, levels: lv(3) }); while (run.phase !== 'over') step(run, {}); t += run.stats.banked; } return t / 12; })();
    const timid = avg(DRIVERS.timid), normal = avg(DRIVERS.normal), greedy = avg(DRIVERS.greedy); assert.ok(normal > timid * 1.3 && greedy > timid * 1.3 && normal > idle * 1.5, JSON.stringify({ idle, timid, normal, greedy }));
});
test('roads stay clear and things never overlap the road', () => {
    for (const r of REGIONS) for (let i = -6; i < 6; i++) for (let j = -6; j < 6; j++) for (const o of chunkObjects(r, 77, i, j, 'cows')) { assert.ok(KINDS[o.k]); assert.ok(!onRoad(o.x, o.z), `${r.id} ${o.k}`); }
    assert.equal(BLOCK, 256);
});
test('any save comes back playable', () => {
    for (const bad of [null, 1, 'x', [], {}, { cash: -5, lv: { engine: 99, tires: 'a' }, own: 'all', truck: 'jet', open: [{ i: -1 }, { i: 3 }, { i: 3 }, null], next: 1e99, done: NaN, set: { sfx: 9 }, region: 'moon', daily: 7, best: { prairie: 'x' } }, { cash: Infinity }]) {
        const s = clean(bad); assert.equal(s.open.length, 3); assert.equal(new Set(s.open.map(m => m.i)).size, 3); assert.ok(Number.isFinite(s.cash) && s.cash >= 0); assert.ok(s.lv.engine <= 10); assert.ok(s.own.includes(s.truck)); assert.ok(s.set.sfx <= 1); assert.deepEqual(clean(JSON.parse(JSON.stringify(s))), s);
    }
});
test('missions pay once, move on, and open regions', () => {
    const s = clean({}); const run = createRun({ region: 'prairie', seed: 1 }); Object.assign(run.stats, { banks: 3, probes: 1, cows: 1, banked: 100 }); run.end = 'survived';
    const r = settle(s, run); assert.equal(r.missions.length, 2); assert.equal(s.done, 2); assert.equal(s.open.length, 3); assert.equal(s.open.find(m => m.i === 2).have, 1); assert.ok(s.cash > 100);
    assert.ok(!isOpen(s, REGIONS[5])); s.done = 60; assert.ok(isOpen(s, REGIONS[5])); s.cash = 1e9; const i = s.open[0].i; assert.ok(swapMission(s, i) && !s.open.some(m => m.i === i)); for (let k = 0; k < MISSIONS.length + 40; k++) { const m = mission(k); assert.ok(m.text && m.n > 0 && m.stat in run.stats, k); }
});
test('the daily storm: one per date, streaks count days in a row, bonus once', () => {
    const s = clean({}); const fin = () => { const r = createRun({ region: 'prairie', seed: 1 }); r.stats.banked = 1000; r.end = 'survived'; return r; };
    assert.deepEqual(daily('2026-12-28', s), daily('2026-12-28', s)); assert.equal(settle(s, fin(), '2026-12-31').daily.streak, 1); assert.equal(settle(s, fin(), '2026-12-31').daily, null); assert.equal(settle(s, fin(), '2027-01-01').daily.streak, 2); assert.equal(settle(s, fin(), '2027-01-03').daily.streak, 1); assert.match(dayKey(), /^\d{4}-\d\d-\d\d$/);
});
test('buying never goes below zero or past the top', () => {
    const s = clean({ cash: 1e9 }); for (let i = 0; i < 20; i++) buy(s, 'engine'); assert.equal(s.lv.engine, 10); s.cash = 10; assert.ok(!buy(s, 'tires') && s.cash === 10);
});
test('a chase is cheap to run', () => { const run = createRun({ region: 'ember', seed: 5, levels: lv(10) }), f = driver(DRIVERS.normal), t = performance.now(); let n = 0; while (run.phase !== 'over' && n < 3600) { step(run, f(run)); n++; } assert.ok((performance.now() - t) / n < 0.6); });
