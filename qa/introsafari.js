// The card before a round in WebKit, the engine Safari is built on, at iPad and iPhone size: does the film start by itself?
// (Playwright's WebKit, not Safari on a real iPad.)   usage: node qa/introsafari.js   (static server on :8140)
const fs = require('fs'), { webkit } = require('playwright');
const BASE = 'http://127.0.0.1:8140/index.html?net=local', OUT = process.env.QA_OUT || 'out/captain';
(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const b = await webkit.launch(), ctx = await b.newContext({ hasTouch: true, viewport: { width: 1180, height: 820 } }), errs = []; let bad = 0;
    const ok = (c, m) => { console.log(`${c ? 'OK  ' : 'FAIL'} ${m}`); if (!c) bad++; };
    const open = async (w, h, url) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.setViewportSize({ width: w, height: h }); await p.goto(url); await p.waitForFunction(() => !!window.__claw); return p; };
    const tv = await open(1180, 820, `${BASE}&sw`);
    // As on the real site: with the service worker between the page and the film.
    console.log(`     service worker: ${await tv.evaluate(() => Promise.race([navigator.serviceWorker?.ready.then(() => new Promise(r => { const t = setInterval(() => { if (navigator.serviceWorker.controller) { clearInterval(t); r('on'); } }, 50); })) ?? 'none here', new Promise(r => setTimeout(() => r('never took over'), 8000))]))}`);
    await tv.click('[data-go="together"]'); await tv.click('#btn-net-tv');
    await tv.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent)); const code = await tv.textContent('#tv-code'), ph = [];
    for (const n of ['Ann', 'Bob']) { const p = await open(390, 844, BASE.replace('?net=local', `?join=${code}&net=local`)); await p.fill('#net-name', n); await p.click('#btn-net-join'); ph.push(p); }
    await ph[0].waitForSelector('#room-games .card[data-type="tag"]'); await ph[0].screenshot({ path: `${OUT}/20-webkit-captain.jpg`, type: 'jpeg', quality: 72 });
    await ph[0].click('#room-games .card[data-type="tag"]'); await tv.waitForSelector('#scr-tvround:not([hidden])'); await tv.waitForTimeout(2500);
    const v = await tv.evaluate(() => { const v = document.querySelector('#tvr-intro video'); return { video: !!v, t: v?.currentTime || 0, paused: v?.paused, still: !!document.querySelector('#tvr-intro .in-still')?.naturalWidth }; });
    ok(v.still, 'the still is there from the start'); console.log(`     film: ${JSON.stringify(v)}`); if (v.video) ok(v.t > 0 && !v.paused, 'the film starts by itself');
    await tv.screenshot({ path: `${OUT}/20-webkit-ipad.jpg`, type: 'jpeg', quality: 72 }); ok(!errs.length, `no errors ${errs.slice(0, 3).join(' | ')}`);
    await b.close(); console.log(bad ? 'INTRO SAFARI FAIL' : 'INTRO SAFARI PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('INTRO SAFARI CRASH', e.message); process.exit(1); });
