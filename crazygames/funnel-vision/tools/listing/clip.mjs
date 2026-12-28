// node tools/listing/clip.mjs '{"region","truck","lv","seed","target","t0","t1"}' W H > frames
// Plays a real chase with a test driver and writes each picture (30 a second) as one JSON line
// of what the screen would say, then the raw RGBA. movie.py reads it.
import fs from 'node:fs'; import { stage } from './stage.mjs';
import { createRun, step } from '../../src/sim.js'; import { driver } from '../../qa/drivers.mjs';
const c = JSON.parse(process.argv[2]), W = +process.argv[3], H = +process.argv[4]; console.log = console.warn = (...a) => console.error(...a);
let q = 7; Math.random = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
const S = stage(W, H), v = S.view, l = c.lv, run = createRun({ region: c.region, truck: c.truck, seed: c.seed, levels: { engine: l, tires: l, armor: l, camera: l, uplink: l, probe: l } }), f = driver({ target: c.target, hold: 12, skill: 1 });
v.setRegion(c.region); v.setTruck(c.truck); v.cut(); S.quiet(true);
const usd = n => '$' + Math.round(n).toLocaleString('en-US'); let feed = [], shout = null;
const put = b => { let o = 0; while (o < b.length) { try { o += fs.writeSync(1, b, o); } catch (e) { if (e.code !== 'EAGAIN') throw e; } } };
for (let i = 0; run.t < c.t1 - 1e-6 && run.phase !== 'over'; i++) {
    step(run, f(run)); if (run.t > c.t0 - 5) for (const e of run.events) v.event(e, run);
    for (const e of run.events) {
        const at = run.t, F = (t, n) => feed.unshift({ t, n: n ? '+' + usd(n) : '', at }), Z = (t, k, s, d) => { shout = { t, k, s, at, d }; };
        if (e.e === 'film') F(e.name, e.amount); if (e.e === 'dodge') F('CLOSE CALL', e.amount); if (e.e === 'surgeFilmed') F('SURGE FILMED');
        if (e.e === 'surgeWarn') Z('SURGE!', 'hot', 'It is about to grow', 1.5); if (e.e === 'bank') Z('+' + usd(e.amount), 'up', 'Uploaded', 1.2); if (e.e === 'probeIn') Z('PROBE IN!', 'gold', '+' + usd(e.amount), 1.3);
        if (e.e === 'toss' && e.lost > 1) Z('-' + usd(e.lost), 'bad', 'Footage lost. Memory card: +' + usd(e.keep), 1.9);
    }
    if (i % 2 === 0) continue;
    if (run.t < c.t0) { if (run.t > c.t0 - 5) v.frame(run, 1, 1 / 30, {}); continue; }
    S.quiet(false); v.frame(run, 1, 1 / 30, {}); const p = v.project(run.x, run.y + 1.2, run.z);
    put(Buffer.from(JSON.stringify({ hp: run.hp / run.st.hp, life: run.life / run.region.life, bank: usd(run.stats.banked), held: run.held >= 1 ? usd(Math.floor(run.held)) : '', band: run.phase === 'chase' ? run.band : -1, streak: run.streak, up: run.phase === 'chase' ? run.up : 0, x: p.x, y: p.y, feed: feed.filter(x => run.t - x.at < 2.3).slice(0, 4), shout: shout && run.t - shout.at < shout.d ? { ...shout, a: run.t - shout.at } : null }) + '\n')); put(S.pixels());
}
process.exit(0);
