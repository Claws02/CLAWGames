// ELEMENTAL: a great move, led by the thumb. Args: element, then what lies in its way (lava, water, ice).
//   elemental-great:air:lava
const HUD = '#hud{visibility:hidden!important}#hud .tr-great,#hud .tr-great *{visibility:visible}#boot-error{display:none}';
export const arena = async (c, set) => {
    await c.wait(() => window.__EL?.lab && window.__EL.ready);
    await c.ev(async () => { const R = await import(new URL('src/engine/Renderer.js', location.href)); R.setQuality('high'); window.R = R; window.GND = (await import(new URL('src/world/Ground.js', location.href))).Ground; });
    await c.css(HUD); await c.page.touchscreen.tap(270, 300);      // (the first touch starts the sound)
    await c.ev(o => { const L = __EL.lab; Object.assign(L.set, { element: 'all', lock: 'on', movement: 'on', swing: 'on', theirs: 'same', skill: 'normal', hurt: 'off', list: 'off', rings: 'off', power: 'three' }, o); __EL.vitals.invulnerable = L.set.hurt === 'off'; L.start(); L.panel.setup.close(); L.next(); }, set);
};
// Where they stand, and what it takes up lies, in the move's own reach (-1..1 sideways, -1..1 away from you). The thumb goes for each in turn, and by what it takes up after the first.
const THEM = [[-0.75, 0.05], [0.02, 0.5], [0.78, 0.1]], POOL = [0.15, -0.25], TURN = 1.15;
export default {
    url: '?scene=training', secs: 8,
    setup: c => arena(c, { opponent: 'partners' }),
    async ready(c) {
        const [el = 'air', on] = c.args; await c.ff(1);
        await c.ev(el => {
            const L = __EL.lab, H = (x, z) => GND.height(x, z), put = (f, x, z) => { f.body.position.set(x, H(x, z) + 1, z); f.body.velocity.set(0, 0, 0); }; window.put = put; for (const f of L.fighters) if (!f.hero) f.c.mind = () => {};
            L.moves.clear(); put(L.hero, 0, 9); const them = window.them = L.fighters.filter(f => !f.hero); them.forEach((f, i) => { f.c.hp = f.c.maxHp = 1e4; put(f, [-5, 0.5, 6][i] ?? 3, [-3, -7, -2][i] ?? 0); });
            L.target = null; L.lock(them[1] || them[0]); __EL.cam.yaw = 0; L.hero.used = el; L.hero.will = 1; L.panel.great();
        }, el);
        await c.ff(0.6); c.sign = await c.ev(() => { const r = document.querySelector('.tr-great').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await c.down(...c.sign);
        c.room = await c.ev(([them3, pool, on]) => { const L = __EL.lab, G = window.G0 = L.moves.great.of(L.hero), R = 10, w = ([x, y]) => [G.C.x + G.side.x * x * R + G.f.x * y * R, G.C.z + G.side.z * x * R + G.f.z * y * R]; window.goals = them3.map((p, i) => { put(them[i], ...w(p)); return () => them[i].body.position; }); const q = w(pool); goals.push(() => ({ x: q[0], z: q[1] })); if (on) L.moves.M.pool(...q, 3.2, { kind: on, secs: 30, apart: true }); return L.thumb.room; }, [THEM, POOL, on]);
        await c.ff(0.25); c.b = [0, 0];
    },
    async frame(c, t) {
        const [x0, y0] = c.sign, end = 0.5 + TURN * 4;
        if (t < end) {
            const order = c.args[1] ? [0, 3, 1, 2] : [0, 1, 2, 3], g = await c.ev(i => { const G = window.G0, p = goals[i](); return [((p.x - G.C.x) * G.side.x + (p.z - G.C.z) * G.side.z) / 10, ((p.x - G.C.x) * G.f.x + (p.z - G.C.z) * G.f.z) / 10]; }, order[Math.min(3, Math.floor(Math.max(0, t - 0.5) / TURN))]);
            const k = 1 - Math.exp(-6.5 / c.FPS), cl = v => Math.max(-1, Math.min(1, v)); c.b[0] += (cl(g[0]) - c.b[0]) * k; c.b[1] += (cl(g[1]) - c.b[1]) * k;
            await c.move(x0 + c.b[0] * (c.b[0] > 0 ? c.room : 95), y0 - c.b[1] * 95);
        } else if (!c.let) { c.let = true; await c.up(); }
    },
    note: c => c.ev(() => { const G = __EL.lab.moves.great.of(__EL.lab.hero); return G ? { at: [+G.P.x.toFixed(1), +G.P.z.toFixed(1)], phase: G.phase, fed: G.F?.name, caught: G.caught?.length } : null; }),
};
