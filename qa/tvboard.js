// ============================================================
// TVBOARD — a board game on the TV (docs/TV_GAMES.md, board games), over the
// loopback transport (?net=local).
//
// A TV hosts; Ann and Bob join. The TV runs a board game (QA_GAME, Pig by
// default). Each turn, the probe on the TV says what a sensible player would
// tap; the phone whose go it is aims its pad there and lifts. Checked:
//   - the phones show the board-game hint, the TV shows a cursor ring
//   - the board never turns upside down on the TV
//   - a tap from the player whose go it ISN'T changes nothing
//   - the game plays to its end, the result reaches every phone, the pads come down
//   - a game with secrets (Liar's Dice, Code Breaker): each phone shows its own
//     player's secret, matching the game, and the TV shows neither
//
// usage: node qa/tvboard.js        (static server on :8140)
//        QA_GAME=mancala node qa/tvboard.js
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';
const GAME = process.env.QA_GAME || 'pig';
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
    }
    await tv.waitForFunction(() => document.querySelectorAll('#tv-seats .st-row').length === 2, null, { timeout: 15000 });
    await tv.waitForTimeout(400);

    // What each phone's Room hands on as a secret (for the report if a check fails).
    for (const p of phones) await p.evaluate(async () => { window.__privGot = []; (await import('./src/net/Room.js')).on('priv', (s, c) => window.__privGot.push([s, c.n, (c.items || []).length])); });
    const pool = await tv.evaluate(async () => (await import('./src/arcade/TvHost.js')).pool());
    check(pool.includes(GAME), `the TV's wheel offers ${GAME} on the TV`);
    await tv.evaluate(async g => {
        window.__turn = await import('./src/games/board/Turn.js');
        window.__liveDone = undefined;
        window.__claw.tvLive.play(g, r => { window.__liveDone = r || null; });
    }, GAME);
    await Promise.all(phones.map(p => p.waitForSelector('#pad-wrap .pad', { timeout: 10000 })));
    const hint = await phones[0].textContent('#pad-wrap .pad-hint');
    check(/your go/i.test(hint), `the phone says how a board game plays: "${hint}"`);
    for (const p of phones) await p.evaluate(() => document.querySelector('#pad-wrap .pad-ready').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));

    // A tap on a phone's pad at the pad point that lands on TV point (px, py).
    const padTap = async (seat, px, py) => {
        const a = await phones[seat].evaluate(() => { const r = document.querySelector('#pad-wrap .pad').getBoundingClientRect(); return r.width / r.height; });
        const q = await tv.evaluate(([s, x, y, a]) => window.__claw.tvLive.unmap(s, x, y, a), [seat, px, py, a]);
        await phones[seat].evaluate(q => {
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
        const frame = document.querySelector('.bt-frame, .yz-frame, .as-frame');
        return { up: window.__turn.seat(), sel, active: !!window.__claw.state.mgActive, at: r && { x: r.left + r.width / 2, y: r.top + r.height / 2 },
                 flipped: !!frame && getComputedStyle(frame).transform !== 'none',
                 board: (document.querySelector('#minigame-layer .bt, #minigame-layer .yz, #minigame-layer .as') || document.getElementById('minigame-layer')).innerText.slice(0, 400), done: window.__liveDone !== undefined };
    });

    const t0 = Date.now();
    let taps = 0, flipped = false, wrongTried = false, wrongOk = true, sawCursor = false, secretDone = false;
    const SECRET = { liarsdice: 'LiarsDice', codebreaker: 'CodeBreaker' }[GAME];
    // Each phone's secret card against the game's own state; the TV mustn't show it.
    const secrets = async () => {
        const st = await tv.evaluate(async m => {
            const g = await import(`./src/games/${m}.js`), s = g._debugState();
            const faces = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
            const want = m === 'LiarsDice' ? s.dice.map(d => d.slice().sort((a, b) => a - b).map(v => faces[v]).join(''))
                : s.codes.map(c => c.map(k => g.PALETTE[k].sym).join(''));
            const shown = m === 'LiarsDice' ? s.phase !== 'bid' || document.querySelectorAll('#minigame-layer .ld-row .bd-die').length > 0
                : getComputedStyle(document.querySelector('#minigame-layer .cb-vault')).display !== 'none';
            return { want, shown, phase: s.phase };
        }, SECRET);
        const got = await Promise.all(phones.map(p => p.evaluate(() => [...document.querySelectorAll('#pad-wrap .pad')].map(el => ({
            seat: +el.dataset.seat, hidden: el.querySelector('.pad-priv').hidden,
            items: [...el.querySelectorAll('.pad-priv-item')].map(i => i.textContent).join('') })))));
        return { st, got };
    };
    while (Date.now() - t0 < CAP_S * 1000) {
        const s = await look();
        if (s.done) break;
        if (s.flipped) flipped = true;
        // Not until the game is under way (past the rules, READY and the countdown).
        if (!s.active || !s.sel || s.up < 0) { await tv.waitForTimeout(250); continue; }
        if (SECRET && !secretDone) {
            secretDone = true;
            await tv.waitForTimeout(1200);   // a resend tick, at worst, behind
            const { st, got } = await secrets();
            check(got.every((pads, i) => pads.length === 1 && pads[0].seat === i), 'each phone has its own pad only');
            check(got.every((pads, i) => !pads[0].hidden && pads[0].items === st.want[i]),
                `each phone shows its own player's secret (${got.map(p => p[0]?.items).join(' / ')} vs the game's ${st.want.join(' / ')})`);
            check(!st.shown, `the TV shows neither secret (phase ${st.phase})`);
            if (got.some((pads, i) => pads[0]?.items !== st.want[i])) {
                const kept = await tv.evaluate(async () => { const L = (await import('./src/net/Room.js')).live(); return L ? { n: L.n, seats: L.seats, priv: L.priv ? [...L.priv.entries()].map(([s, m]) => [s, m.v, m.n]) : null } : null; });
                console.log(`  TV kept: ${JSON.stringify(kept)}`);
                for (let i = 0; i < phones.length; i++) console.log(`  phone ${i}: got ${JSON.stringify(await phones[i].evaluate(() => window.__privGot))} pads ${JSON.stringify(got[i])} round ${await phones[i].evaluate(async () => (await import('./src/arcade/Pad.js')).round())}`);
            }
        }
        if (!wrongTried) {
            // The other player taps the same spot: nothing may change.
            // Let the board settle first (a turn can still be animating in), then compare
            // the board before and after the wrong player's tap.
            wrongTried = true;
            await tv.waitForTimeout(1500);
            const before = await look();
            if (!before.sel || before.up !== s.up) { wrongTried = false; continue; }
            await padTap(1 - s.up, before.at.x, before.at.y);
            await tv.waitForTimeout(900);
            const after = await look();
            wrongOk = after.board === before.board && after.up === before.up;
            if (!wrongOk) console.log(`  before: ${JSON.stringify(before.board.slice(0, 160))}\n  after:  ${JSON.stringify(after.board.slice(0, 160))}`);
            check(wrongOk, `a tap from the player whose go it isn't changes nothing (seat ${1 - s.up})`);
            if (!wrongOk) break;
        }
        await padTap(s.up, s.at.x, s.at.y);
        taps++;
        if (!sawCursor) sawCursor = await tv.evaluate(() => !!document.querySelector('#tv-cursors .tv-cur.on'));
        await tv.waitForTimeout(450);
    }
    check(sawCursor, 'the TV shows the player\'s cursor ring');
    check(!flipped, 'the board never turns upside down on the TV');
    const res = await tv.evaluate(() => window.__liveDone);
    check(res !== undefined, `${GAME} plays to its end on the TV in ${Math.round((Date.now() - t0) / 1000)}s, ${taps} taps (winner seat ${res?.winner})`);
    if (res !== undefined) {
        await Promise.all(phones.map(p => p.waitForFunction(() => !document.getElementById('scr-netresult').hidden, null, { timeout: 10000 }).catch(() => {})));
        check((await Promise.all(phones.map(p => p.$('#pad-wrap')))).every(x => !x), 'the pads come down');
        check(await tv.evaluate(() => !document.getElementById('tv-cursors') && !document.body.classList.contains('tv-live')), 'the TV tidies its cursors away');
    }
    check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    if (fail.length) { console.log(`TVBOARD FAIL — ${fail.length} checks`); process.exit(1); }
    console.log('TVBOARD PASS');
})();
