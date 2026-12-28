// Everything solid in the world, built from boxes, cylinders and cones, with colors baked in.
import * as T from '../vendor/three.min.js';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), S = new T.Vector3(1, 1, 1), C = new T.Color();
class Kit {
    constructor() { this.p = []; this.n = []; this.c = []; }
    add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shade = 0) {
        const g = geo.index ? geo.toNonIndexed() : geo;
        g.computeVertexNormals();
        g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S));
        const n = g.attributes.position.count; C.set(color);
        const pa = g.attributes.position.array, na = g.attributes.normal.array;
        for (let i = 0; i < n; i++) {
            const k = 1 - shade * (0.5 - 0.5 * na[i * 3 + 1]); // a touch darker underneath
            this.p.push(pa[i * 3], pa[i * 3 + 1], pa[i * 3 + 2]); this.n.push(na[i * 3], na[i * 3 + 1], na[i * 3 + 2]); this.c.push(C.r * k, C.g * k, C.b * k);
        }
        geo.dispose(); return this;
    }
    box(w, h, d, color, x, y, z, rx, ry, rz) { return this.add(new T.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz, 0.25); }
    cyl(a, b, h, seg, color, x, y, z, rx, ry, rz) { return this.add(new T.CylinderGeometry(a, b, h, seg), color, x, y, z, rx, ry, rz, 0.2); }
    ball(r, d, color, x, y, z, sy = 1) { const g = new T.IcosahedronGeometry(r, d); g.scale(1, sy, 1); return this.add(g, color, x, y, z, 0, 0, 0, 0.35); }
    // a gable roof: ridge along z
    roof(w, h, d, color, x, y, z, ry = 0) {
        const a = w / 2, b = d / 2, v = [[-a, 0, -b], [a, 0, -b], [0, h, -b], [-a, 0, b], [a, 0, b], [0, h, b]];
        const f = [[0, 2, 1], [3, 4, 5], [0, 3, 5], [0, 5, 2], [1, 2, 5], [1, 5, 4]], p = [];
        for (const t of f) for (const i of t) p.push(...v[i]);
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3));
        return this.add(g, color, x, y, z, 0, ry, 0);
    }
    done() {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3));
        g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.n), 3));
        g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.c), 3));
        return g;
    }
}

