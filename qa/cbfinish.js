// ============================================================
// CBFINISH — Code Breaker after a win, in a real browser: the other player can
// finish cracking the code or forfeit (Caleb, Dec 27). The rules themselves are
// proved in qa/codebreaker-finish.mjs; this looks at the screens.
//
//   1. One phone, three sizes: after a win the board turns to the player who's
//      still going, and FORFEIT, undo, GUESS and all six colours fit on the
//      screen, big enough to tap, none on top of another, also with ten rows.
//   2. The TV with two phones: the winner's tap changes nothing, the other plays
//      on, FORFEIT works from their phone, the result reaches both, and neither
//      code is on the TV until the end card.
//   3. The TV again: the one still going leaves the room; the win is called.
//
// usage: node qa/cbfinish.js        (static server on :8140)
//        QA_SHOTS=dir keeps pictures (QA_LOG_PICS=1 also prints them, base64)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const URL0 = process.env.QA_BASE || 'http://127.0.0.1:8140/index.html', NET = URL0 + '?net=local';
const SHOTS = process.env.QA_SHOTS || '';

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
    const shot = async (p, name) => {
        if (!SHOTS) return;
        fs.mkdirSync(SHOTS, { recursive: true });
        const jpg = await p.screenshot({ path: `${SHOTS}/${name}.jpg`, type: 'jpeg', quality: 55 });
        if (process.env.QA_LOG_PICS) console.log(`PIC ${name} ${jpg.toString('base64')}`);   // readable from the job log
    };
    // The game's state, and the button for the next tap of a chosen guess ('crack' or 'miss') for whoever is up.
    const state = p => p.evaluate(async () => { const G = await import('./src/games/CodeBreaker.js'); return { ...G._debugState(), free: !!G._probeTap(), end: document.querySelector('.bt-endbox')?.innerText || '' }; });
    const nextTap = (p, how) => p.evaluate(async how => {
        const G = await import('./src/games/CodeBreaker.js');
        if (!G._probeTap()) return null;
        const s = G._debugState(), code = s.phase === 'set' ? [0, 1, 2, 3] : s.codes[1 - s.turn].map(k => (how === 'crack' ? k : (k + 1) % 6));
        const n = document.querySelectorAll('.cb-row.cur .cb-peg:not(.hole)').length;
        return n < 4 ? `.cb-palette .cb-peg[data-k="${code[n]}"]` : '.bt-btn[data-act="ok"]';
    }, how);

    // ── 1. One phone ────────────────────────────────────────────────────────
    // The three sizes side by side (each its own context), and the TV after them.
    await Promise.all([[393, 852], [375, 667], [320, 568]].map(async ([w, h]) => {
        const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true }); watch(page, `${w}x${h}`);
        await page.goto(URL0, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => !!window.__claw, null, { timeout: 20000 });
        await page.evaluate(() => { const c = window.__claw; c.seats.count = 2; c.seats.bots = [false, false, false, false]; c.show('grid'); c.play('codebreaker'); });
        const intro = () => page.evaluate(() => { for (const id of ['btn-mg-intro-next', 'btn-mg-launch', 'mg-ready-1', 'mg-ready-2']) { const b = document.getElementById(id); if (b && b.offsetParent) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); } return !!document.querySelector('.bt'); });
        for (let i = 0; i < 120 && !await intro(); i++) await page.waitForTimeout(150);
        await page.evaluate(() => { window.__claw.state.players[0].name = 'Bartholomew'; window.__claw.state.players[1].name = 'Alexandrina'; });
        const tap = sel => page.evaluate(sel => document.querySelector(sel).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })), sel);
        const until = async (f, ms = 15000) => { const t = Date.now(); let s; while (Date.now() - t < ms) { s = await state(page); if (f(s)) return s; await page.waitForTimeout(80); } return s; };
        const guess = async how => { for (let i = 0; i < 5; i++) { let sel; const t = Date.now(); while (!(sel = await nextTap(page, how)) && Date.now() - t < 8000) await page.waitForTimeout(60); if (sel) await tap(sel); } };
        // Both set a code; five misses each; then whoever's up cracks it and the other misses the tie.
        await guess('miss'); await until(s => s.free); await guess('miss'); await until(s => s.phase === 'guess' && s.free);
        for (let i = 0; i < 10; i++) { const s = await until(s => s.free); await guess('miss'); await until(t => t.turn !== s.turn && t.free); }
        const first = (await until(s => s.free)).turn;
        await guess('crack'); await until(s => s.turn !== first && s.free);
        await guess('miss');
        const s = await until(s => s.won >= 0 && s.free);
        check(s.won === first && s.turn === 1 - first, `${w}x${h}: ${first ? 'P2' : 'P1'} won and the other is still going (rows ${s.rows})`);
        // The layout, now and with every row full.
        const look = () => page.evaluate(() => {
            const box = el => { const r = el.getBoundingClientRect(); return { n: el.textContent.trim().slice(0, 10), l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
            const all = [...document.querySelectorAll('.bt-row .bt-btn, .cb-palette .cb-peg, .cb-board, .bt-turn, .bt-hint, .cb-vault, .cb-key')].filter(e => e.offsetParent);
            const b = all.map(box), bad = [];
            for (const x of b) if (x.l < -0.5 || x.t < -0.5 || x.r > innerWidth + 0.5 || x.b > innerHeight + 0.5) bad.push(`${x.n} is off the screen (${[x.l, x.t, x.r, x.b].map(Math.round)})`);
            for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (Math.min(b[i].r, b[j].r) - Math.max(b[i].l, b[j].l) > 1 && Math.min(b[i].b, b[j].b) - Math.max(b[i].t, b[j].t) > 1) bad.push(`${b[i].n} overlaps ${b[j].n}`);
            const btn = [...document.querySelectorAll('.bt-row .bt-btn')].filter(e => e.offsetParent).map(box);
            return { bad, btn: btn.map(x => `${x.n} ${Math.round(x.w)}x${Math.round(x.h)}`), min: Math.min(...btn.flatMap(x => [x.w, x.h])), flip: document.querySelector('.bt-frame').classList.contains('flip') };
        });
        await page.waitForTimeout(2800);                        // the big word fades
        let L = await look();
        await shot(page, `phone-${w}x${h}-finish`);
        check(L.btn.length === 3, `${w}x${h}: FORFEIT, undo and GUESS (${L.btn.join(', ')})`);
        check(L.flip === (s.turn === 1), `${w}x${h}: the board faces the player still going`);
        while ((await state(page)).rows[s.turn] < 9) { const n = (await state(page)).rows[s.turn]; await guess('miss'); await until(t => t.rows[s.turn] > n && t.free); }
        await page.waitForTimeout(1600);
        const L9 = await look();
        await shot(page, `phone-${w}x${h}-row10`);
        for (const [what, x] of [['after the win', L], ['on the tenth row', L9]]) check(!x.bad.length && x.min >= 36, `${w}x${h} ${what}: everything fits, smallest button side ${Math.round(x.min)}px${x.bad.length ? ': ' + x.bad.slice(0, 4).join('; ') : ''}`);
        await tap('.cb-quit'); await page.waitForTimeout(450);
        await shot(page, `phone-${w}x${h}-sure`);
        await tap('.cb-quit');
        const e = await until(s => s.end);
        await shot(page, `phone-${w}x${h}-end`);
        check(/WINS!/.test(e.end) && /forfeited/.test(e.end), `${w}x${h}: forfeited, and the end card says so ("${e.end.replace(/\s+/g, ' ').slice(0, 90)}")`);
        await page.close();
    }));

    // ── 2 and 3. The TV ─────────────────────────────────────────────────────
    const ctx = await browser.newContext({ hasTouch: true });
    const tv = await ctx.newPage(); watch(tv, 'TV');
    await tv.setViewportSize({ width: 1280, height: 720 });
    await tv.goto(NET); await tv.waitForFunction(() => !!window.__claw);
    await tv.click('[data-go="together"]'); await tv.click('#btn-net-tv');
    await tv.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent), null, { timeout: 15000 });
    const code = await tv.textContent('#tv-code'), phones = [];
    for (const name of ['Ann', 'Bob']) {
        const p = await ctx.newPage(); watch(p, name);
        await p.setViewportSize({ width: 390, height: 844 });
        await p.goto(NET.replace('?net=local', `?join=${code}&net=local`)); await p.waitForFunction(() => !!window.__claw);
        await p.fill('#net-name', name); await p.click('#btn-net-join');
        phones.push(p);
    }
    await tv.waitForFunction(() => document.querySelectorAll('#tv-seats .st-row').length === 2, null, { timeout: 15000 });
    await tv.waitForTimeout(400);
    // A tap from seat's phone that lands on the TV's `sel`.
    const padTap = async (seat, sel) => {
        const at = await tv.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
        const a = await phones[seat].evaluate(() => { const r = document.querySelector('#pad-wrap .pad').getBoundingClientRect(); return r.width / r.height; });
        const q = await tv.evaluate(([s, x, y, a]) => window.__claw.tvLive.unmap(s, x, y, a), [seat, at.x, at.y, a]);
        await phones[seat].evaluate(q => {
            const el = document.querySelector('#pad-wrap .pad'), r = el.getBoundingClientRect();
            const e = { bubbles: true, cancelable: true, pointerId: 9, clientX: r.left + q.x * r.width, clientY: r.top + q.y * r.height };
            for (const t of ['pointerdown', 'pointermove', 'pointerup']) el.dispatchEvent(new PointerEvent(t, e));
        }, q);
    };
    const until = async (f, ms = 20000) => { const t = Date.now(); let s; while (Date.now() - t < ms) { s = await state(tv); if (f(s)) return s; await tv.waitForTimeout(80); } return s; };
    const guess = async how => {
        for (let i = 0; i < 5; i++) {
            let sel; const t = Date.now();
            while (!(sel = await nextTap(tv, how)) && Date.now() - t < 8000) await tv.waitForTimeout(60);
            const s = await state(tv), key = () => tv.evaluate(() => document.querySelectorAll('.cb-row.cur .cb-peg:not(.hole)').length + 10 * document.querySelectorAll('.cb-row:not(.cur):not(.empty)').length), was = await key();
            await padTap(s.turn, sel);
            for (let k = 0; k < 30 && await key() === was; k++) await tv.waitForTimeout(50);
        }
    };
    /** A game on the TV up to the win: whoever starts wins on their first go. */
    const toWin = async () => {
        await tv.evaluate(() => { window.__liveDone = undefined; window.__claw.tvLive.play('codebreaker', r => { window.__liveDone = r || null; }); });
        await Promise.all(phones.map(p => p.waitForSelector('#pad-wrap .pad', { timeout: 10000 })));
        for (const p of phones) await p.evaluate(() => document.querySelector('#pad-wrap .pad-ready').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
        await tv.waitForFunction(() => !!document.querySelector('.cb') && window.__claw.state.mgActive, null, { timeout: 40000 });
        const s = await until(s => s.free);
        await guess('crack'); await until(t => t.turn !== s.turn && t.free);
        await guess('miss');
        return until(t => t.won >= 0 && t.free);
    };
    const note = i => phones[i].evaluate(() => document.querySelector('#pad-wrap .pad-priv')?.innerText.replace(/\s+/g, ' ') || '');

    let s = await toWin();
    const win = s.won, los = 1 - win;
    check(win >= 0 && s.turn === los, `TV: ${win ? 'Bob' : 'Ann'} won, the other is still going`);
    await tv.waitForTimeout(2800);
    await shot(tv, 'tv-finish'); await shot(phones[win], 'tv-winner-phone'); await shot(phones[los], 'tv-other-phone');
    const n0 = await note(win), n1 = await note(los);
    check(/still cracking/i.test(n0) && /forfeit/i.test(n1), `TV: each phone says what's going on ("${n0}" / "${n1}")`);
    check(await tv.evaluate(() => getComputedStyle(document.querySelector('.cb-vault')).display === 'none' && !document.querySelector('.bt-end')), 'TV: neither code is on the screen');
    await padTap(win, '.cb-quit'); await tv.waitForTimeout(600); await padTap(win, '.cb-quit'); await tv.waitForTimeout(600);
    s = await state(tv);
    check(!s.end && s.out.join('') === '', "TV: the winner's phone can't forfeit for the other");
    await guess('miss'); s = await until(t => t.rows[los] === 2);
    check(s.rows[los] === 2 && s.turn === los, `TV: the other guesses again from their phone (rows ${s.rows})`);
    await padTap(los, '.cb-quit'); await tv.waitForTimeout(600); await padTap(los, '.cb-quit');
    s = await until(t => t.end);
    check(/forfeited/.test(s.end), 'TV: they forfeit from their phone');
    await tv.evaluate(() => document.querySelector('.bt-end').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
    await tv.waitForFunction(() => window.__liveDone !== undefined, null, { timeout: 15000 }).catch(() => {});
    let res = await tv.evaluate(() => window.__liveDone);
    check(res && res.winner === win && res.scores[win] > res.scores[los], `TV: the result keeps the winner (winner ${res?.winner}, scores ${res?.scores})`);
    check((await Promise.all(phones.map(p => p.waitForFunction(() => !document.getElementById('scr-netresult').hidden, null, { timeout: 10000 }).then(() => true, () => false)))).every(Boolean), 'TV: the result reaches both phones');

    await tv.waitForTimeout(1500);
    s = await toWin();
    const win2 = s.won, los2 = 1 - win2, t0 = Date.now();
    await phones[los2].goto('about:blank');                 // leaves the page: the room hears the phone go, as it does over WebRTC
    s = await until(t => t.end, 100000);
    check(/did not finish/.test(s.end), `TV: the one still going leaves the room; the win is called after ${Math.round((Date.now() - t0) / 1000)} s`);
    await tv.evaluate(() => document.querySelector('.bt-end')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
    await tv.waitForFunction(() => window.__liveDone !== undefined, null, { timeout: 15000 }).catch(() => {});
    res = await tv.evaluate(() => window.__liveDone);
    check(res && res.winner === win2, `TV: and the winner is kept (winner ${res?.winner})`);

    check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    if (fail.length) { console.log(`CBFINISH FAIL — ${fail.length} checks`); process.exit(1); }
    console.log('CBFINISH PASS');
})().catch(e => { console.error(e); process.exit(1); });
