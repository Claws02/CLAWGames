// The lettering as solid painted letters that stand in the 3D scene, so its light, dust and grass fall on them.
import { createRequire } from 'node:module'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import * as T from '../../vendor/three.min.js'; import { letters } from './lettering.mjs';
const full = createRequire(path.join(process.env.NODE_MODULES || 'node_modules', 'x.js')).resolve('three').replace(/three\.cjs$/, 'three.module.js');
const { ShapeUtils, Vector2 } = await import(pathToFileURL(full).href);
export function sign({ face = [0xf4f2ee, 0xf1e2c6], side = 0x9c2b1c, back = 0x5c1710, depth = .34 } = {}) {
    const pos = [], col = [], c0 = new T.Color(face[1]), c1 = new T.Color(face[0]), s0 = new T.Color(back), s1 = new T.Color(side), c = new T.Color();
    const put = (x, y, z, k) => { const b = z || k === s1 ? 1.25 : 1.9; pos.push(x, y, z); col.push(k.r * b, k.g * b, k.b * b); }; // painted bright, so they read against the cloud
    for (const l of letters()) {
        const o = l.outer.slice(), hs = l.holes.map(h => h.slice()), V = p => p.map(q => new Vector2(q[0], q[1])); if (ShapeUtils.isClockWise(V(o))) o.reverse(); hs.forEach(h => { if (!ShapeUtils.isClockWise(V(h))) h.reverse(); });
        const all = [...o, ...hs.flat()];
        for (const t of ShapeUtils.triangulateShape(V(o), hs.map(V))) for (const i of t) { const [x, y] = all[i]; put(x, y, 0, c.copy(c0).lerp(c1, Math.min(1, Math.max(0, (y + .1) / 2.3)))); }
        for (const ring of [o, ...hs]) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], z = -depth; for (const [p, d, k] of [[a, 0, s1], [a, z, s0], [b, 0, s1], [b, 0, s1], [a, z, s0], [b, z, s0]]) put(p[0], p[1], d, k); });
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(col), 3)); g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, fog: false })); m.castShadow = true; m.frustumCulled = false; return m;
}
