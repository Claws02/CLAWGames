// ELEMENTAL: a great move, led by the thumb. Args: element, then what lies in its way (lava, water, ice).
//   elemental-great:air:lava
const HUD = '#hud{visibility:hidden!important}#hud .tr-great,#hud .tr-great *{visibility:visible}#boot-error{display:none}';
export const arena = async (c, set) => {
    await c.wait(() => window.__EL?.lab && window.__EL.ready);
    await c.ev(async () => { const R = await import(new URL('src/engine/Renderer.js', location.href)); R.setQuality('high'); window.R = R; window.GND = (await import(new URL('src/world/Ground.js', location.href))).Ground; });
    await c.css(HUD); await c.page.touchscreen.tap(270, 300);      // (the first touch starts the sound)
    await c.ev(o => { const L = __EL.lab; Object.assign(L.set, { element: 'all', lock: 'on', movement: 'on', swing: 'on', theirs: 'same', skill: 'normal', hurt: 'off', list: 'off', rings: 'off', power: 'three' }, o); __EL.vitals.invulnerable = L.set.hurt === 'off'; L.start(); L.panel.setup.close(); L.next(); }, set);
};
// Where the thumb takes it, in the move's own reach (-1..1 sideways, -1..1 away from you), and when. They stand on its way; what it takes up lies near the end of it.
const WAY = [[0, -0.75, 0.05], [0.9, -0.7, 0.1], [1.7, -0.3, 0.4], [2.5, 0.15, 0.62], [3.3, 0.62, 0.3], [4.0, 0.85, -0.1], [4.6, 0.45, -0.1], [5.25, -0.1, 0.15]], THEM = [[-0.32, 0.4], [0.15, 0.62], [0.6, 0.34]], POOL = [0.82, -0.08];
const at = t => { let i = 0; while (i < WAY.length - 2 && t > WAY[i + 1][0]) i++; const [a, x, y] = WAY[i], [b, X, Y] = WAY[i + 1], k = Math.max(0, Math.min(1, (t - a) / (b - a))), e = k * k * (3 - 2 * k); return [x + (X - x) * e, y + (Y - y) * e]; };
export default {
    url: '?scene=training', secs: 8,
    setup: c => arena(c, { opponent: 'partners' }),
    async ready(c) {
        const [el = 'air', on] = c.args; await c.ff(1);
        await c.ev(el => {
            const L = __EL.lab, H = (x, z) => GND.height(x, z), put = (f, x, z) => { f.body.position.set(x, H(x, z) + 1, z); f.body.velocity.set(0, 0, 0); }; window.put = put;
            L.moves.clear(); put(L.hero, 0, 9); const them = window.them = L.fighters.filter(f => !f.hero); them.forEach((f, i) => { f.c.hp = f.c.maxHp = 1e4; put(f, [-5, 0.5, 6][i] ?? 3, [-3, -7, -2][i] ?? 0); });
            L.target = null; L.lock(them[1] || them[0]); __EL.cam.yaw = 0; L.hero.used = el; L.hero.will = 1; L.panel.great();
        }, el);
        await c.ff(0.6); c.sign = await c.ev(() => { const r = document.querySelector('.tr-great').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await c.down(...c.sign);
        c.room = await c.ev(([them3, pool, on]) => { const L = __EL.lab, G = L.moves.great.of(L.hero), R = 10, w = ([x, y]) => [G.C.x + G.side.x * x * R + G.f.x * y * R, G.C.z + G.side.z * x * R + G.f.z * y * R]; them.forEach((f, i) => put(f, ...w(them3[i] || [0, 0.9]))); if (on) L.moves.M.pool(...w(pool), 3.2, { kind: on, secs: 30, apart: true }); return L.thumb.room; }, [THEM, POOL, on]);
        await c.ff(0.25);
    },
    async frame(c, t) {
        const [x0, y0] = c.sign;
        if (t < 5.3) { const [x, y] = at(t); await c.move(x0 + x * (x > 0 ? c.room : 95), y0 - y * 95); } else if (!c.let) { c.let = true; await c.up(); }
    },
    note: c => c.ev(() => { const G = __EL.lab.moves.great.of(__EL.lab.hero); return G ? { at: [+G.P.x.toFixed(1), +G.P.z.toFixed(1)], phase: G.phase, fed: G.F?.name, caught: G.caught?.length } : null; }),
};
