// ============================================================
// TVRELAY — Sparkwright Sprint on the TV (docs/TV_GAMES.md, PR 6), over the
// loopback transport (?net=local).
// ARCHIVED Dec 31 2026 with the game: needs it back in the arcade's lists to pass
// (src/arcade/archive/README.md).
//
// A TV hosts; Ann and Bob join. The run is on the TV, one player at a time,
// and whoever is up drives it with their phone as a controller (Room KEY).
// Checked:
//   - the TV's wheel offers Sparkwright Sprint on the TV
//   - each phone shows a controller and is told whose shift it is
//   - a key held on the phone of whoever is up is pressed on the TV, and let go
//   - a key from the other phone is not pressed on the TV
//   - Bob's phone is told it's his shift when his turn comes
//   - the relay ends (the runs replay the solver's route: window.__swrAutoplay),
//     the result reaches the phones, the pads come down; no page errors
//
// usage: node qa/archive/tvrelay.js        (static server on :8140)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';
const CAP_S = +(process.env.QA_CAP || 240);

(async () => {
    const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => fs.existsSync(p));
    const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}),
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
    const errs = [], fail = [];
    const check = (ok, msg) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`); if (!ok) fail.push(msg); };
    const watch = (p, who) => {
        p.on('pageerror', e => errs.push(`${who} PAGEERROR ${e.message}`));
        p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(`${who} CONSOLE ${m.text()}`); });
    };
    const ctx = await browser.newContext({ hasTouch: true });
    const tv = await ctx.newPage(); watch(tv, 'TV');
    await tv.setViewportSize({ width: 1280, height: 720 });
    await tv.goto(BASE); await tv.waitForFunction(() => !!window.__claw);
    await tv.click('[data-go="together"]');
    await tv.click('#btn-net-tv');
    await tv.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent), null, { timeout: 15000 });
    const code = await tv.textContent('#tv-code');
    const phones = [];
    for (const name of ['Ann', 'Bob']) {
        const p = await ctx.newPage(); watch(p, name);
        await p.setViewportSize({ width: 390, height: 844 });
        await p.goto(BASE.replace('?net=local', `?join=${code}&net=local`)); await p.waitForFunction(() => !!window.__claw);
        await p.fill('#net-name', name);
        await p.click('#btn-net-join');
        phones.push(p);
        await tv.waitForFunction(n => document.querySelectorAll('#tv-seats .st-row').length === n, phones.length, { timeout: 15000 });
    }
    await tv.waitForTimeout(400);

    const pool = await tv.evaluate(async () => (await import('./src/arcade/TvHost.js')).pool());
    check(pool.includes('sparksprint'), 'the TV\'s wheel offers Sparkwright Sprint on the TV');
    await tv.evaluate(async () => {
        window.__turn = await import('./src/games/board/Turn.js');
        window.__keys = [];
        addEventListener('keydown', e => window.__keys.push('+' + e.code));
        addEventListener('keyup', e => window.__keys.push('-' + e.code));
        window.__swrAutoplay = true;   // both runs replay the solver's route, so the relay ends
        window.__liveDone = undefined;
        window.__claw.tvLive.play('sparksprint', r => { window.__liveDone = r || null; });
    });
    await Promise.all(phones.map(p => p.waitForSelector('#pad-wrap .pad', { timeout: 10000 })));
    for (const p of phones) await p.evaluate(() => document.querySelector('#pad-wrap .pad-ready').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await tv.waitForFunction(() => window.__turn.seat() === 0, null, { timeout: 30000 }).catch(() => {});
    await tv.waitForTimeout(1200);
    const ctl = await Promise.all(phones.map(p => p.evaluate(() => ({ btns: document.querySelectorAll('#pad-wrap .pad-ctl-btn').length,
        title: document.querySelector('#pad-wrap .pad-priv-title')?.textContent || '' }))));
    check(ctl.every(c => c.btns >= 10), `each phone shows a controller (${ctl.map(c => c.btns).join(', ')} buttons)`);
    check(/YOUR SHIFT/.test(ctl[0].title) && /ANN IS RUNNING/.test(ctl[1].title), `the phones are told whose shift it is ("${ctl[0].title}" / "${ctl[1].title}")`);

    const hold = (p, k, ms) => p.evaluate(([k, ms]) => new Promise(done => {
        const b = document.querySelector(`#pad-wrap .pad-ctl-btn[data-k="${k}"]`);
        const at = { bubbles: true, cancelable: true, pointerId: 31 };
        b.dispatchEvent(new PointerEvent('pointerdown', at));
        setTimeout(() => { b.dispatchEvent(new PointerEvent('pointerup', at)); done(); }, ms);
    }), [k, ms]);
    await tv.evaluate(() => { window.__keys = []; });
    await hold(phones[1], 'ArrowLeft', 300);
    await tv.waitForTimeout(400);
    const other = await tv.evaluate(() => window.__keys.slice());
    check(!other.length, `Bob's key does nothing on Ann's shift (${other.join(' ') || 'none'})`);
    await hold(phones[0], 'ArrowRight', 500);
    await tv.waitForTimeout(400);
    const mine = await tv.evaluate(() => window.__keys.slice());
    check(mine.join(' ') === '+ArrowRight -ArrowRight', `Ann's ▶ is pressed on the TV and let go (${mine.join(' ')})`);

    const t0 = Date.now();
    let bobTold = false;
    while (Date.now() - t0 < CAP_S * 1000) {
        if (await tv.evaluate(() => window.__liveDone !== undefined)) break;
        if (!bobTold) bobTold = await phones[1].evaluate(() => /YOUR SHIFT/.test(document.querySelector('#pad-wrap .pad-priv-title')?.textContent || ''));
        await tv.waitForTimeout(500);
    }
    check(bobTold, 'Bob\'s phone is told when it\'s his shift');
    const res = await tv.evaluate(() => window.__liveDone);
    check(!!res, `the relay plays to its end in ${Math.round((Date.now() - t0) / 1000)}s (winner seat ${res?.winner}, pay ${res?.pay})`);
    if (res) {
        await Promise.all(phones.map(p => p.waitForFunction(() => !document.getElementById('scr-netresult').hidden, null, { timeout: 10000 }).catch(() => {})));
        check((await Promise.all(phones.map(p => p.$('#pad-wrap')))).every(x => !x), 'the pads come down');
        check(await tv.evaluate(() => window.__turn.seat() < 0), 'whose go it is is forgotten');
    }
    check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    if (fail.length) { console.log(`TVRELAY FAIL — ${fail.length} checks`); process.exit(1); }
    console.log('TVRELAY PASS');
})();
