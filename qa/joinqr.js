// ============================================================
// JOIN QR — scan-to-join from a phone host, and the install helpers.
// Loopback transport (?net=local), Chromium standing in for the phones.
//   - a phone host's Room screen shows a QR whose link is ?join=CODE, and a
//     share button; a seated guest shows it too
//   - opening that link lands on Play Together with the code (and a saved
//     name) filled in: one tap on JOIN; the invite leaves the address bar
//     (other params stay)
//   - a reload of that tab mid-room rejoins by itself; leaving forgets it
//   - Android: a held install prompt becomes a one-tap INSTALL button
//   - iPhone/iPad: the bouncing Share arrow, aimed per browser, goes away when a
//     round starts, and ✕ dismisses it with the tip
//
// usage: node qa/joinqr.js        (static server on :8140; QA_BASE to point elsewhere)
// ============================================================
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';
const UA = {
    ios17: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    ios26: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
    crios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
    fxios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15',
    android: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
};

(async () => {
    const browser = await chromium.launch();
    const fail = [], errs = [];
    const check = (ok, msg) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`); if (!ok) fail.push(msg); };
    const phone = ua => ({ userAgent: ua, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const open = async (ctx, url, who) => {
        const p = await ctx.newPage();
        p.on('pageerror', e => errs.push(`${who} ${e.message}`));
        p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(`${who} CONSOLE ${m.text()}`); });
        await p.goto(url); await p.waitForFunction(() => !!window.__claw);
        return p;
    };
    const screen = p => p.evaluate(() => [...document.querySelectorAll('.screen')].find(s => !s.hidden)?.dataset.screen);
    const host = async (ctx, name, who) => {
        const p = await open(ctx, BASE, who);
        await p.click('[data-go="together"]');
        await p.fill('#net-name', name);
        await p.click('#btn-net-host');
        await p.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 15000 });
        return p;
    };

    // ---- scan to join ----
    let ctx = await browser.newContext(phone(UA.android));
    const ann = await host(ctx, 'Ann', 'Ann');
    const code = await ann.textContent('#room-code');
    await ann.waitForSelector('#room-qr svg', { timeout: 10000 });
    const link = await ann.getAttribute('#room-qr', 'data-url');
    check(!!link && link.includes(`?join=${code}`) && link.includes('net=local'), `phone host shows a join QR: ${link}`);
    check(await ann.isVisible('#btn-room-share') && await ann.isVisible('#room-qr-k'), 'with "scan with your camera" and SHARE INVITE LINK');

    // Same browser profile = same saved name; give Bob his own first.
    await ann.evaluate(() => localStorage.setItem('claw.netName', JSON.stringify('Bob')));
    // Off https the QR points at the public Pages address; open its query here.
    const bob = await open(ctx, BASE.split('?')[0] + link.slice(link.indexOf('?')), 'Bob');
    check(await screen(bob) === 'together' && await bob.inputValue('#net-code') === code && await bob.inputValue('#net-name') === 'Bob'
        && await bob.evaluate(() => document.getElementById('btn-net-join').classList.contains('invite-go')),
        'the link lands on Play Together: code and name filled, JOIN pulsing');
    await bob.click('#btn-net-join');
    await bob.waitForFunction(() => document.querySelectorAll('#room-seats .st-row').length === 2, null, { timeout: 15000 });
    check(await screen(bob) === 'room', 'one tap and the guest is in');
    check(!(await bob.evaluate(() => location.search.includes('join='))) && await bob.evaluate(() => location.search.includes('net=local')),
        'the invite leaves the address bar, other params stay');
    await bob.waitForSelector('#room-qr svg', { timeout: 10000 });
    check(true, 'a seated guest shows the QR too');

    await bob.reload(); await bob.waitForFunction(() => !!window.__claw);
    await bob.waitForFunction(() => !document.getElementById('scr-room').hidden && document.querySelectorAll('#room-seats .st-row').length === 2, null, { timeout: 15000 });
    check(true, 'a reload of that tab finds the room again');
    await bob.click('#scr-room [data-back]');
    await bob.waitForFunction(() => !document.getElementById('scr-home').hidden, null, { timeout: 10000 });
    await bob.reload(); await bob.waitForFunction(() => !!window.__claw);
    check(await screen(bob) === 'home', 'after leaving on purpose, a reload stays home');

    // The host closes the room: a guest's reload doesn't go looking for it.
    await bob.goto(BASE.split('?')[0] + link.slice(link.indexOf('?'))); await bob.waitForFunction(() => !!window.__claw);
    await bob.click('#btn-net-join');
    await bob.waitForFunction(() => document.querySelectorAll('#room-seats .st-row').length === 2, null, { timeout: 15000 });
    await ann.click('#scr-room [data-back]');
    await ann.click('.confirm-yes').catch(() => {});
    await bob.waitForFunction(() => !document.getElementById('scr-home').hidden, null, { timeout: 15000 });
    await bob.reload(); await bob.waitForFunction(() => !!window.__claw);
    check(await screen(bob) === 'home', 'after the host closes the room, a reload stays home');
    await ctx.close();

    // ---- Android: one-tap install ----
    ctx = await browser.newContext(phone(UA.android));
    let p = await open(ctx, BASE, 'android');
    check(!(await p.isVisible('#scr-home .a2hs')), 'Android, no prompt yet: no tip');
    await p.evaluate(() => {
        window.__prompted = 0;
        window.__installPrompt = { prompt() { window.__prompted++; }, userChoice: Promise.resolve({ outcome: 'accepted' }) };
        window.dispatchEvent(new Event('claw-installable'));
    });
    check(await p.isVisible('#scr-home .a2hs-install'), 'Android with a held prompt: INSTALL button');
    await p.click('#scr-home .a2hs-install');
    check(await p.evaluate(() => window.__prompted) === 1, 'INSTALL opens the browser prompt');
    check(!(await p.isVisible('#scr-home .a2hs')), 'and the tip goes once it is used');
    await ctx.close();

    // ---- iPhone/iPad: the arrow ----
    const arrow = async (name, ua, extra = {}) => {
        const c = await browser.newContext({ ...phone(ua), ...extra });
        const pg = await host(c, 'Ann', name);
        const el = await pg.$('#a2hs-pointer');
        const r = el ? { at: await el.getAttribute('class'), txt: await pg.textContent('#a2hs-pointer .a2p-txt') } : null;
        return { c, pg, r };
    };
    let a = await arrow('ios17', UA.ios17);
    check(a.r && /a2p-bottom/.test(a.r.at) && /Share below/.test(a.r.txt), `iPhone Safari 17: arrow at the bottom bar, "${a.r && a.r.txt}"`);
    await a.c.close();
    a = await arrow('ios26', UA.ios26);
    check(a.r && /a2p-bottom/.test(a.r.at) && /⋯/.test(a.r.txt), 'iPhone Safari 26: arrow at the bar, names ⋯');
    check(/⋯/.test(await a.pg.evaluate(() => document.querySelector('#scr-together .a2hs-txt').textContent)), 'iPhone Safari 26: the tip names ⋯ too');
    await a.pg.click('#a2hs-pointer .a2p-x');
    check(!(await a.pg.$('#a2hs-pointer')) && await a.pg.evaluate(() => JSON.parse(localStorage.getItem('claw.a2hsDismissed'))) === true, '✕ on the arrow dismisses it and the tip');
    await a.c.close();
    a = await arrow('crios', UA.crios);
    check(a.r && /a2p-top/.test(a.r.at), 'Chrome on iPhone: arrow top right');
    await a.c.close();
    a = await arrow('ipad', 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', { viewport: { width: 834, height: 1194 } });
    check(a.r && /a2p-top/.test(a.r.at), 'iPad Safari: arrow top right');
    await a.c.close();
    a = await arrow('fxios', UA.fxios);
    check(!a.r, 'Firefox on iPhone: no arrow');
    await a.c.close();
    a = await arrow('android', UA.android);
    check(!a.r, 'Android: no arrow');
    await a.c.close();

    // The arrow makes way for a round.
    ctx = await browser.newContext(phone(UA.ios17));
    const h = await host(ctx, 'Ann', 'h');
    await h.evaluate(() => localStorage.setItem('claw.netName', JSON.stringify('Bob')));
    const g = await open(ctx, `${BASE}&join=${await h.textContent('#room-code')}`, 'g');
    await g.click('#btn-net-join');
    await h.waitForFunction(() => document.querySelectorAll('#room-seats .st-row').length === 2, null, { timeout: 15000 });
    check(!!(await h.$('#a2hs-pointer')), 'arrow up while the room waits');
    await h.click('#room-games .card:not(.blocked)');
    await h.waitForFunction(() => !document.getElementById('scr-netcard').hidden, null, { timeout: 10000 });
    check(!(await h.$('#a2hs-pointer')), 'and gone when a round is announced');
    await ctx.close();

    check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    console.log(fail.length ? `JOINQR FAIL — ${fail.length} checks` : 'JOINQR PASS');
    process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
