// ============================================================
// TVTURNS — a room bigger than the game seats takes turns on the TV
// (docs/TV_GAMES.md, big rooms), over the loopback transport (?net=local).
//
// A TV hosts; Ann, Bob and Cat join. Code Breaker seats two, so two play and
// one watches; then the next game seats whoever watched. Checked:
//   - which games a room of 3 and of 5 gets (TvLive.seatsFor)
//   - the two players' phones become pads, each with its own secret code
//     (game player i is room seat sat[i]); the third phone says it's watching
//   - the game plays to its end through the players' pads
//   - the result: the watcher scores nothing and is marked 👀 on the phones
//   - the next game seats the one who watched
//
// usage: node qa/tvturns.js        (static server on :8140)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';
const GAME = 'codebreaker';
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
    const NAMES = ['Ann', 'Bob', 'Cat'];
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

    // Which games a room gets: everyone, a turn, or (a long wait) not at all.
    const fit = await tv.evaluate(async () => {
        const L = window.__claw.tvLive, R = await import('./src/claw-core/config/MinigameRegistry.js');
        L.runs('sumospheres');   // fills the roster
        const four = L.GAMES.find(t => L.TV_SEATS[t] === 4 && !R.MG_PARALLEL.includes(t));
        const par = L.GAMES.find(t => L.TV_SEATS[t] === 4 && R.MG_PARALLEL.includes(t));
        return { four, par, cb3: L.seatsFor('codebreaker', 3), cb5: L.seatsFor('codebreaker', 5), four5: L.seatsFor(four, 5),
            four3: L.seatsFor(four, 3), par5: par ? L.seatsFor(par, 5) : 0, sumo5: L.seatsFor('sumospheres', 5) };
    });
    check(fit.cb3 === 2 && fit.cb5 === 0 && fit.four5 === 4 && fit.four3 === 3 && fit.par5 === 0 && fit.sumo5 === 5,
        `turns: a 2-seat game for 3 seats 2 (${fit.cb3}), not for 5 (${fit.cb5}); ${fit.four} for 5 seats 4 (${fit.four5}), for 3 all 3 (${fit.four3}); ` +
        `${fit.par || 'no phone-parallel game'} goes to the phones for 5 (${fit.par5}); Sumo seats 5 (${fit.sumo5})`);
    const pool = await tv.evaluate(async () => (await import('./src/arcade/TvHost.js')).pool());
    check(pool.includes(GAME), `the TV's wheel offers ${GAME} to a room of 3`);

    // A tap on a phone's pad at the pad point that lands on TV point (px, py) for game player g.
    const padTap = async (phone, g, px, py) => {
        const a = await phone.evaluate(() => { const r = document.querySelector('#pad-wrap .pad').getBoundingClientRect(); return r.width / r.height; });
        const q = await tv.evaluate(([s, x, y, a]) => window.__claw.tvLive.unmap(s, x, y, a), [g, px, py, a]);
        await phone.evaluate(q => {
            const el = document.querySelector('#pad-wrap .pad'), r = el.getBoundingClientRect();
            const at = { bubbles: true, cancelable: true, pointerId: 9, clientX: r.left + q.x * r.width, clientY: r.top + q.y * r.height };
            el.dispatchEvent(new PointerEvent('pointerdown', at));
            el.dispatchEvent(new PointerEvent('pointermove', at));
            el.dispatchEvent(new PointerEvent('pointerup', at));
        }, q);
    };
    const look = () => tv.evaluate(() => {
        const sel = window.__clawProbe && window.__clawProbe();
        const el = sel && document.querySelector(sel), r = el && el.getBoundingClientRect();
        return { up: window.__turn.seat(), sel, active: !!window.__claw.state.mgActive, at: r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }, done: window.__liveDone !== undefined };
    });

    // One game, played to its end by the seated phones. Returns the room seats that played.
    async function game(round) {
        await tv.evaluate(async g => {
            window.__turn = await import('./src/games/board/Turn.js');
            window.__liveDone = undefined;
            window.__claw.tvLive.play(g, r => { window.__liveDone = r || null; });
        }, GAME);
        const sat = await tv.evaluate(() => window.__claw.tvLive.seated());
        check(sat.length === 2, `round ${round}: two of the three play (${sat.map(i => NAMES[i]).join(', ')})`);
        const watcher = [0, 1, 2].find(i => !sat.includes(i));
        await Promise.all(phones.map(p => p.waitForSelector('#pad-wrap', { timeout: 10000 })));
        await phones[watcher].waitForSelector('#pad-wrap .pad-watch', { timeout: 5000 }).catch(() => {});
        const w = await phones[watcher].evaluate(() => ({ watch: !!document.querySelector('#pad-wrap .pad-watch'), pads: document.querySelectorAll('#pad-wrap .pad').length,
            text: document.querySelector('#pad-wrap .pad-watch p')?.textContent || '' }));
        check(w.watch && !w.pads && sat.every(i => w.text.includes(NAMES[i])), `round ${round}: ${NAMES[watcher]}'s phone says they're watching, and who plays ("${w.text}")`);
        for (const i of sat) await phones[i].evaluate(() => document.querySelector('#pad-wrap .pad-ready').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));

        const t0 = Date.now();
        let taps = 0, secretDone = false;
        while (Date.now() - t0 < CAP_S * 1000) {
            const s = await look();
            if (s.done) break;
            if (!s.active || !s.sel || s.up < 0) { await tv.waitForTimeout(250); continue; }
            if (!secretDone) {
                secretDone = true;
                await tv.waitForTimeout(1200);
                const want = await tv.evaluate(async () => { const g = await import('./src/games/CodeBreaker.js'); return g._debugState().codes.map(c => c.map(k => g.PALETTE[k].sym).join('')); });
                const got = await Promise.all(sat.map(i => phones[i].evaluate(() => [...document.querySelectorAll('#pad-wrap .pad-priv-item')].map(e => e.textContent).join(''))));
                check(got.every((g, k) => g === want[k]), `round ${round}: each player's phone shows their own code (${got.join(' / ')} vs ${want.join(' / ')})`);
                const wsec = await phones[watcher].evaluate(() => document.querySelectorAll('.pad-priv-item').length);
                check(wsec === 0, `round ${round}: the watcher's phone shows no code`);
            }
            await padTap(phones[sat[s.up]], s.up, s.at.x, s.at.y);
            taps++;
            await tv.waitForTimeout(400);
        }
        const res = await tv.evaluate(() => window.__liveDone);
        check(!!res, `round ${round}: ${GAME} plays to its end in ${Math.round((Date.now() - t0) / 1000)}s, ${taps} taps`);
        if (res) {
            check(Array.isArray(res.sat) && res.sat.join() === sat.join() && res.scores[watcher] === -1 && res.pay[watcher] === 0 && res.pay.length === 3,
                `round ${round}: the result says who played; the watcher scores nothing (scores ${res.scores.join(',')}, pay ${res.pay.join(',')})`);
            await phones[watcher].waitForFunction(() => !document.getElementById('scr-netresult').hidden, null, { timeout: 10000 }).catch(() => {});
            const eyes = await phones[watcher].evaluate(() => document.getElementById('nr-rows').textContent.includes('👀'));
            check(eyes, `round ${round}: the result marks the watcher 👀`);
            check((await Promise.all(phones.map(p => p.$('#pad-wrap')))).every(x => !x), `round ${round}: every pad and watch screen comes down`);
        }
        await tv.waitForTimeout(800);
        return { sat, watcher };
    }

    const one = await game(1);
    const two = await game(2);
    check(two.sat.includes(one.watcher), `the next game seats whoever watched (${NAMES[one.watcher]})`);

    check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    if (fail.length) { console.log(`TVTURNS FAIL — ${fail.length} checks`); process.exit(1); }
    console.log('TVTURNS PASS');
})();
