// Playroom Parkour: a course on its proven three-star route.   parkour:b10
export default {
    url: '?play=parkour', secs: 25,
    async setup(c) { await c.wait(() => window.__ppkCampaign); await c.css('.toast{display:none!important}'); await c.page.touchscreen.tap(270, 20); },
    async ready(c) { await c.ev(id => { window.__ppkAutoplay = true; __ppkCampaign.play(id); }, c.args[0] || 'b10'); await c.ff(1.5); },
};
