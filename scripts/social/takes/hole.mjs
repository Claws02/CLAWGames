// Little Big City, steered by the game's own bot.   hole:<seconds to pass first>
const CSS = '.hc-wrap{top:0!important}#scr-sologame .bar,.hc-pause,.toast{display:none!important}';
export default {
    url: '?play=hole', secs: 62, fps: 10,
    async setup(c) { await c.wait(() => document.querySelector('.hc-wrap .hc-go')); await c.css(CSS); await c.page.touchscreen.tap(270, 20); },
    async ready(c) { await c.ev(() => { window.__holeAutoplay = true; window.dispatchEvent(new Event('resize')); document.querySelector('.hc-wrap .hc-go').click(); }); await c.ff(0.4 + (+c.args[0] || 0)); },
    frame: async (c, t, n) => n % c.FPS === 0 && await c.ev(() => !window.__holePlay || __holePlay.over()) ? 'cut' : undefined,
    note: c => c.ev(() => { const p = window.__holePlay?.world?.players?.[0]; return p && { size: +(p.size ?? p.r ?? 0).toFixed(2), score: p.score }; }),
};
