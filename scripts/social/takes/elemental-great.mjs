// ELEMENTAL: a great move, led by the thumb. Args: element, then what lies in its way (lava, water, ice).
//   elemental-great:air:lava
const HUD = '#hud .tr-tags,#hud .tr-list,#hud .tr-you,#hud .tr-them,#hud .tr-gear,#hud .tr-hint,#hud .tr-say,#hud .tr-combo,#hud .tr-coach,#hud .tr-lock,#hud .tr-mineboosts,#hud .tr-held,#hud .tr-now,#hud .tr-charge,#hud .fps,#boot-error{visibility:hidden!important}';
export const arena = async (c, set) => {
    await c.wait(() => window.__EL?.lab && window.__EL.ready);
    await c.ev(async () => { const R = await import(new URL('src/engine/Renderer.js', location.href)); R.setQuality('high'); window.R = R; window.GND = (await import(new URL('src/world/Ground.js', location.href))).Ground; });
    await c.css(HUD); await c.page.touchscreen.tap(270, 300);      // (the first touch starts the sound)
    await c.ev(o => { const L = __EL.lab; Object.assign(L.set, { element: 'all', lock: 'on', movement: 'on', swing: 'on', theirs: 'same', skill: 'normal', hurt: 'off', list: 'off', rings: 'off', power: 'three' }, o); __EL.vitals.invulnerable = L.set.hurt === 'off'; L.start(); L.panel.setup.close(); L.next(); }, set);
};
export default {
    url: '?scene=training', secs: 13,
    setup: c => arena(c, { opponent: 'partners' }),
    async ready(c) {
        const [el = 'air', on] = c.args; await c.ff(1);
        await c.ev(([el, on]) => {
            const L = __EL.lab, H = (x, z) => GND.height(x, z), put = (f, x, z) => { f.body.position.set(x, H(x, z) + 1, z); f.body.velocity.set(0, 0, 0); };
            L.moves.clear(); put(L.hero, 0, 9); const them = L.fighters.filter(f => !f.hero); them.forEach((f, i) => { f.c.hp = f.c.maxHp = 1e4; put(f, [-5, 0.5, 6][i] ?? 3, [-3, -7, -2][i] ?? 0); });
            L.target = null; L.lock(them[1] || them[0]); __EL.cam.yaw = 0; L.hero.used = el; L.hero.will = 1; L.panel.great();
            if (on) L.moves.M.pool(5, -1, 3.2, { kind: on, secs: 30, apart: true });
        }, [el, on]);
        await c.ff(0.6); c.sign = await c.ev(() => { const r = document.querySelector('.tr-great').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await c.down(...c.sign); await c.ff(0.15);
    },
    async frame(c, t) {
        const [x0, y0] = c.sign;
        if (t < 5.3) { const a = Math.min(1, t / 0.8), x = x0 - 200 * a + Math.cos(t * 2.1 + 2.6) * 170 * a, y = y0 - 120 * a - Math.sin(t * 2.1 + 2.6) * 80 * a; await c.move(Math.max(40, Math.min(500, x)), Math.max(300, Math.min(900, y))); }
        else if (!c.let) { c.let = true; await c.up(); }
    },
    note: c => c.ev(() => { const G = __EL.lab.moves.great.of(__EL.lab.hero); return G ? { at: [+G.P.x.toFixed(1), +G.P.z.toFixed(1)], phase: G.phase, fed: G.F?.name, caught: G.caught?.length } : null; }),
};
