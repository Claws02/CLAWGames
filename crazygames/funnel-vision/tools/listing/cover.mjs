// node tools/listing/cover.mjs OUT.png W H land|tall|square [truck]
// One cover: the truck running from a full-size storm, with the title standing in the scene.
import fs from 'node:fs'; import { sign } from './sign.mjs'; import { PALETTES } from '../../src/palettes.js'; import { stage } from './stage.mjs';
import { createRun, step } from '../../src/sim.js'; import { driver } from '../../qa/drivers.mjs';
const [out, W, H, shape, truck = 'pickup'] = process.argv.slice(2), region = 'prairie', S = stage(+W, +H), v = S.view;
let q = 7; Math.random = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
const run = createRun({ region, truck, seed: 5 }), f = driver({ target: 30, hold: 40, skill: 1 });
// the light just before it hits: slate sky, sun still on the wheat
Object.assign(PALETTES.prairie, { top: 0x2b363d, mid: 0x64777b, horizon: 0xf4e2b0, cloud: 0x333f45, lit: 0x9aa79f, fog: 0xd6c9a0, sky: 0xa9b9bd, funnel: 0x3f494f, funnelLit: 0xa9aca0, dust: 0xa08a63 });
v.setRegion(region); v.setTruck(truck); v.cut(); S.quiet(true);
for (let i = 0; i < 60 * 9; i++) { step(run, f(run)); for (const e of run.events) v.event(e, run); if (i % 2) v.frame(run, 1, 1 / 30, {}); }
const s = run.vort[0], F = {
    land: { dist: 46, side: -0.2, cam: [9.4, 3.5, 2.2], look: [-6, -4.6, 5.0], fov: 50, sign: { at: [-.4, .36], d: 15, w: .52 } },
    tall: { dist: 46, side: 0.1, cam: [11.2, 3.6, 2.4], look: [-6, -0.3, 7.0], fov: 62, sign: { at: [0, .6], d: 16, w: .9 } },
    square: { dist: 44, side: 0.12, cam: [9.8, 3.4, 2], look: [-6, -0.3, 5.4], fov: 58, sign: { at: [0, .43], d: 15, w: .9 } },
}[shape];
const A = -2.0, // the sun is on this side, so the truck's nose is lit
     fx = Math.sin(A), fz = Math.cos(A), at = (a, r, y) => [run.x + fx * a + fz * r, y, run.z + fz * a - fx * r];
run.x = run.px = s.x + fx * F.dist + fz * F.dist * F.side; run.z = run.pz = s.z + fz * F.dist - fx * F.dist * F.side; run.dir = run.pdir = A - 0.3; run.vx = fx * 24; run.vz = fz * 24; run.falling.length = 0;
s.s = 1.5; s.R = 11; run.offroad = 1; run.probes.length = 0;
const fly = (k, a, r, y, yaw, tilt, vv = 0) => { const p = at(a, r, y); run.airborne.push({ k, v: vv, vort: s, x: p[0], y: p[1], z: p[2], a: (A + yaw) / 1.4, t: 1, spin: tilt }); };
run.airborne = run.airborne.filter(o => o.y > 9);
const T = {
    land: [['cow', -9, 5.2, 8.6, 0.9, 0.35]],
    tall: [['cow', -5, 3.9, 5.6, 0.9, 0.35]],
    square: [['cow', -5, 4.9, 4.2, 0.9, 0.35]],
}[shape]; for (const t of T) fly(...t);
run.chunks.forEach(c => { for (const o of c.objs) if (Math.hypot(o.x - run.x, o.z - run.z) < (o.k === 'tree' ? 46 : 17) || (Math.hypot(o.x - s.x, o.z - s.z) < 22)) o.gone = true; }); v.event({ e: 'chunks' }, run); v.cut();
const shot = { pos: at(...F.cam), look: at(...F.look), fov: F.fov };
// the title hangs square to the camera: at = where on the picture (-1 to 1), d = how far away, w = share of the width
{ const m = sign(), sub = (a, b) => a.map((n, i) => n - b[i]), unit = a => { const l = Math.hypot(...a); return a.map(n => n / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const z = unit(sub(shot.look, shot.pos)), x = unit(cross(z, [0, 1, 0])), y = cross(x, z), q = F.sign, hh = Math.tan(F.fov * Math.PI / 360) * q.d, hw = hh * W / H, k = hw * 2 * q.w / 5.3;
    const o = shot.pos.map((n, i) => n + z[i] * q.d + x[i] * hw * q.at[0] + y[i] * (hh * q.at[1] - 1.2 * k)); m.matrixAutoUpdate = false; m.matrix.set(x[0] * k, y[0] * k, -z[0] * k, o[0], x[1] * k, y[1] * k, -z[1] * k, o[1], x[2] * k, y[2] * k, -z[2] * k, o[2], 0, 0, 0, 1); v.scene.add(m); }
for (let i = 0; i < 24; i++) v.frame(run, 1, 1 / 30, { lobby: { x: 0, y: 0, d: 10 }, shot, calm: true });
S.quiet(false); v.frame(run, 1, 1 / 60, { lobby: { x: 0, y: 0, d: 10 }, shot, calm: true }); fs.writeFileSync(out, S.png()); process.exit(0);
