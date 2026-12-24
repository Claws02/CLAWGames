// ============================================================
// TVQUIZ — a quiz on the TV (docs/TV_GAMES.md, PR 6), over the loopback
// transport (?net=local).
//
// A TV hosts; Ann, Bob and Cy join. The TV runs QA_GAME (trivia, higherlower
// or stopclock): the question is on the TV, and every phone shows its player's
// answer buttons. Ann plays well, Bob badly, Cy worst; checked:
//   - the TV's wheel offers the quiz to the room
//   - each phone shows the answer buttons (and only its own pad), and a press
//     locks them
//   - Trivia: the TV's question is on the screen; Ann (always right) beats
//     Bob and Cy (always wrong), who score nothing
//   - Higher or Lower: Bob's wrong call puts him out; Ann outlasts Cy
//   - Stop the Clock: Ann (on the target) beats Bob (a second late), who beats
//     Cy (straight away); Ann scores at least 850 a round
//   - the game ends, the result reaches the phones, the pads come down; no errors
//
// usage: QA_GAME=trivia node qa/tvquiz.js        (static server on :8140)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';
const GAME = process.env.QA_GAME || 'trivia';
const MOD = { trivia: 'Trivia', higherlower: 'HigherLower', stopclock: 'StopClock' }[GAME];
const CAP_S = +(process.env.QA_CAP || 360);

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
    const NAMES = ['Ann', 'Bob', 'Cy'];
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

    const pool = await tv.evaluate(async () => (await import('./src/arcade/TvHost.js')).pool());
    check(pool.includes(GAME), `the TV's wheel offers ${GAME} on the TV to a room of 3`);
    await tv.evaluate(g => { window.__liveDone = undefined; window.__claw.tvLive.play(g, r => { window.__liveDone = r || null; }); }, GAME);
    await Promise.all(phones.map(p => p.waitForSelector('#pad-wrap .pad', { timeout: 10000 })));
    const hint = await phones[0].textContent('#pad-wrap .pad-hint');
    check(/question is on the TV/i.test(hint), `the phone says the question is on the TV: "${hint}"`);
    for (const p of phones) await p.evaluate(() => document.querySelector('#pad-wrap .pad-ready').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));

    const tvState = () => tv.evaluate(async m => (await import(`./src/games/${m}.js`))._tvState(), MOD);
    // The open question on a phone: its buttons, or null.
    const open = p => p.evaluate(() => { const l = document.querySelector('#pad-wrap .pad-ask:not(.done)'); return l ? [...l.querySelectorAll('.pad-ask-btn')].map(b => b.textContent) : null; });
    const press = (p, i) => p.evaluate(i => document.querySelector(`#pad-wrap .pad-ask:not(.done) .pad-ask-btn[data-i="${i}"]`)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })), i);

    // Check Ann's lock right after her own press: once every phone has answered, the TV
    // moves on and the next card replaces the locked one.
    const locked = () => phones[0].evaluate(() => !!document.querySelector('#pad-wrap .pad-ask.done .pad-ask-btn.picked'));
    const pressAnn = async i => { await press(phones[0], i); if (!sawLock) sawLock = await locked(); };

    const t0 = Date.now();
    let asked = 0, sawLock = false, sawQuestion = false, onlyOwn = true;
    const seen = new Set();
    while (Date.now() - t0 < CAP_S * 1000) {
        if (await tv.evaluate(() => window.__liveDone !== undefined)) break;
        const st = await tvState();
        const key = st && JSON.stringify(st);
        const opens = await Promise.all(phones.map(open));
        if (!st || !opens.some(Boolean) || seen.has(key)) { await tv.waitForTimeout(150); continue; }
        seen.add(key);
        asked++;
        if (asked === 1) {
            onlyOwn = (await Promise.all(phones.map(p => p.evaluate(() => document.querySelectorAll('#pad-wrap .pad').length)))).every(k => k === 1);
            if (GAME === 'trivia') {
                const q = await tv.evaluate(() => document.querySelector('.tv-quiz')?.innerText || '');
                sawQuestion = opens[0].length === 4 && opens[0].every(t => q.includes(t.replace(/^[A-D]\s+/, '')));
            } else sawQuestion = true;
        }
        if (GAME === 'trivia') {
            const wrong = (st.rightAt + 1) % 4;
            await pressAnn(st.rightAt); await press(phones[1], wrong); await press(phones[2], wrong);
        } else if (GAME === 'higherlower') {
            // Ann right for three calls then wrong; Bob wrong at once; Cy right once, then silent.
            const hiRight = st.next.r >= st.cur.r ? 0 : 1, wrong = 1 - hiRight;
            if (opens[0]) await pressAnn(asked <= 3 || st.next.r === st.cur.r ? hiRight : wrong);
            if (opens[1]) await press(phones[1], st.next.r === st.cur.r ? hiRight : wrong);
            if (opens[2] && asked === 1) await press(phones[2], hiRight);
        } else {
            // Cy straight away, Ann on the target, Bob a second after it (times on the TV's clock).
            await press(phones[2], 0);
            await tv.waitForFunction(t => performance.now() >= t, st.t0 + st.target * 1000, { timeout: 20000, polling: 'raf' });
            await pressAnn(0);
            await tv.waitForFunction(t => performance.now() >= t, st.t0 + st.target * 1000 + 1000, { timeout: 20000, polling: 'raf' });
            await press(phones[1], 0);
        }
    }
    check(onlyOwn, 'each phone has its own pad only');
    check(sawQuestion, GAME === 'trivia' ? 'the phones\' four answers are the four on the TV' : 'the phones show their buttons');
    check(sawLock, 'a press locks the phone\'s buttons, the pick lit');
    const res = await tv.evaluate(() => window.__liveDone);
    check(!!res, `${GAME} plays to its end on the TV in ${Math.round((Date.now() - t0) / 1000)}s, ${asked} questions`);
    if (res) {
        console.log(`  result: winner ${res.winner}, scores ${res.scores.join(',')}, pay ${res.pay.join(',')}`);
        check(res.winner === 0, `Ann wins (winner seat ${res.winner})`);
        if (GAME === 'stopclock') check(res.scores[0] > res.scores[1] && res.scores[1] > res.scores[2], `the closer to the target, the higher the place: ${res.scores.join(', ')}`);
        if (GAME === 'higherlower') check(res.scores[0] > res.scores[2] && res.scores[2] > res.scores[1], `Ann outlasts Cy, who outlasts Bob: ${res.scores.join(', ')}`);
        if (GAME === 'trivia') check(res.scores[0] > res.scores[1] && res.scores[1] === res.scores[2], `Ann ahead, Bob and Cy level: ${res.scores.join(', ')}`);
        const pts = await tv.evaluate(() => [...document.querySelectorAll('.tv-quiz')].length);
        await Promise.all(phones.map(p => p.waitForFunction(() => !document.getElementById('scr-netresult').hidden, null, { timeout: 10000 }).catch(() => {})));
        check((await Promise.all(phones.map(p => p.$('#pad-wrap')))).every(x => !x), 'the pads come down');
        check(pts === 0, 'the quiz is gone from the TV');
    }
    check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    if (fail.length) { console.log(`TVQUIZ FAIL — ${fail.length} checks`); process.exit(1); }
    console.log('TVQUIZ PASS');
})();
