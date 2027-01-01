// ============================================================
// LIVE ROOMS — Capture the Pearl, Blind Crew, Floor Is Lava and Something Fishy
// (src/games/live/) with a real room of phones over the loopback transport,
// with a TV and without one:
//   1. every phone gets the game's own screen, and the TV (if any) the big one
//   2. everyone's GO lands together (spread printed; under QA_SYNC_MS)
//   3. thumbs on every phone reach the one game, and move it
//   4. every screen shows the same scores for everybody, all through
//   5. a secret is only on the phones it belongs to
//   6. a phone that drops out mid-game gets back into it
//   7. it ends by itself with the same result on every screen
//
// usage: QA_GAME=pearlraid QA_MODE=tv|phones QA_N=12 node qa/liverooms.js
// (static server on :8140; QA_LOG_PICS=1 prints the pictures into the log)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';
const GAME = process.env.QA_GAME || 'pearlraid', TV = (process.env.QA_MODE || 'tv') === 'tv', N = +(process.env.QA_N || 12), SYNC = +(process.env.QA_SYNC_MS || 250);
const NAMES = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu'];
const OUT = process.env.QA_SHOTS || 'qa-shots';

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => fs.existsSync(p));
    const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio'] });
    const errs = [], fail = [], check = (ok, m) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${m}`); if (!ok) fail.push(m); };
    const ctx = await browser.newContext({ hasTouch: true });
    const open = async (who, w, h, url = BASE) => {
        const p = await ctx.newPage(); p.who = who;
        p.on('pageerror', e => errs.push(`${who}: ${e.message}`));
        p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(`${who}: ${m.text()}`); });
        await p.setViewportSize({ width: w, height: h });
        await p.goto(url); await p.waitForFunction(() => !!window.__claw);
        return p;
    };
    const pic = async (p, name) => { const b = await p.screenshot({ path: `${OUT}/${GAME}-${name}.jpg`, type: 'jpeg', quality: 45 }); if (process.env.QA_LOG_PICS) console.log(`PIC ${GAME}-${TV ? 'tv' : 'notv'}-${name} ${b.toString('base64')}`); };

    // The room: a TV hosts, or the first phone does.
    let host, code; const phones = [];
    if (TV) {
        host = await open('TV', 1280, 720);
        await host.click('[data-go="together"]'); await host.click('#btn-net-tv');
        await host.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent));
        code = await host.textContent('#tv-code');
    } else {
        host = await open(NAMES[0], 390, 844);
        await host.click('[data-go="together"]'); await host.fill('#net-name', NAMES[0]); await host.click('#btn-net-host');
        await host.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('room-code').textContent));
        code = await host.textContent('#room-code'); phones.push(host);
    }
    const link = BASE.replace('?net=local', `?join=${code}&net=local`);
    for (const name of NAMES.slice(phones.length, N)) {
        const p = await open(name, 390, 844, link);
        await p.fill('#net-name', name); await p.click('#btn-net-join'); phones.push(p);
    }
    const room = (p, fn, arg) => p.evaluate(`import('./src/net/Room.js').then(R => (${fn})(R, ${JSON.stringify(arg ?? null)}))`);
    for (let k = 0; k < 60 && await room(host, 'R => R.seats().length') < N; k++) await host.waitForTimeout(250);
    check(await room(host, 'R => R.seats().length') === N, `${N} players are in the room (${TV ? 'a TV hosts' : 'a phone hosts, no TV'})`);
    await host.evaluate(() => { window.__clawQuick = true; });
    // Thirteen browsers share one processor here: let each finish drawing the room's faces, as phones do while people are still joining.
    const t1 = Date.now();
    await Promise.all([...new Set([host, ...phones])].map(p => p.waitForFunction(() => !document.querySelector('[data-face]'), null, { timeout: 90000, polling: 500 }).catch(() => {})));
    console.log(`     faces drawn on every screen after ${Math.round((Date.now() - t1) / 1000)} s`);

    if (TV) check(await room(host, '(R, t) => R.startRound(t)', GAME), 'the TV deals the game');
    else { await host.waitForSelector(`#room-games [data-type="${GAME}"]`); await host.click(`#room-games [data-type="${GAME}"]`); }
    await Promise.all(phones.map(p => p.waitForSelector('#scr-netcard:not([hidden])', { timeout: 15000 })));
    // Ready one after another, as people are: the start still has to be shared.
    for (const p of phones) await p.click('#btn-nc-ready');
    await Promise.all(phones.map(p => p.waitForSelector('#live-phone', { timeout: 20000 })));
    if (TV) await host.waitForSelector('#live-tv', { timeout: 10000 });
    check(true, `every phone has the game's screen${TV ? ', and so has the TV' : ''}`);

    const mine = p => p.evaluate(() => import('./src/games/live/Phone.js').then(P => P.screen()?.state() || null));
    const big = () => host.evaluate(() => import('./src/games/live/Host.js').then(H => { const g = H.running(); return g ? { st: g.st, b: g.sim.board(), tv: g.screen ? g.screen.state() : null } : null; }));
    await phones[1].waitForFunction(() => import('./src/games/live/Phone.js').then(P => P.screen()?.state()?.st === 'count'), null, { timeout: 25000, polling: 100 });
    await pic(phones[1], '0count');
    for (let k = 0; k < 100; k++) { const s = await Promise.all(phones.map(mine)); if (s.every(q => q && q.goAt)) break; await host.waitForTimeout(150); }
    const go = (await Promise.all(phones.map(mine))).map(s => s.goAt); if (TV) go.push((await big()).tv.goAt);
    const spread = Math.max(...go) - Math.min(...go);
    check(go.every(Boolean) && spread <= SYNC, `GO on ${go.length} screens within ${spread} ms of each other`);

    // Hands on every phone: real pointer events on whatever the screen offers.
    const hands = p => p.evaluate(() => import('./src/games/live/Phone.js').then(P => {
        const s = P.screen(); if (!s || !s.root) return 0;
        const cv = s.cv, r = cv.getBoundingClientRect(), hits = (s.g.hits || []).slice(); let n = 0;
        const fire = (t, x, y, id) => cv.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: r.left + x, clientY: r.top + y }));
        for (const [k, h] of hits.entries()) {
            const id = 50 + k, x = h.x + h.w * (0.2 + Math.random() * 0.6), y = h.y + h.h * (0.2 + Math.random() * 0.6);
            if (h.t === 'btn' && hits.length > 2 && Math.random() < 0.6) continue;
            fire('pointerdown', x, y, id); n++;
            if (h.t === 'stick') { const a = Math.random() * 6.283; fire('pointermove', x + Math.cos(a) * 60, y + Math.sin(a) * 60, id); setTimeout(() => fire('pointerup', x, y, id), 700); }
            else if (h.t === 'slider') { fire('pointermove', x, y, id); setTimeout(() => fire('pointerup', x, y, id), 600); }
            else setTimeout(() => fire('pointerup', x, y, id), h.t === 'hold' ? 700 : 80);
        }
        return n;
    }));
    const before = JSON.stringify((await mine(phones[1])).v.p || (await mine(phones[1])).v.b || (await mine(phones[1])).v.ph);
    let touched = 0, same = 0, tried = 0, leak = 0, dropped = false, back = null, shots = 0;
    const secret = v => (GAME === 'pearlraid' ? v.me && v.me.real : GAME === 'floorislava' ? v.me && v.me.star : GAME === 'blindcrew' ? v.lo && v.lo.length : v.me && v.me.word);
    const t0 = Date.now(); let ended = false, moved = false;
    while (Date.now() - t0 < 110000) {
        const at = await big(); if (!at || at.st === 'end') { ended = true; break; }
        const live = phones.filter(p => !p.gone);
        touched += (await Promise.all(live.map(hands))).reduce((a, b) => a + b, 0);
        await host.waitForTimeout(650);
        // The scores each screen is showing for everyone, against the host's own (allowing one that just changed).
        const [b1, seen, b2] = [await big(), await Promise.all(live.map(mine)), await big()];
        if (b1 && b2) for (const s of seen) if (s) { tried++; const k = q => JSON.stringify([q.seats.map(x => x[0]), (q.teams || []).map(x => x.score)]); if ([k(b1.b), k(b2.b)].includes(k(s.b))) same++; }
        if (at.tv && secret(at.tv.v)) leak++;
        if (seen[1] && JSON.stringify(seen[1].v.p || seen[1].v.b || seen[1].v.ph) !== before) moved = true;
        if (GAME === 'pearlraid') for (const s of seen) if (s?.v.me && JSON.stringify(s.v).split('"real"').length > 2) leak++;
        if (GAME === 'blindcrew') for (const s of seen) if (s?.v.me && s.v.me.role !== 'nav' && s.v.lo) leak++;
        const el = Date.now() - t0;
        if (shots === 0 && el > 4000) { shots++; await pic(phones[1], '1phone'); await pic(phones[2], '1phone2'); if (TV) await pic(host, '1tv'); }
        // Somebody's phone reloads mid-game.
        if (!dropped && el > 7000) { dropped = true; const p = phones[N - 1]; p.gone = true; await p.reload(); await p.waitForFunction(() => !!window.__claw); back = (async () => { try { if (await p.isVisible('#btn-net-join')) { await p.fill('#net-name', p.who); await p.click('#btn-net-join'); } await p.waitForSelector('#live-phone', { timeout: 20000 }); await p.waitForFunction(() => import('./src/games/live/Phone.js').then(P => !!P.screen()?.state()?.b), null, { timeout: 5000, polling: 150 }); p.gone = false; return true; } catch (e) { console.log('     back:', String(e.message).split('\n')[0]); return false; } })(); }
        if (shots === 1 && el > 17000) { shots++; await pic(phones[3], '2phone'); if (TV) await pic(host, '2tv'); }
    }
    check(touched > N * 3 && moved, `thumbs on every phone play the one game (${touched} touches)`);
    check(tried > 0 && same / tried > 0.95, `every screen shows everyone's live scores, the same ones (${same} of ${tried} looks)`);
    check(!leak, 'secrets stay on the phones they belong to');
    if (back) check(await back, 'a phone that reloaded mid-game is back in it');
    check(ended, 'the game ends by itself');
    await host.waitForTimeout(700); if (TV) await pic(host, '3end');
    await Promise.all(phones.map(p => p.waitForSelector('#scr-netresult:not([hidden])', { timeout: 15000 }).catch(() => {})));
    if (TV) await host.waitForSelector('#scr-tvresult:not([hidden])', { timeout: 15000 }).catch(() => {});
    const res = await Promise.all(phones.map(p => p.evaluate(() => ({ on: !document.getElementById('scr-netresult').hidden, live: !!document.getElementById('live-phone'), layer: document.getElementById('minigame-layer').style.display, rows: [...document.querySelectorAll('#nr-rows .st-row')].map(r => ['.st-place', '.st-name b', '.st-pts'].map(q => r.querySelector(q).textContent.trim()).join(' ')).join('|') }))));
    check(res.every(r => r.on && !r.live && r.layer === 'none') && new Set(res.map(r => r.rows)).size === 1 && res[0].rows.length > 10, 'the same result on every phone, and the game is cleared away');
    if (TV) check(await host.evaluate(() => !document.getElementById('scr-tvresult').hidden && !document.getElementById('live-tv')), `the TV shows it too: ${await host.textContent('#tvx-title')}`);
    await pic(phones[1], '4result');
    check(!errs.length, `no page errors${errs.length ? ': ' + [...new Set(errs)].slice(0, 5).join(' | ') : ''}`);
    await browser.close();
    console.log(fail.length ? `\n${fail.length} FAILED (${GAME}, ${TV ? 'TV' : 'no TV'})` : `\nALL PASS (${GAME}, ${TV ? 'TV' : 'no TV'}, ${N} players)`);
    process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
