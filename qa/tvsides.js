// ============================================================
// TVSIDES — side-on games at three and four on the TV: each phone's touches
// land in the strip of the screen its seat owns (docs/TV_GAMES.md), over the
// loopback transport (?net=local).
//
// A side-on game (Block Party, Sack Race, Balloon Pump…) hands a touch to the
// seat whose strip of the width it lands in, slot 0 on the right
// (StageKit.touch, split 'x'). The TV must put each phone's touches there, not
// in the corner zones a face-off game uses at four. For every side-on game the
// TV seats at three or more: four phones join, the game starts, and for each
// seat the middle and the corners of its pad must land in that seat's strip.
//
// usage: node qa/tvsides.js        (static server on :8140)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';
const NAMES = ['Ann', 'Bob', 'Cy', 'Dee'];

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
    for (const name of NAMES) {
        const p = await ctx.newPage(); watch(p, name);
        await p.setViewportSize({ width: 390, height: 844 });
        await p.goto(BASE.replace('?net=local', `?join=${code}&net=local`)); await p.waitForFunction(() => !!window.__claw);
        await p.fill('#net-name', name);
        await p.click('#btn-net-join');
        phones.push(p);
        await tv.waitForFunction(n => document.querySelectorAll('#tv-seats .st-row').length === n, phones.length, { timeout: 15000 });
    }
    await tv.waitForTimeout(400);

    const games = await tv.evaluate(async () => {
        const L = window.__claw.tvLive, R = await import('./src/claw-core/config/MinigameRegistry.js');
        L.runs('sumospheres');   // fills the roster
        return L.GAMES.filter(t => R.orientationOf(t) === 'sideon' && L.TV_SEATS[t] >= 3);
    });
    check(games.length > 0, `side-on games the TV seats at three or more: ${games.join(', ')}`);
    const aspect = await phones[0].evaluate(() => innerWidth / (innerHeight * 0.8));

    for (const type of games) {
        const n = Math.min(4, await tv.evaluate(t => window.__claw.tvLive.TV_SEATS[t], type));
        await tv.evaluate(t => { window.__liveDone = undefined; window.__claw.tvLive.play(t, r => { window.__liveDone = r || null; }, { force: true }); }, type);
        await Promise.all(phones.slice(0, n).map(p => p.waitForSelector('#pad-wrap .pad', { timeout: 10000 }).catch(() => {})));
        // The game's layer is laid out once the rules card is up (before that it has no size).
        await tv.waitForFunction(() => document.getElementById('minigame-layer').getBoundingClientRect().width > 100, null, { timeout: 15000 }).catch(() => {});
        await tv.waitForTimeout(600);
        // Each seat's pad, middle and corners, against StageKit's strip for that point.
        const r = await tv.evaluate(([n, a]) => {
            const L = document.getElementById('minigame-layer').getBoundingClientRect();
            const strip = p => n - 1 - Math.floor((p.x - L.left) / (L.width / n));
            const bad = [];
            for (let s = 0; s < n; s++) for (const [x, y] of [[0.5, 0.5], [0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98]]) {
                const p = window.__claw.tvLive.map(s, x, y, a);
                if (strip(p) !== s || p.y < L.top || p.y > L.bottom) bad.push(`seat ${s} pad (${x},${y}) → strip ${strip(p)}`);
            }
            return bad;
        }, [n, aspect]);
        check(!r.length, `${type} at ${n}: every seat's pad lands in its own strip of the TV${r.length ? ': ' + r.slice(0, 3).join('; ') : ''}`);
        // Done with it: take it down and close the round, so the next one can start.
        await tv.evaluate(async () => { window.__claw.tvLive.abort(); (await import('./src/net/Room.js')).endLive(-1); });
        await Promise.all(phones.map(p => p.waitForFunction(() => !document.getElementById('pad-wrap'), null, { timeout: 10000 }).catch(() => {})));
        await tv.waitForTimeout(500);
    }

    check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    if (fail.length) { console.log(`TVSIDES FAIL — ${fail.length} checks`); process.exit(1); }
    console.log('TVSIDES PASS');
})();