export function worldModels(pal) {
    const [L1, L2] = pal.leaf, sn = pal.snow, white = sn ? 0xffffff : 0xf2ead9, k = () => new Kit();
    const roof = sn ? 0xf4f8fc : 0x6d7380, red = pal.fire ? 0x8e2f22 : 0xb5402f;
    const out = {};
    const hay = pal.snow ? 0xe6dcc0 : 0xe6bd57;
    out.hay = k().cyl(1, 1, 1.5, 10, hay, 0, 1, 0, 0, 0, Math.PI / 2).cyl(0.62, 0.62, 1.54, 10, 0xc99b3a, 0, 1, 0, 0, 0, Math.PI / 2).done();
    out.fence = k().box(0.18, 1.3, 0.18, white, -2.3, 0.6, 0).box(4.8, 0.2, 0.1, white, 0, 0.95, 0).box(4.8, 0.2, 0.1, white, 0, 0.45, 0).done();
    out.sign = k().box(0.12, 2.2, 0.12, 0x8a8f98, 0, 1.1, 0).box(1.5, 1.0, 0.1, 0xffc83d, 0, 2.3, 0, 0, 0, Math.PI / 4).box(0.16, 0.6, 0.14, 0x2b2b2b, 0, 2.4, 0).done();
    out.bush = k().ball(0.8, 0, L1, 0, 0.5, 0, 0.8).ball(0.55, 0, L2, 0.6, 0.4, 0.2, 0.8).done();
    const cow = k().box(1.0, 0.95, 2.0, 0xfaf6ee, 0, 1.15, 0).box(1.04, 0.5, 0.7, 0x2c2626, 0, 1.4, -0.3).box(1.04, 0.45, 0.45, 0x2c2626, 0, 1.0, 0.62)
        .box(0.6, 0.62, 0.72, 0xfaf6ee, 0, 1.6, 1.3).box(0.5, 0.32, 0.22, 0xf0a7a0, 0, 1.45, 1.72).box(1.0, 0.14, 0.2, 0x2c2626, 0, 1.82, 1.15).box(0.12, 0.7, 0.12, 0x2c2626, 0, 1.2, -1.06, 0.3);
    for (const [x, z] of [[-0.34, 0.75], [0.34, 0.75], [-0.34, -0.75], [0.34, -0.75]]) cow.box(0.24, 0.75, 0.24, 0xe9e2d4, x, 0.37, z);
    out.cow = cow.box(0.4, 0.2, 0.5, 0xf0a7a0, 0, 0.62, -0.45).done();
    if (pal.pine) {
        const t = k().cyl(0.22, 0.32, 1.6, 6, 0x6b4a35, 0, 0.8, 0);
        for (let i = 0; i < 4; i++) t.add(new T.ConeGeometry(2.1 - i * 0.42, 2.3, 7), sn ? (i % 2 ? 0xf3f8fb : L1) : i % 2 ? L2 : L1, 0, 2.2 + i * 1.35, 0, 0, i * 0.7, 0);
        out.tree = t.done();
    } else out.tree = k().cyl(0.25, 0.42, 2.6, 6, 0x6e4c34, 0, 1.3, 0).ball(1.9, 0, L1, 0, 3.8, 0, 0.9).ball(1.35, 0, L2, 1.1, 3.2, 0.5).ball(1.3, 0, L2, -0.8, 4.5, -0.6).done();
    out.rock = k().ball(2, 0, pal.dirt, 0, 0.7, 0, 0.8).ball(1.2, 0, pal.dirt, 1.3, 0.4, 0.6, 0.8).ball(0.9, 0, sn ? 0xffffff : pal.dust, -0.2, 1.8, -0.1, 0.5).done();
    const car = k().box(1.9, 0.75, 4.1, 0x4d8fd6, 0, 0.75, 0).box(1.65, 0.7, 2.0, 0x24303d, 0, 1.42, -0.2).box(1.6, 0.1, 1.8, 0x4d8fd6, 0, 1.8, -0.2).box(1.5, 0.2, 0.1, 0xfff3c0, 0, 0.8, 2.06).box(1.5, 0.2, 0.1, 0xd8392f, 0, 0.8, -2.06);
    for (const [x, z] of [[-0.9, 1.25], [0.9, 1.25], [-0.9, -1.25], [0.9, -1.25]]) car.cyl(0.42, 0.42, 0.3, 10, 0x1d1f24, x, 0.42, z, 0, 0, Math.PI / 2);
    out.car = car.done();
    out.pole = k().cyl(0.14, 0.2, 8, 6, 0x7a5a40, 0, 4, 0).box(2.8, 0.18, 0.18, 0x7a5a40, 0, 7.2, 0).box(0.14, 0.3, 0.14, 0xcfd8dc, -1.2, 7.45, 0).box(0.14, 0.3, 0.14, 0xcfd8dc, 1.2, 7.45, 0).done();
    const pump = k(), H = 9;
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) pump.cyl(0.09, 0.12, H + 0.3, 4, 0x9aa3ab, x * 0.6, H / 2, z * 0.6, z * 0.11, 0, -x * 0.11);
    pump.box(1.5, 0.1, 1.5, 0x9aa3ab, 0, 3.2, 0).box(1.0, 0.1, 1.0, 0x9aa3ab, 0, 6.2, 0).cyl(0.2, 0.2, 0.7, 8, 0x59626b, 0, H + 0.2, 0.2, Math.PI / 2).box(0.08, 1.1, 1.3, red, 0, H + 0.2, -1.3);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; pump.box(0.5, 1.7, 0.06, white, Math.cos(a) * 1.25, H + 0.2 + Math.sin(a) * 1.25, 0.6, 0, 0.35, a - Math.PI / 2); }
    out.pump = pump.done();
    const barn = k().box(9, 5, 10, red, 0, 2.5, 0).box(3.4, 3.6, 0.2, 0xf6efe2, 0, 1.8, 5.02).box(2.9, 3.2, 0.22, red, 0, 1.7, 5.06).box(0.22, 4.3, 0.24, 0xf6efe2, 0, 1.75, 5.09, 0, 0, 0.73).box(0.22, 4.3, 0.24, 0xf6efe2, 0, 1.75, 5.09, 0, 0, -0.73)
        .box(9.1, 0.25, 10.1, 0xf6efe2, 0, 4.95, 0).box(1.5, 1.5, 0.2, 0xf6efe2, 0, 6.2, 5.02).box(1.1, 1.1, 0.22, 0x3c2a26, 0, 6.2, 5.05)
        .roof(6.4, 2.2, 10.9, roof, 0, 7.1, 0).roof(8.98, 2.6, 10, red, 0, 5, 0)
        .box(3.0, 0.3, 11, roof, -3.95, 6.15, 0, 0, 0, 0.98).box(3.0, 0.3, 11, roof, 3.95, 6.15, 0, 0, 0, -0.98);
    out.barn = barn.done();
    out.silo = k().cyl(2, 2, 11, 12, 0xd5dade, 0, 5.5, 0).cyl(2.06, 2.06, 0.3, 12, 0x9aa3ab, 0, 3, 0).cyl(2.06, 2.06, 0.3, 12, 0x9aa3ab, 0, 6.5, 0).cyl(2.06, 2.06, 0.3, 12, 0x9aa3ab, 0, 10, 0).ball(2.02, 1, sn ? 0xffffff : 0x8f9aa5, 0, 11, 0, 0.75).box(0.5, 11, 0.2, 0x9aa3ab, 0, 5.5, 2).done();
    const wall = pal.night ? 0xb9b6d6 : 0xf3e7cf, glass = pal.night || pal.fire ? 0xffd873 : 0x7fb7d6;
    out.house = k().box(7, 3.6, 8, wall, 0, 1.8, 0).roof(8.2, 2.7, 9, sn ? 0xf7fafd : 0x56708f, 0, 3.6, 0).box(1.2, 2.2, 0.15, 0x9b4a3a, 0, 1.1, 4.05).box(1.3, 1.1, 0.15, glass, -2.2, 1.9, 4.03).box(1.3, 1.1, 0.15, glass, 2.2, 1.9, 4.03)
        .box(0.15, 1.1, 1.5, glass, 3.53, 1.9, 1.6).box(0.15, 1.1, 1.5, glass, 3.53, 1.9, -1.8).box(0.15, 1.1, 1.5, glass, -3.53, 1.9, 1.6).box(0.15, 1.1, 1.5, glass, -3.53, 1.9, -1.8).box(0.9, 2.2, 0.9, 0x8d5546, 2.2, 5.6, -1.5).box(7.6, 0.3, 1.8, white, 0, 2.7, 4.9).box(0.2, 2.7, 0.2, white, -3.4, 1.35, 5.6).box(0.2, 2.7, 0.2, white, 3.4, 1.35, 5.6).done();
    return out;
}

