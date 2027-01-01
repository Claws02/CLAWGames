const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:8140/index.html?net=local';
(async () => {
    const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
    const ctx = await b.newContext({ hasTouch: true });
    const open = async (w, h, url, n) => { const p = await ctx.newPage(); p.on('pageerror', e => console.log(n, 'ERR', e.message)); p.on('console', m => { if (m.text().startsWith('##')) console.log(n, m.text()); }); await p.setViewportSize({ width: w, height: h }); await p.goto(url); await p.waitForFunction(() => !!window.__claw); return p; };
    const tv = await open(1180, 820, BASE, 'tv'); await tv.click('[data-go="together"]'); await tv.click('#btn-net-tv');
    await tv.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent)); const code = await tv.textContent('#tv-code'), ph = [];
    for (const n of ['Ann', 'Bob', 'Cy']) { const p = await open(390, 844, BASE.replace('?net=local', `?join=${code}&net=local`), n); await p.fill('#net-name', n); await p.click('#btn-net-join'); ph.push(p); }
    await tv.evaluate(async () => {
        const R = await import('/src/net/Room.js'); R.on('pad', (...a) => console.log('## pad', JSON.stringify(a), window.__claw.state.mgActive));
        const d = e => e && `${e.tagName}#${e.id}.${String(e.className).slice(0, 30)}`;
        for (const t of ['pointerdown', 'pointerup']) document.addEventListener(t, e => console.log('##', t, e.pointerId, d(e.target), [...function* () { let x = e.target; while (x) { yield d(x); x = x.parentElement; } }()].slice(0, 5).join(' < ')), true);
        let m = 0; document.addEventListener('pointermove', e => { if (e.pointerId > 7000 && m++ < 6) console.log('## move', e.pointerId, d(e.target), e.clientX | 0, e.clientY | 0); }, true);
    });
    await ph[0].click('#room-games .card[data-type="tag"]'); await ph[1].waitForSelector('#btn-nc-ready'); await tv.waitForTimeout(1500);
    for (const p of ph) await p.evaluate(() => document.getElementById('btn-nc-ready').click());
    await ph[1].waitForSelector('.pad.ready');
    const thumb = (p, id, k, x, y) => p.evaluate(([id, k, x, y]) => { const el = document.querySelector('.pad'), r = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: id, clientX: r.left + r.width * x, clientY: r.top + r.height * y })); }, [id, k, x, y]);
    const st = t => tv.evaluate(async t => { const s = (await import('/src/claw-core/minigames/TagYoureIt.js'))._debugState(), L = document.getElementById('minigame-layer'); return `${t} phase ${s.phase} clock ${s.clock} ${JSON.stringify(s.figs.map(f => [f.x, f.z, f.frozen]))} layer: ${[...L.children].map(e => `${e.tagName}#${e.id}`).join(',')}`; }, t).then(console.log).catch(e => console.log(t, e.message.slice(0, 100)));
    await thumb(ph[1], 9, 'pointerdown', 0.5, 0.5); await thumb(ph[1], 9, 'pointermove', 0.5, 0.6);
    await tv.waitForFunction(() => window.__claw.state.mgActive); await tv.waitForTimeout(4000); await st('start');
    await thumb(ph[2], 11, 'pointerdown', 0.5, 0.5);
    for (let i = 0; i < 10; i++) { for (const [p, id] of [[ph[1], 9], [ph[2], 11]]) await thumb(p, id, 'pointermove', 0.5 + 0.3 * Math.cos(i / 3), 0.5 + 0.2 * Math.sin(i / 3)); await tv.waitForTimeout(400); if (i % 3 === 0) await st('t' + i); }
    await b.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
