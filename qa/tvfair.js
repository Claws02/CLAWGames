// ============================================================
// TVFAIR — fair timing and two thumbs on the TV (docs/TV_GAMES.md), over the
// loopback transport (?net=local).
//
// 1. Snap Strike (a who-tapped-first game): the TV times each phone (Room PING),
//    and with one phone made 120 ms "farther" (TvLive.fairness), two touches
//    made at the same moment reach the game ~120 ms apart the other way round:
//    the near phone's touch is held to the far phone's lag.
// 2. Tank Clash (two thumbs): one phone puts two fingers down, and the TV gets
//    two pointers for that seat, one in its stick half and one in its fire half.
//
// usage: node qa/tvfair.js        (static server on :8140)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';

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

    const room = async () => {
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
        }
        await tv.waitForFunction(() => document.querySelectorAll('#tv-seats .st-row').length === 2, null, { timeout: 15000 });
        await tv.waitForTimeout(400);
        return { ctx, tv, phones };
    };
    const start = async (r, game) => {
        await r.tv.evaluate(g => {
            window.__downs = [];
            document.addEventListener('pointerdown', e => {
                if (e.pointerId < 7100 || e.pointerId > 7140) return;
                window.__downs.push({ id: e.pointerId, t: performance.now(), x: e.clientX, y: e.clientY, inside: !!e.target.closest?.('#minigame-layer') });
            }, true);
            window.__liveDone = undefined;
            window.__claw.tvLive.play(g, res => { window.__liveDone = res || null; });
        }, game);
        await Promise.all(r.phones.map(p => p.waitForSelector('#pad-wrap .pad', { timeout: 10000 })));
        for (const p of r.phones) await p.evaluate(() => document.querySelector('#pad-wrap .pad-ready').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
        await r.tv.waitForFunction(() => !!window.__claw.state.mgActive, null, { timeout: 30000, polling: 200 });
    };
    // Finger down (and up 80 ms later) at pad point (x, y), pointer id `id`.
    const tap = (p, x, y, id = 21, keep = false) => p.evaluate(([x, y, id, keep]) => {
        const el = document.querySelector('#pad-wrap .pad'), r = el.getBoundingClientRect();
        const at = { bubbles: true, cancelable: true, pointerId: id, clientX: r.left + x * r.width, clientY: r.top + y * r.height };
        el.dispatchEvent(new PointerEvent('pointerdown', at));
        if (!keep) setTimeout(() => el.dispatchEvent(new PointerEvent('pointerup', at)), 80);
    }, [x, y, id, keep]);

    // 1. Fair timing.
    {
        const r = await room();
        await start(r, 'snapstrike');
        await r.tv.waitForTimeout(2500);
        const ow = await r.tv.evaluate(async () => { const R = await import('./src/net/Room.js'); return [R.oneWay(0), R.oneWay(1)]; });
        check(ow.every(v => v !== null && v >= 0 && v < 100), `the TV has timed both phones: one-way ${ow.map(v => v == null ? '?' : v.toFixed(1) + ' ms').join(', ')}`);
        const holds = await r.tv.evaluate(() => {
            const TV = window.__claw.tvLive;
            TV.fairness.oneWay = s => (s === 1 ? 120 : 0);   // Bob's phone is 120 ms farther
            return [TV.holdFor(0), TV.holdFor(1)];
        });
        check(Math.abs(holds[0] - 120) < 1 && holds[1] === 0, `Ann's touches wait 120 ms for Bob's lag, Bob's don't wait: ${holds.join(', ')}`);
        await r.tv.evaluate(() => { window.__downs = []; });
        await Promise.all([tap(r.phones[0], 0.5, 0.5, 31), tap(r.phones[1], 0.5, 0.5, 32)]);
        await r.tv.waitForTimeout(600);
        const d = await r.tv.evaluate(() => window.__downs.slice());
        const a = d.find(x => x.id === 7100), b = d.find(x => x.id === 7101);
        const gap = a && b ? a.t - b.t : NaN;
        check(gap > 90 && gap < 200, `touches made together reach the game ${Math.round(gap)} ms apart, Ann's after Bob's (want ~120)`);
        await r.ctx.close();
    }

    // 2. Two thumbs.
    {
        const r = await room();
        await start(r, 'tankclash');
        const hint = await r.phones[0].textContent('#pad-wrap .pad-hint');
        check(/left thumb.*right thumb/i.test(hint), `the phone says it takes two thumbs: "${hint}"`);
        await r.tv.evaluate(() => { window.__downs = []; });
        await tap(r.phones[0], 0.25, 0.6, 41, true);     // left thumb: the stick
        await tap(r.phones[0], 0.75, 0.6, 42, true);     // right thumb: fire
        await r.tv.waitForTimeout(500);
        const d = await r.tv.evaluate(() => window.__downs.slice());
        const one = d.find(x => x.id === 7100), two = d.find(x => x.id === 7120);
        check(!!one && !!two && one.inside && two.inside, `one phone's two fingers are two pointers on the TV for that seat (${d.map(x => x.id).join(', ')})`);
        check(!!one && !!two && two.x > one.x, 'the second finger lands to the right of the first, as on the phone');
        await r.ctx.close();
    }

    check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    if (fail.length) { console.log(`TVFAIR FAIL — ${fail.length} checks`); process.exit(1); }
    console.log('TVFAIR PASS');
})();
