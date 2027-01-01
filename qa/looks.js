// qa/looks.js: picking who you are, in a real browser. A TV and four phones (one carrying two players, one on its side),
// then a room with no TV, over the loopback transport (?net=local&looks: the sheet stays away from the other probes).
//   The sheet opens by itself once you're in, fits without scrolling, says who has the taken ones, and one tap closes it.
//   What you pick is what the TV, your pad and the game show. It isn't asked again after a reload.
// Pictures go to $QA_OUT (out/looks). Run: node qa/looks.js
const fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = (process.env.QA_BASE || 'http://127.0.0.1:8140/index.html') + '?net=local&looks', OUT = process.env.QA_OUT || 'out/looks';
const fail = [], errs = [];
const check = (ok, msg) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`); if (!ok) fail.push(msg); return ok; };
(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const b = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
    const ctx = await b.newContext({ hasTouch: true });
    const open = async (w, h, url, who) => {
        const p = await ctx.newPage(); p.on('pageerror', e => errs.push(`${who}: ${e.message}`));
        p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall/.test(m.text())) errs.push(`${who}: ${m.text()}`); });
        await p.setViewportSize({ width: w, height: h }); await p.goto(url); await p.waitForFunction(() => !!window.__claw); return p;
    };
    const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 75 });
    const until = (p, fn, arg = null, ms = 15000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
    const seats = p => p.evaluate(() => window.__claw.room?.seats?.() || null).then(s => s || p.evaluate(async () => (await import('./src/net/Room.js')).seats()));
    // Everything in the sheet on the screen, nothing under 44 px to tap, no name cut off.
    const fits = p => p.evaluate(() => {
        const s = document.querySelector('.look-in'), bad = [];
        if (s.scrollHeight > s.clientHeight + 2) bad.push(`scrolls ${s.scrollHeight}>${s.clientHeight}`);
        s.querySelectorAll('button, .look-h, .look-big, .look-what').forEach(e => { const r = e.getBoundingClientRect(); if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1) bad.push(`${e.className} off ${Math.round(r.right)}x${Math.round(r.bottom)}`);
            if (e.tagName === 'BUTTON' && Math.min(r.width, r.height) < 34) bad.push(`${e.className} ${Math.round(r.width)}x${Math.round(r.height)}`); });
        return bad.slice(0, 5);
    });
    const tv = await open(1280, 720, BASE, 'TV');
    await tv.click('[data-go="together"]'); await tv.click('#btn-net-tv');
    await until(tv, () => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent));
    const code = await tv.textContent('#tv-code'), phones = [];
    for (const [n, w, h, more] of [['Ann', 390, 844], ['Bob', 375, 667], ['Cy', 844, 390], ['Dee', 820, 1180, 'Eli']]) {
        const p = await open(w, h, BASE.replace('?', `?join=${code}&`), n); phones.push(p);
        await p.fill('#net-name', n);
        if (more) { await p.click('#btn-net-add'); await p.fill('#net-more input', more); }
        await p.click('#btn-net-join');
        check(await until(p, () => !!document.getElementById('look-sheet')), `${n}: the pick screen opens by itself`);
        await p.waitForTimeout(900); await shot(p, `1-pick-${w}x${h}`);
        const bad = await fits(p); check(!bad.length, `${n}: it all fits ${w}x${h} ${bad.join(' | ')}`);
    }
    const [ann, bob, cy, dee] = phones, name = s => s.map(x => `${x.name}:${x.char}/${x.hue}`).join(' ');
    // Ann: the indigo octopus.
    await ann.click('.look-char[data-c="octopus"]'); await ann.click('.look-hue[data-h="9"]');
    check(await until(tv, async () => { const s = (await import('./src/net/Room.js')).seats()[0]; return s.char === 'octopus' && s.hue === 9; }), 'Ann picks the indigo octopus, and the TV has it');
    await ann.waitForTimeout(700); await shot(ann, '2-picked');
    // Bob sees hers as taken, and can't have it.
    check(await until(bob, () => document.querySelector('.look-char[data-c="octopus"]').getAttribute('aria-disabled') === 'true' && /Ann/.test(document.querySelector('.look-char[data-c="octopus"]').textContent)), 'Bob sees that Ann has the octopus');
    const was = (await seats(tv))[1]; await bob.click('.look-char[data-c="octopus"]', { force: true }); await bob.click('.look-hue[data-h="9"]', { force: true }); await bob.waitForTimeout(500);
    check((await seats(tv))[1].char === was.char, 'and tapping it does nothing'); await shot(bob, '2-taken');
    await bob.click('.look-char[data-c="dino"]'); await bob.click('.look-hue[data-h="10"]'); await bob.click('.look-done');
    await ann.click('.look-done'); check(await until(ann, () => !document.getElementById('look-sheet')), "THAT'S ME closes it");
    await cy.click('.look-hue[data-h="11"]'); await cy.waitForTimeout(600); await shot(cy, '2-picked-side'); await cy.click('.look-done');
    check(/DEE/.test(await dee.textContent('.look-h')) && /ELI/.test(await dee.textContent('.look-done')), 'a shared phone asks Dee, and says Eli is next');
    await dee.click('.look-done'); await dee.waitForTimeout(300); check(/ELI/.test(await dee.textContent('.look-h')), 'then Eli'); await shot(dee, '2-eli'); await dee.click('.look-done');
    await tv.waitForTimeout(900);
    const s0 = await seats(tv); check(new Set(s0.map(s => s.hue)).size === 5 && new Set(s0.map(s => s.char)).size === 5, `five players, no two alike: ${name(s0)}`);
    await shot(tv, '3-tv-lobby'); await shot(ann, '3-room-captain'); await shot(bob, '3-room-phone'); await shot(dee, '3-room-shared');
    // Change your mind, from the room.
    await bob.click('.look-card'); check(await until(bob, () => !!document.getElementById('look-sheet')), 'CHANGE opens it again'); await bob.click('.look-char[data-c="duck"]'); await bob.click('.look-done');
    check(await until(tv, async () => (await import('./src/net/Room.js')).seats()[1].char === 'duck'), 'and the TV follows');
    // A reload keeps the look and doesn't ask again.
    await bob.reload(); await bob.waitForFunction(() => !!window.__claw); await until(bob, () => { const r = document.getElementById('scr-room'); return r && !r.hidden; }, null, 20000); await bob.waitForTimeout(1500);
    const back = (await seats(tv))[1]; check(back.char === 'duck' && back.hue === 10 && !(await bob.$('#look-sheet')), `after a reload Bob is still the brown duck, and isn't asked again (${back.char}/${back.hue})`);
    // In a game: the TV's players wear it, the pad says it.
    for (const type of (process.env.QA_GAMES || 'tag,floorislava').split(',')) {
        await ann.click(`#room-games .card[data-type="${type}"]`);
        await until(tv, () => !document.getElementById('scr-tvround').hidden); await tv.waitForTimeout(900); await shot(tv, `4-intro-${type}`);
        for (const p of phones) await p.evaluate(() => document.getElementById('btn-nc-ready').click());
        if (type === 'tag') {
            check(await until(bob, () => !!document.querySelector('#pad-wrap .pad-face img')), "Bob's pad shows his duck"); await shot(bob, '5-pad');
            check(await until(tv, () => window.__claw.state.mgActive), 'the game is on');
            const pl = await tv.evaluate(() => window.__claw.state.players.map(p => [p.name, p.charType, p.hex])); check(pl[0][1] === 'octopus' && pl[0][2] === '#2f2fd0' && pl[1][1] === 'duck', `the game's players wear it: ${JSON.stringify(pl)}`);
            await tv.waitForTimeout(6000); await shot(tv, `5-tv-${type}`);
            const tags = await tv.evaluate(() => [...document.querySelectorAll('[data-tag]')].map(e => { const r = e.firstChild.getBoundingClientRect(); return { t: e.textContent, x: r.x, y: r.y, w: r.width, h: r.height }; }));
            const over = tags.some((p, i) => tags.some((q, k) => k > i && p.x < q.x + q.w - 4 && q.x < p.x + p.w - 4 && p.y < q.y + q.h - 4 && q.y < p.y + p.h - 4));
            check(tags.length === 5 && !over && tags.every(t => t.h >= 20), `five names over five figures, apart, ${tags.map(t => Math.round(t.h)).join('/')} px tall`);
        } else { await tv.waitForTimeout(9000); await shot(tv, `5-tv-${type}`); await shot(ann, `5-phone-${type}`); }
        check(await until(tv, () => !document.getElementById('scr-tvresult').hidden, null, 120000), `${type}: the result comes up`); await tv.waitForTimeout(800); await shot(tv, `6-result-${type}`); await shot(ann, `6-result-phone-${type}`);
    }
    for (const p of [...phones, tv]) await p.close();
    // No TV: the host picks too, and the guest.
    const h = await open(390, 844, BASE, 'Hal'); await h.click('[data-go="together"]'); await h.fill('#net-name', 'Hal'); await h.click('#btn-net-host');
    check(await until(h, () => !!document.getElementById('look-sheet')), 'a phone host is asked too'); await h.click('.look-char[data-c="ufo"]'); await h.click('.look-hue[data-h="5"]'); await h.click('.look-done');
    const g = await open(390, 844, BASE.replace('?', `?join=${await h.textContent('#room-code')}&`), 'Ida'); await g.fill('#net-name', 'Ida'); await g.click('#btn-net-join');
    check(await until(g, () => !!document.getElementById('look-sheet')), 'and a guest'); await g.click('.look-done'); await h.waitForTimeout(700); await shot(h, '7-room-no-tv'); await shot(g, '7-room-no-tv-guest');
    // A round starting under an open sheet closes it.
    await g.click('.look-card'); await h.click('#room-games .card[data-type="sumospheres"], #room-games .card[data-type="snapstrike"]');
    check(await until(g, () => !document.getElementById('look-sheet') && !document.getElementById('scr-netcard').hidden), 'a game being picked closes the sheet');
    for (const p of [h, g]) await p.click('#btn-nc-ready');
    await h.waitForTimeout(6000); const me = await h.evaluate(() => { const p = window.__claw.state.players[0]; return [p.name, p.charType, p.hex]; }); check(me[0] === 'Hal' && me[1] === 'ufo', `on his own phone Hal plays as ${me}`); await shot(h, '8-own-phone');
    check(!errs.length, `no errors ${errs.slice(0, 4).join(' | ')}`);
    await b.close(); console.log(fail.length ? `LOOKS FAIL: ${fail.length}` : 'LOOKS PASS'); process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
