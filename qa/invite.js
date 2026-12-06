// ============================================================
// INVITE — the scan-to-join path and the room's staying power, over the
// loopback transport (?net=local). Four pages, one browser:
//   - the host's room shows a QR whose link is ?join=CODE
//   - a phone opening that link with a saved name is seated with no taps
//   - a phone with no name gets one big JOIN button
//   - a phone arriving mid-round waits, then is seated when the round ends
//   - a guest that drops off without saying goodbye keeps its seat and points
//   - the invite is taken out of the address bar after use
//
// usage: node qa/invite.js        (static server on :8140)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local';

(async () => {
    const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => fs.existsSync(p));
    const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}),
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errs = [];
    const fail = [];
    const check = (ok, msg) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`); if (!ok) fail.push(msg); };
    const page = async (who, url) => {
        const p = await ctx.newPage();
        p.on('pageerror', e => errs.push(`${who} PAGEERROR ${e.message}`));
        p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(`${who} CONSOLE ${m.text()}`); });
        await p.goto(url); await p.waitForFunction(() => !!window.__claw);
        return p;
    };
    const seatCount = p => p.evaluate(() => document.querySelectorAll('#room-seats .st-row').length);
    const waitSeats = (p, n) => p.waitForFunction(k => document.querySelectorAll('#room-seats .st-row').length === k, n, { timeout: 15000 });
    const setName = (p, n) => p.evaluate(n => localStorage.setItem('claw.netName', JSON.stringify(n)), n);

    // Host
    const host = await page('Ann', BASE);
    await host.click('[data-go="together"]');
    await host.fill('#net-name', 'Ann');
    await host.click('#btn-net-host');
    await host.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 15000 });
    const code = await host.textContent('#room-code');
    await host.waitForSelector('#room-qr svg', { timeout: 10000 });
    const link = await host.getAttribute('#room-qr', 'data-url');
    check(link && link.endsWith(`?join=${code}`), `room ${code} shows a QR for ${link}`);
    check(await host.isVisible('#btn-room-share'), 'share-link button is shown');

    // Guest with a saved name: the link alone seats them.
    await setName(host, 'Bob');
    const bob = await page('Bob', `${BASE}&join=${code}`);
    await waitSeats(host, 2); await waitSeats(bob, 2);
    check(true, 'a saved-name guest is seated straight from the link');
    check(!(await bob.evaluate(() => location.search.includes('join='))), 'the invite is removed from the address bar');
    check(await bob.evaluate(() => location.search.includes('net=local')), 'other query params are kept');

    // Guest with no name: one big JOIN button.
    await setName(host, '');
    const cat = await page('Cat', `${BASE}&join=${code}`);
    await cat.waitForSelector('#btn-net-invite', { state: 'visible', timeout: 5000 });
    check(await cat.textContent('#btn-net-invite') === `JOIN ROOM ${code}` && !(await cat.isVisible('#btn-net-host')),
        'a nameless guest sees JOIN ROOM and no host button');
    await cat.fill('#net-name', 'Cat');
    await cat.click('#btn-net-invite');
    await waitSeats(host, 3);
    check(true, 'the nameless guest joins with one tap after typing a name');

    // A round starts; Dee knocks mid-round and waits.
    await host.click('#room-games .card[data-type="snapstrike"]');
    await Promise.all([host, bob, cat].map(p => p.waitForFunction(() => !document.getElementById('scr-netcard').hidden, null, { timeout: 10000 })));
    await setName(host, 'Dee');
    const dee = await page('Dee', `${BASE}&join=${code}`);
    await dee.waitForFunction(() => /mid-game/.test(document.getElementById('room-hint').textContent), null, { timeout: 10000 });
    check(await host.evaluate(() => document.querySelectorAll('#scr-netcard').length) && true, 'a mid-round arrival is told to wait for the next round');

    // Finish the round fast: everyone ready, then end each game.
    await Promise.all([host, bob, cat].map(p => p.click('#btn-nc-ready')));
    await Promise.all([host, bob, cat].map(p => p.waitForFunction(() => document.getElementById('arcade').hidden, null, { timeout: 15000 })));
    await new Promise(r => setTimeout(r, 4500));
    await Promise.all([host, bob, cat].map(p => p.evaluate(async () => {
        const S = await import('/src/claw-core/minigames/SoloArena.js'); S.forceEnd();
    })));
    await Promise.all([host, bob, cat].map(p => p.waitForFunction(() => !document.getElementById('scr-netresult').hidden
        && !/Waiting for the other/.test(document.getElementById('nr-game').textContent), null, { timeout: 30000 })));
    check(true, 'round finished on all three phones');
    await host.click('#btn-nr-next');
    await waitSeats(host, 4);
    await dee.waitForFunction(() => document.querySelectorAll('#room-seats .st-row').length === 4, null, { timeout: 10000 });
    check(true, 'the waiting phone is seated once the round ends (4 seats)');
    check(await host.evaluate(() => document.querySelector('#scr-room .room-code').classList.contains('compact')), 'the QR is put away once the room is full');

    // Bob drops off the network without a goodbye, then comes back.
    const ptsBefore = await host.evaluate(() => document.querySelectorAll('#room-seats .st-pts')[1].textContent);
    await bob.evaluate(async () => { const T = await import('/src/claw-core/net/NetTransport.js'); window.__qaCode = T.roomCode(); await T.disconnect(); });
    // The loopback says bye on leave; that's the "dropped" signal the host sees.
    await host.waitForFunction(() => document.querySelectorAll('#room-seats .st-row.away').length === 1, null, { timeout: 10000 });
    check(await seatCount(host) === 4, 'a dropped guest keeps their seat, marked reconnecting');
    await bob.evaluate(async () => { const T = await import('/src/claw-core/net/NetTransport.js'); await T.connect(window.__qaCode); });
    await host.waitForFunction(() => document.querySelectorAll('#room-seats .st-row.away').length === 0, null, { timeout: 10000 });
    const ptsAfter = await host.evaluate(() => document.querySelectorAll('#room-seats .st-pts')[1].textContent);
    check(ptsAfter === ptsBefore && await seatCount(host) === 4, `the guest is back in the same seat with the same points (${ptsAfter})`);

    // Cat taps leave: gone at once, no reconnect wait.
    await cat.click('.screen:not([hidden]) [data-back]');
    await waitSeats(host, 3);
    check(true, 'a guest who taps leave is dropped at once');

    check(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
    await browser.close();
    console.log(fail.length ? `INVITE FAIL — ${fail.length} checks` : 'INVITE PASS');
    process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
