// node tools/listing/cover.mjs OUT.png W H land|tall|square [region] [truck]
// The cover scene without its title (title.py adds that): the truck running from a full-size storm.
import fs from 'node:fs'; import { stage } from './stage.mjs';
import { createRun, step } from '../../src/sim.js'; import { driver } from '../../qa/drivers.mjs';
const [out, W, H, shape, region = 'prairie', truck = 'hatch'] = process.argv.slice(2), S = stage(+W, +H), v = S.view;
let q = 7; Math.random = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
const run = createRun({ region, truck, seed: 5 }), f = driver({ target: 30, hold: 40, skill: 1 });
v.setRegion(region); v.setTruck(truck); v.cut(); S.quiet(true);
for (let i = 0; i < 60 * 9; i++) { step(run, f(run)); for (const e of run.events) v.event(e, run); if (i % 2) v.frame(run, 1, 1 / 30, {}); }
const s = run.vort[0], F = {
    land: { dist: 40, side: 0.02, cam: [9, 3.2, 2.4], look: [-6, 1.6, 4.6], fov: 51 },
    tall: { dist: 42, side: 0.04, cam: [10.2, 3.2, 3.2], look: [-6, -0.4, 4.4], fov: 64 },
    square: { dist: 40, side: 0.06, cam: [10.2, 3.4, 3], look: [-6, -0.5, 3.4], fov: 58 },
}[shape];
const A = -2.0, // the sun is on this side, so the truck's nose is lit
     fx = Math.sin(A), fz = Math.cos(A), at = (a, r, y) => [run.x + fx * a + fz * r, y, run.z + fz * a - fx * r];
run.x = run.px = s.x + fx * F.dist + fz * F.dist * F.side; run.z = run.pz = s.z + fz * F.dist - fx * F.dist * F.side; run.dir = run.pdir = A - 0.3; run.vx = fx * 24; run.vz = fz * 24; run.falling.length = 0;
s.s = 1.5; s.R = 11; run.offroad = 1; run.probes.length = 0;
const fly = (k, a, r, y, yaw, tilt, vv = 0) => { const p = at(a, r, y); run.airborne.push({ k, v: vv, vort: s, x: p[0], y: p[1], z: p[2], a: (A + yaw) / 1.4, t: 1, spin: tilt }); };
run.airborne = run.airborne.filter(o => o.y > 9);
const T = {
    land: [['cow', -1, 4.4, 5.3, -0.75, 0.5], ['cow', -20, -13, 12, 0, 0.8], ['barn', -26, 22, 11, 0.5, 0.4], ['tree', -24, -11, 21, 0, 1.9], ['hay', -12, -6.5, 7, 0, 1]],
    tall: [['cow', 0, -2.7, 7.3, -0.1, 0.5], ['cow', -20, 8, 15, 0.8, -0.7], ['barn', -26, -13, 7, 0.1, 0.4], ['tree', -24, 6, 25, 0, 1.9], ['hay', -13, 4.5, 7.4, 0, 1]],
    square: [['cow', 0, -3.7, 6, -0.1, 0.5], ['cow', -20, 9, 12, 0.8, -0.7], ['barn', -26, 11, 6.4, 0.6, 0.4], ['tree', -24, 12, 19, 0, 1.9], ['hay', -13, -11, 4.6, 0, 1]],
}[shape]; for (const t of T) fly(...t);
run.chunks.forEach(c => { for (const o of c.objs) if (Math.hypot(o.x - run.x, o.z - run.z) < 17 || (Math.hypot(o.x - s.x, o.z - s.z) < 22)) o.gone = true; }); v.event({ e: 'chunks' }, run); v.cut();
const shot = { pos: at(...F.cam), look: at(...F.look), fov: F.fov };
for (let i = 0; i < 24; i++) v.frame(run, 1, 1 / 30, { lobby: { x: 0, y: 0, d: 10 }, shot, calm: true });
S.quiet(false); v.frame(run, 1, 1 / 60, { lobby: { x: 0, y: 0, d: 10 }, shot, calm: true }); fs.writeFileSync(out, S.png()); process.exit(0);
