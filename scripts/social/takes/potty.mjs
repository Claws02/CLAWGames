// Porta Potty Racer, driven by the game's own pilot.   potty:<stage 0..8>:<vehicle>:<upgrades 0..7>:<seconds to pass first>
const CSS = '.pr-wrap{top:0!important;left:-70px!important;right:-240px!important}.pr-hud,.pr-dist,.pr-banner{display:none!important}.pr-fly{left:310px!important;right:auto!important;transform:translateX(-50%);top:330px!important}#scr-sologame .bar,.pr-zone,.pr-pause,.pr-rkt,.toast{display:none!important}';
export default {
    url: '?play=potty', secs: 30,
    async setup(c) { await c.wait(() => window.__potty && document.querySelector('.pr-wrap')); await c.css(CSS); await c.page.touchscreen.tap(270, 20); },
    async ready(c) {
        const [si = '8', veh = 'glider', lv = '5'] = c.args;
        await c.ev(([si, veh, lv]) => { const s = __potty.save(); for (const k of Object.keys(s.lv)) s.lv[k] = +lv; s.open = 9; s.own = ['classic', 'turbo', 'monster', 'glider']; s.veh = veh; s.tut = true; window.__pottyAutoplay = true; __potty.start(+si); window.dispatchEvent(new Event('resize')); }, [si, veh, lv]);
        await c.ff(+c.args[3] || 0.2);
    },
    frame: async (c, t, n) => n % c.FPS === 0 && t > 3 && await c.ev(() => !__potty.run() || __potty.run().over) ? 'cut' : undefined,
    note: c => c.ev(() => { const r = __potty.run(); return r && { m: Math.round(r.dist), y: Math.round(r.body.y), flips: r.flips, coins: r.coins }; }),
};
