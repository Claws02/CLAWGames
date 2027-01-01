// ============================================================
// CAPTAIN — an iPad as the big screen, a captain's phone and a full room, over
// the loopback transport (?net=local). Everything the captain can do, done by
// tapping their phone; nothing is ever tapped on the iPad. Then the captain's
// phone goes dark mid-night, and a phone hosts a room with no big screen.
//
// usage: node qa/captain.js   (static server on :8140; pictures in out/captain)
// ============================================================
const fs = require('fs');
const { chromium } = require('playwright');
const HOME = process.env.QA_BASE || 'http://127.0.0.1:8140/index.html', BASE = HOME + '?net=local', OUT = process.env.QA_OUT || 'out/captain';
const NAMES = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Maximilian'];
const fail = [], errs = [];
const check = (ok, msg) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`); if (!ok) fail.push(msg); return ok; };

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const args = ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'];
    const b = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }));   // Chrome plays H.264; the test Chromium doesn't
    const ctx = await b.newContext({ hasTouch: true });
    const open = async (w, h, url, who) => {
        const p = await ctx.newPage(); p.who = who;
        p.on('pageerror', e => errs.push(`${who}: ${e.message}`));
        p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(`${who}: ${m.text()}`); });
        await p.setViewportSize({ width: w, height: h });
        await p.goto(url); await p.waitForFunction(() => !!window.__claw);
        return p;
    };
    const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 72 });
    const until = (p, fn, arg = null, ms = 30000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
    const screen = p => p.evaluate(() => [...document.querySelectorAll('.screen')].find(s => !s.hidden)?.dataset.screen);
    const on = (p, name, ms) => until(p, n => { const s = document.getElementById('scr-' + n); return !!s && !s.hidden; }, name, ms);
    const txt = (p, sel) => p.evaluate(s => document.querySelector(s)?.textContent || '', sel);
    const ready = ps => Promise.all(ps.map(p => p.evaluate(() => { const r = document.getElementById('btn-nc-ready'); if (r && !r.hidden && !r.disabled && !document.getElementById('scr-netcard').hidden) r.click(); })));
    const atIs = (tv, at, ms) => until(tv, a => window.__tvh.at() === a, at, ms);   // (a promise would count as true)
    // Is anything in this screen cut off or off the edge? (the iPad never scrolls)
    const cut = (p, scr) => p.evaluate(id => {
        const r = document.getElementById(id), W = innerWidth, H = innerHeight, bad = [];
        r.querySelectorAll('*').forEach(el => {
            if (el.closest('svg') || el.closest('[hidden]') || !el.getClientRects().length) return;
            const q = el.getBoundingClientRect();
            if (q.width && (q.right > W + 1 || q.bottom > H + 1 || q.left < -1 || q.top < -1)) bad.push(`${el.className || el.tagName}@${Math.round(q.right)}x${Math.round(q.bottom)}`);
            if (el.children.length === 0 && el.scrollHeight > el.clientHeight + 6 && el.clientHeight && getComputedStyle(el).overflow === 'hidden') bad.push(`clipped ${el.className}`);
        });
        return bad.slice(0, 6);
    }, scr);

    // ---- an iPad opens the room, twelve phones join ----
    const tv = await open(1180, 820, BASE, 'iPad');
    await tv.evaluate(async () => { window.__tvh = await import('/src/arcade/TvHost.js'); });
    await tv.click('[data-go="together"]'); await shot(tv, '00-together-ipad');
    await tv.click('#btn-net-tv');
    await until(tv, () => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent));
    const code = await txt(tv, '#tv-code'), phones = [];
    await shot(tv, '01-empty-ipad');
    for (const n of NAMES) {
        const p = await open(390, 844, BASE.replace('?net=local', `?join=${code}&net=local`), n);
        if (!phones.length) { await p.waitForTimeout(600); await shot(p, '01-join-phone'); }
        await p.fill('#net-name', n); await p.click('#btn-net-join'); phones.push(p);
        if (phones.length === 1) { check(await until(p, () => document.getElementById('cap-note')?.textContent.includes('One more')), 'the first phone in is the captain, and is told one more is needed'); await p.waitForTimeout(600); await shot(p, '01-alone-captain'); }
    }
    const [ann, bob, cy] = phones;
    check(await until(tv, () => document.querySelectorAll('#tv-seats .st-row').length === 12), 'twelve phones are in');
    check(await until(ann, () => document.querySelectorAll('#room-games .card').length > 40), `the captain can pick from ${await ann.evaluate(() => document.querySelectorAll('#room-games .card').length)} games`);
    check(!await bob.isVisible('#cap-panel') && await bob.isVisible('#btn-room-hat'), 'nobody else has the controls; they can ask');
    await tv.waitForTimeout(1200);
    await shot(tv, '02-lobby-ipad'); await shot(ann, '02-lobby-captain'); await shot(bob, '02-lobby-phone');
    const c0 = await cut(tv, 'scr-tvroom'); check(!c0.length, `nothing is cut off on the iPad with twelve in ${c0.join(' ')}`);
    await tv.setViewportSize({ width: 820, height: 1180 }); await tv.waitForTimeout(400); await shot(tv, '02-lobby-ipad-tall');
    const c1 = await cut(tv, 'scr-tvroom'); check(!c1.length, `nor held upright ${c1.join(' ')}`);
    await tv.setViewportSize({ width: 1180, height: 820 });
    const btns = await tv.evaluate(() => [...document.querySelectorAll('.tv-screen button')].filter(x => !x.matches('.back')).map(x => x.id));
    check(!btns.length, `the iPad has no buttons to run the room ${btns.join(' ')}`);

    // ---- the captain's phone is the only one the iPad listens to ----
    await bob.evaluate(async () => (await import('/src/net/Room.js')).command('game', 'tag'));
    await bob.waitForTimeout(700);
    check(await screen(tv) === 'tvroom', 'another phone asking for a game changes nothing');

    // ---- pick a game: one tap, and the film is up ----
    await ann.click('#room-games .card[data-type="tag"]');
    check(await on(tv, 'tvround', 8000), 'one tap on the captain\'s phone puts the game up on the iPad');
    check(await on(cy, 'netcard', 8000), 'and on every phone');
    await tv.waitForTimeout(1500);
    const film = await tv.evaluate(() => { const v = document.querySelector('#tvr-intro video'); return { v: !!v, playing: !!v && !v.paused && v.readyState > 1, t: v?.currentTime || 0, muted: v?.muted, inline: v?.playsInline, still: !!document.querySelector('#tvr-intro .in-still'), loads: performance.getEntriesByType('resource').filter(r => /assets\/films\/.*mp4/.test(r.name)).length }; });
    check(film.still || process.env.NO_FILMS, 'the film (or its still) is on the iPad'); check((film.v && film.muted && film.inline && film.loads <= 1) || process.env.NO_FILMS, `a muted, inline film, and only the one ${JSON.stringify(film)}`);
    check(await tv.evaluate(() => document.querySelectorAll('#tvr-intro .ht-do li').length > 0 && !!document.querySelector('#tvr-intro .in-what').textContent && !!document.querySelector('#tvr-intro .in-win').textContent), 'with what it is, how you win and the controls');
    check(await ann.isVisible('#nc-captain') && !await bob.isVisible('#nc-captain'), 'only the captain can start it or pick another');
    await ready(phones.slice(1, 6)); await tv.waitForTimeout(700);
    await shot(tv, '03-intro-ipad'); await shot(ann, '03-intro-captain'); await shot(bob, '03-intro-phone');
    check(await tv.evaluate(() => { const w = document.querySelector('#tvr-intro .in-words'); return w.scrollHeight <= w.clientHeight + 2; }), 'the words all show');
    const c2 = await cut(tv, 'scr-tvround'); check(!c2.length, `nothing is cut off on the card ${c2.join(' ')}`);
    await tv.setViewportSize({ width: 820, height: 1180 }); await tv.waitForTimeout(300); await shot(tv, '03-intro-ipad-tall');
    const c3 = await cut(tv, 'scr-tvround'); check(!c3.length, `nor upright ${c3.join(' ')}`); await tv.setViewportSize({ width: 1180, height: 820 });

    // Every game's card, on every size of big screen: nothing cut off.
    const tight = [];
    for (const [w, h] of [[1180, 820], [820, 1180], [1024, 690], [1366, 950], [1280, 720], [1920, 1080]]) {
        await tv.setViewportSize({ width: w, height: h });
        tight.push(...await tv.evaluate(async size => {
            const [I, H, F] = await Promise.all(['Intro', 'HowTo', 'Films'].map(f => import(`/src/arcade/${f}.js`))), host = document.getElementById('tvr-intro'), bad = [];
            for (const id of Object.keys(H.GAMES)) for (const phones of [false, true]) {
                I.paint(host, id, { phones, big: true, who: phones ? '' : 'Maximilian, Christopher, Alexandra and Bernadette play this one. Everyone else watches.' }); I.stop();
                const x = host.querySelector('.in-words'), t = host.querySelector('.in-title'), r = x.getBoundingClientRect(), f = host.querySelector('.in-film')?.getBoundingClientRect();
                I.fit();
                if (x.scrollHeight > x.clientHeight + 2 || t.scrollWidth > t.clientWidth + 2 || r.bottom > document.getElementById('tvr-status').getBoundingClientRect().top + 1 || (f && f.bottom > document.getElementById('tvr-status').getBoundingClientRect().top + 1) || parseFloat(getComputedStyle(x.querySelector('.in-what')).fontSize) < size * 0.018) bad.push(`${id}@${innerWidth}x${innerHeight} k=${x.style.getPropertyValue('--k')}`);
            }
            return bad;
        }, h));
    }
    check(!tight.length, `every game's card fits on six sizes of screen ${tight.length} ${tight.slice(0, 8).join(' ')}`);
    await tv.setViewportSize({ width: 1180, height: 820 });

    // ---- pick another instead ----
    await ann.click('#btn-nc-skip');
    check(await on(tv, 'tvroom', 8000) && await on(bob, 'room', 8000), 'PICK ANOTHER goes back to choosing, everywhere');
    await ann.click('#room-games .card[data-type="tag"]'); await on(ann, 'netcard', 8000);
    await ready(phones);
    check(await atIs(tv, 'play', 15000) && await until(bob, () => !!document.querySelector('.pad.ready'), null, 15000), 'everybody ready: it starts by itself, with the pads up and no second READY');
    // Bob's thumb is down from 3-2-1 on, and stays down, as real ones do.
    const thumb = (k, x, y) => bob.evaluate(([k, x, y]) => { const el = document.querySelector('.pad'), r = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: 9, clientX: r.left + r.width * x, clientY: r.top + r.height * y })); }, [k, x, y]);
    const tag = () => tv.evaluate(async () => { const s = (await import('/src/claw-core/minigames/TagYoureIt.js'))._debugState(); return { phase: s.phase, clock: s.clock, at: [s.figs[1].x, s.figs[1].z] }; }).catch(() => ({ clock: 0, at: [0, 0] }));
    check(await until(tv, () => document.body.classList.contains('tv-live'), null, 15000), 'the game is on the iPad');
    await until(tv, () => !!document.querySelector('.mg-seat-tile.ready'), null, 15000); await thumb('pointerdown', 0.5, 0.5); await thumb('pointermove', 0.5, 0.55);
    await until(tv, () => window.__claw.state.mgActive, null, 15000); await tv.setViewportSize({ width: 590, height: 410 }); await tv.bringToFront(); await tv.waitForTimeout(1500); const from = await tag(); let to = from;
    // By the game's own clock: thirteen pages on one machine draw slowly (and a small screen faster).
    for (let i = 0; i < 120 && !(to.clock > 1.2); i++) { await thumb('pointermove', 0.5 + 0.3 * Math.cos(i / 4), 0.5 + 0.2 * Math.sin(i / 4)); await tv.waitForTimeout(500); to = await tag(); }
    check(to.clock > 0 && Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1]) > 0.3, `a thumb held down since 3-2-1 steers as soon as it starts (${from.at} → ${to.at}, ${to.clock} s in, ${to.phase})`);
    await tv.setViewportSize({ width: 1180, height: 820 }); await tv.waitForTimeout(1500);
    await shot(tv, '04-play-ipad'); await shot(ann, '04-play-captain'); await shot(bob, '04-play-phone');
    check(await ann.isVisible('#btn-cap') && !await bob.isVisible('#btn-cap'), 'the captain has a 👑 while it\'s on; nobody else does');
    await ann.click('#btn-cap'); await ann.waitForTimeout(300); await shot(ann, '05-sheet-captain');

    // ---- start over, then call it off ----
    await ann.click('#cap-sheet [data-op="again"]');
    check(await until(tv, () => document.body.classList.contains('tv-live'), null, 15000) && await atIs(tv, 'play', 15000), 'START IT OVER: on again, with no waiting');
    await tv.waitForTimeout(2500); await ann.click('#btn-cap'); await ann.click('#cap-sheet [data-op="skip"]');
    check(await on(tv, 'tvroom', 8000) && await on(cy, 'room', 8000) && !await cy.isVisible('#pad-wrap'), 'CALL IT OFF: back to picking, pads down, nothing scored');
    check(!(await tv.evaluate(() => document.body.classList.contains('tv-live') || getComputedStyle(document.getElementById('minigame-layer')).display !== 'none')), 'and the game is gone from the iPad');

    await tv.waitForTimeout(5000); check(await tv.evaluate(() => getComputedStyle(document.getElementById('minigame-layer')).display === 'none' && !window.__claw.state.mgActive), 'for good'); await shot(tv, '05-calledoff-ipad');

    // ---- a game on every phone, ended early ----
    await ann.click('#room-games .card[data-type="stopclock"]').catch(() => {});
    const phoneGame = await ann.evaluate(() => [...document.querySelectorAll('#room-games .card')].map(c => c.dataset.type).filter(t => ['snapstrike', 'steadyhand', 'lootcatch', 'oddoneout'].includes(t))[0]).catch(() => null);
    if (await screen(tv) === 'tvround') { await ann.click('#btn-nc-skip'); await on(ann, 'room', 8000); }
    await ann.click(`#room-games .card[data-type="${phoneGame || 'snapstrike'}"]`); await on(ann, 'netcard', 8000);
    await ready(phones.slice(0, 11)); await ann.waitForTimeout(900);
    check(/MAXIMILIAN/.test(await txt(ann, '#btn-nc-force')), `the captain sees who it's waiting for (${await txt(ann, '#btn-nc-force')})`);
    await ann.click('#btn-nc-force');
    check(await until(bob, () => document.getElementById('arcade').hidden, null, 15000), 'START NOW starts it without them');
    await ann.waitForTimeout(6000); await shot(tv, '06-phones-ipad'); await shot(ann, '06-phones-captain');
    await ann.click('#btn-cap'); await ann.click('#cap-sheet [data-op="end"]');
    check(await on(tv, 'tvresult', 15000) && await on(bob, 'netresult', 15000), 'END IT NOW scores it as it stands');
    await tv.waitForTimeout(900); await shot(tv, '07-result-ipad'); await shot(ann, '07-result-captain'); await shot(bob, '07-result-phone');
    const c4 = await cut(tv, 'scr-tvresult'); check(!c4.length, `all twelve are on the results ${c4.join(' ')}`);
    await tv.setViewportSize({ width: 820, height: 1180 }); await tv.waitForTimeout(300); await shot(tv, '07-result-ipad-tall'); await tv.setViewportSize({ width: 1180, height: 820 });
    check(await ann.isVisible('#btn-cap-surprise') && await ann.isVisible('#btn-cap-again'), 'the next game is one tap from the results');

    // ---- the wheel plays what it lands on ----
    await ann.click('#btn-cap-wheel'); check(await on(tv, 'wheel', 8000), 'the wheel spins on the iPad'); await tv.waitForTimeout(3000); await shot(tv, '08-wheel-ipad');
    check(await on(tv, 'tvround', 20000), 'and the game it lands on comes up by itself'); await ann.click('#btn-nc-skip'); await on(ann, 'room', 8000);

    // ---- the room: drinks, sound, the mix, final scores, a player out ----
    await ann.click('#btn-cap-room'); await ann.waitForTimeout(300); await shot(ann, '09-room-captain');
    const tap = async o => { await ann.click(`#cap-sheet [data-op="${o}"]`); await ann.waitForTimeout(500); };
    const sound = () => tv.evaluate(async () => (await import('/src/arcade/Settings.js')).soundOn()); const s0 = await sound();
    await tap('sound'); check(await sound() === !s0, 'the big screen\'s sound, from the phone');
    await tap('drink'); check(await until(tv, () => !document.querySelector('#scr-tvroom .tv-mode').hidden), 'drinking mode on, from the phone'); await tap('drink');
    await ann.click('#cap-sheet [data-preset="brain"]'); await ann.waitForTimeout(600);
    check(await ann.evaluate(() => document.querySelector('#cap-sheet .mix-preset.sel')?.dataset.preset === 'brain'), 'which games come up, from the phone'); await ann.click('#cap-sheet [data-preset="everything"]');
    await ann.click('#cap-sheet .cap-person:last-child [data-op="remove"]'); await ann.click('.confirm-yes');
    check(await until(tv, () => document.querySelectorAll('#tv-seats .st-row').length === 11), 'a player taken out, from the phone');
    await tap('final'); check(await until(tv, () => !document.getElementById('scr-tvresult').hidden && /CHAMP|CROWN/.test(document.getElementById('tvx-title').textContent)), 'the final scores, from the phone'); await tv.waitForTimeout(500); await shot(tv, '10-final-ipad');

    // ---- somebody else wants a go ----
    await bob.click('#btn-room-hat').catch(() => {});
    if (await until(ann, () => !document.getElementById('cap-ask').hidden, null, 8000)) { await shot(ann, '11-ask-captain'); await ann.click('#cap-ask [data-hat="yes"]'); }
    check(await until(bob, () => !!document.querySelector('#cap-panel:not([hidden])'), null, 8000) && await until(ann, () => !document.querySelector('#cap-panel:not([hidden])')), 'the captain hands it over, and the controls move');
    // ---- the captain's phone dies mid-game: the room isn't stuck ----
    await bob.click('#room-games .card[data-type="tag"]'); await on(cy, 'netcard', 8000); await bob.close();
    const stand = await until(ann, () => !document.getElementById('nc-captain').hidden, null, 30000);
    check(stand, 'the captain\'s phone dies on the card: somebody else gets the controls'); if (stand) { await ann.click('#btn-nc-skip'); check(await on(tv, 'tvroom', 8000), 'and can carry on'); }
    const bob2 = await open(390, 844, BASE.replace('?net=local', `?join=${code}&net=local`), 'Bob'); await bob2.fill('#net-name', 'Bob'); await bob2.click('#btn-net-join');
    check(await until(bob2, () => !!document.querySelector('#cap-panel:not([hidden])'), null, 20000), 'back again, they\'re the captain again');

    // ---- closing it ----
    await bob2.click('#btn-cap-room'); await bob2.click('#cap-sheet [data-op="close"]'); await bob2.click('.confirm-yes');
    check(await on(tv, 'home', 8000) && await on(cy, 'home', 8000), 'the captain closes the room for everyone');

    // ---- no big screen: the phone that hosts is the captain ----
    await ann.click('[data-go="together"]'); await shot(ann, '12-together-phone'); await ann.click('#btn-net-host'); await until(ann, old => { const c = document.getElementById('room-code').textContent; return /^[A-Z0-9]{4}$/.test(c) && c !== old; }, code);
    const code2 = await txt(ann, '#room-code'); await shot(ann, '12-host-alone');
    for (const p of [cy, phones[3]]) { await p.click('[data-go="together"]'); await p.fill('#net-code', code2); await p.click('#btn-net-join'); }
    check(await until(ann, () => document.querySelectorAll('#room-seats .st-row').length === 3 && !!document.querySelector('.cap-main:not([hidden])')), 'no big screen: the phone that hosts has the same controls'); await ann.waitForTimeout(800); await shot(ann, '13-host-phone');
    await ann.click('#room-games .card[data-type="snapstrike"]'); await on(cy, 'netcard'); await cy.waitForTimeout(1200); await shot(cy, '14-intro-noscreen'); await shot(ann, '14-intro-host');
    check(await cy.evaluate(() => !!document.querySelector('#nc-intro .in-film')) || process.env.NO_FILMS, 'and the film is on each phone');
    await ready([ann, cy, phones[3]]); await until(cy, () => document.getElementById('arcade').hidden); await ann.waitForTimeout(2500); await ann.click('#btn-cap'); await shot(ann, '15-sheet-host'); await ann.click('#cap-sheet [data-op="skip"]');
    check(await on(ann, 'room') && await on(cy, 'room'), 'the host can call a game off');
    await ann.click('#room-games .card[data-type="snapstrike"]'); await on(cy, 'netcard'); await ready([ann, cy, phones[3]]); await until(cy, () => document.getElementById('arcade').hidden); await ann.waitForTimeout(2500); await ann.click('#btn-cap'); await ann.click('#cap-sheet [data-op="end"]');
    check(await on(cy, 'netresult') && await until(ann, () => !!document.querySelector('#scr-netresult #cap-panel:not([hidden])')), 'or end it, and pick the next one from the results'); await ann.waitForTimeout(500); await shot(ann, '16-result-host'); await shot(cy, '16-result-guest');

    check(!errs.length, `no errors on any screen ${errs.slice(0, 5).join(' | ')}`);
    console.log(fail.length ? `\nCAPTAIN FAIL: ${fail.length}` : '\nCAPTAIN PASS');
    await b.close(); process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error('CAPTAIN CRASH', e.message, errs.slice(0, 5)); process.exit(1); });