// ---- the trucks: body + wheels apart, so the wheels can turn -----------------------------
const RIG = {
    hatch: { w: 1.9, l: 3.7, wheel: 0.46, z: [1.15, -1.15] },
    pickup: { w: 2.1, l: 4.8, wheel: 0.56, z: [1.5, -1.45] },
    van: { w: 2.2, l: 5.0, wheel: 0.5, z: [1.6, -1.5] },
    buggy: { w: 2.2, l: 3.8, wheel: 0.68, z: [1.3, -1.25] },
    rig: { w: 2.5, l: 5.4, wheel: 0.72, z: [1.75, -1.6] },
    tank: { w: 2.9, l: 5.8, wheel: 0.62, z: [2.0, 0, -2.0] },
};
export function truckModel(id) {
    const R = RIG[id] || RIG.hatch, k = new Kit(), dark = 0x23282f, glass = 0x2d4a5c, steel = 0xaab4bd;
    const lights = (y, z, w) => { k.box(0.42, 0.26, 0.1, 0xfff6cf, -w, y, z).box(0.42, 0.26, 0.1, 0xfff6cf, w, y, z).box(0.36, 0.22, 0.1, 0xff4436, -w, y, -z).box(0.36, 0.22, 0.1, 0xff4436, w, y, -z); };
    const dish = (x, y, z) => k.cyl(0.07, 0.07, 0.7, 6, steel, x, y + 0.35, z).add(new T.ConeGeometry(0.62, 0.34, 12), 0xf4f7fa, x, y + 0.86, z + 0.12, -2.2, 0, 0).ball(0.1, 0, 0xff5a3c, x, y + 1.0, z + 0.42);
    const bar = (y, z, w) => { k.box(w, 0.12, 0.2, dark, 0, y, z); for (let i = -1.5; i <= 1.5; i++) k.box(0.26, 0.2, 0.22, 0xffd23f, i * w / 4.2, y + 0.12, z); };
    if (id === 'pickup') {
        k.box(2.1, 0.8, 4.8, 0xd9482f, 0, 0.98, 0).box(1.9, 0.9, 1.7, 0xd9482f, 0, 1.78, 0.35).box(1.94, 0.55, 1.35, glass, 0, 1.86, 0.35).box(1.7, 0.6, 1.74, glass, 0, 1.84, 0.35).box(1.8, 0.1, 1.6, 0xf3efe6, 0, 2.25, 0.3)
            .box(1.8, 0.1, 1.9, dark, 0, 1.4, -1.4).box(0.14, 0.4, 2.0, 0xb93a25, -0.98, 1.5, -1.4).box(0.14, 0.4, 2.0, 0xb93a25, 0.98, 1.5, -1.4).box(2.14, 0.22, 4.84, 0xf3efe6, 0, 0.9, 0).cyl(0.5, 0.5, 0.9, 9, 0xe6bd57, 0, 1.85, -1.5, 0, 0, Math.PI / 2);
        lights(1.05, 2.42, 0.72); bar(2.36, 0.7, 1.5); dish(0.5, 2.3, 0.0);
    } else if (id === 'van') {
        k.box(2.2, 1.9, 4.3, 0xf2f5f7, 0, 1.6, -0.3).box(2.1, 0.95, 1.1, 0xf2f5f7, 0, 1.12, 2.0).box(2.0, 0.85, 0.7, glass, 0, 1.95, 1.72, -0.35).box(2.24, 0.45, 4.34, 0x2f6fd0, 0, 1.35, -0.3).box(2.26, 0.12, 4.36, 0xffd23f, 0, 1.06, -0.3).box(2.23, 0.6, 0.9, glass, 0, 2.0, 0.9);
        lights(1.0, 2.52, 0.78); dish(0, 2.55, -1.1); k.cyl(0.05, 0.05, 1.9, 5, steel, 0.75, 3.4, 0.6);
    } else if (id === 'buggy') {
        k.box(1.3, 0.5, 3.2, 0x39b56a, 0, 0.95, 0).box(1.5, 0.35, 1.0, 0x2c9155, 0, 1.2, 1.2, 0.2).box(1.0, 0.5, 0.8, dark, 0, 1.3, -0.1).box(0.9, 0.55, 0.7, steel, 0, 1.25, -1.3);
        for (const x of [-0.68, 0.68]) k.cyl(0.07, 0.07, 1.5, 6, 0xffd23f, x, 1.85, 0.55, -0.45).cyl(0.07, 0.07, 1.4, 6, 0xffd23f, x, 1.85, -0.75, 0.35).cyl(0.07, 0.07, 1.0, 6, 0xffd23f, x, 2.48, -0.05, Math.PI / 2);
        k.cyl(0.07, 0.07, 1.4, 6, 0xffd23f, 0, 2.48, 0.4, 0, 0, Math.PI / 2).cyl(0.07, 0.07, 1.4, 6, 0xffd23f, 0, 2.48, -0.55, 0, 0, Math.PI / 2).ball(0.3, 1, 0xf28c28, 0, 1.85, -0.05);
        lights(1.15, 1.75, 0.5); bar(2.6, 0.45, 1.3); dish(0.0, 2.45, -0.5);
    } else if (id === 'rig') {
        k.box(2.5, 1.05, 5.4, 0x3d4650, 0, 1.25, 0).box(2.3, 1.0, 2.7, 0x4c5762, 0, 2.2, -0.35).box(2.34, 0.4, 2.3, glass, 0, 2.3, -0.35).box(2.0, 0.42, 2.74, glass, 0, 2.3, -0.35).box(2.6, 0.5, 0.5, 0xffb020, 0, 0.85, 2.75).box(2.56, 0.25, 5.44, 0xffb020, 0, 1.5, 0).box(2.0, 0.12, 2.4, steel, 0, 2.78, -0.35)
            .box(0.3, 0.9, 0.3, steel, -1.3, 1.0, 0).box(0.3, 0.9, 0.3, steel, 1.3, 1.0, 0);
        lights(1.35, 2.72, 0.9); bar(2.92, 0.7, 1.9); dish(0.5, 2.8, -0.8); dish(-0.6, 2.8, -1.1);
    } else if (id === 'tank') {
        k.box(2.9, 0.9, 5.8, 0xe8edf0, 0, 1.0, 0).box(2.5, 0.9, 4.4, 0xe8edf0, 0, 1.75, -0.2).box(2.9, 0.9, 1.4, 0xe8edf0, 0, 1.3, 2.3, 0.5).box(1.9, 0.6, 2.4, 0xd23b2b, 0, 2.4, -0.4).box(2.1, 0.32, 0.9, glass, 0, 2.0, 1.75, 0.35).box(2.54, 0.3, 1.8, glass, 0, 1.95, 0.2).box(2.96, 0.5, 5.6, dark, 0, 0.62, 0).box(3.0, 0.16, 5.9, 0xd23b2b, 0, 1.28, 0);
        lights(1.2, 2.95, 1.05); bar(2.8, 0.5, 1.7); dish(0, 2.7, -0.9); k.cyl(0.3, 0.3, 0.5, 8, steel, 0.9, 2.45, -1.7);
    } else {
        k.box(1.85, 0.72, 3.7, 0x46a6b8, 0, 0.86, 0).box(1.62, 0.7, 2.0, 0x46a6b8, 0, 1.5, -0.35).box(1.66, 0.44, 1.7, glass, 0, 1.56, -0.35).box(1.44, 0.46, 2.04, glass, 0, 1.55, -0.35).box(1.5, 0.08, 1.7, 0x3a8f9f, 0, 1.88, -0.4)
            .box(0.7, 0.5, 1.1, 0xb8693a, -0.62, 0.9, 1.2).box(1.9, 0.2, 0.2, steel, 0, 0.62, 1.88).box(1.9, 0.2, 0.2, steel, 0, 0.62, -1.88, 0, 0, 0.08).box(1.0, 0.3, 0.7, 0x9a6b43, 0.1, 2.07, -0.75);
        lights(0.95, 1.86, 0.62); dish(-0.35, 1.9, 0.0);
    }
    const w = new Kit(), r = R.wheel;
    w.cyl(r, r, 0.42, 14, 0x1b1d21, 0, 0, 0, 0, 0, Math.PI / 2).cyl(r * 0.55, r * 0.55, 0.45, 8, steel, 0, 0, 0, 0, 0, Math.PI / 2).box(0.47, r * 0.9, 0.12, dark, 0, 0, 0);
    return { body: k.done(), wheel: w.done(), at: R.z.flatMap(z => [[-R.w / 2 + 0.05, r, z], [R.w / 2 - 0.05, r, z]]), r, len: R.l };
}
export const probeModel = () => new Kit().cyl(0.55, 0.7, 0.9, 8, 0xffa51f, 0, 0.45, 0).cyl(0.57, 0.6, 0.18, 8, 0x23282f, 0, 0.62, 0).cyl(0.05, 0.05, 0.9, 5, 0xdfe6ea, 0, 1.3, 0).ball(0.2, 0, 0xffffff, 0, 1.8, 0).done();
