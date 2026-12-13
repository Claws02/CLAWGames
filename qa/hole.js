// ============================================================
// LITTLE BIG CITY — the hole game (src/games/hole/, src/games/HoleCity.js).
//   1. The engine: the same seed gives the same city, a hole that moves eats and
//      grows, a bigger hole swallows a smaller one, a bot hole hunts on its own.
//   2. The SOLO card: listed, plays a round, the end card, the best is kept.
//   3. Two on one phone against a bot: the split screen (top half turned round),
//      the round ends with a winner and returns to the arcade.
//   4. Play Together: two phones, the same seed, the same city; each reports a score.
//
// usage: node qa/hole.js        (static server on :8140)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8140/index.html';
const SHOTS = process.env.QA_SHOTS || '';

(async () => {
    const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => fs.existsSync(p));
    const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio'] });
    const errs = [], fail = [];
    const ok = (c, msg) => { console.log(`${c ? 'OK  ' : 'FAIL'} ${msg}`); if (!c) fail.push(msg); };
    const open = async () => {
        const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
        p.on('pageerror', e => errs.push(e.message));
        await p.goto(BASE); await p.waitForFunction(() => !!window.__claw);
        return p;
    };
    const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/hole-${name}.png` }); };
    const page = await open();

    // ── 1. Engine ──
    const eng = await page.evaluate(() => import('/src/games/hole/City.js').then(C => {
        const a = C.createCity({ seed: 77 }), b = C.createCity({ seed: 77 }), c = C.createCity({ seed: 78 });
        const sig = w => { C.step(w, 1 / 60, []); return [...w.tiles.values()].flat().slice(0, 40).map(o => `${o.kind}${Math.round(o.x)},${Math.round(o.y)}`).join('|'); };
        const same = sig(a) === sig(b), differ = sig(a) !== sig(c);
        // Drive right for 20 s: a moving hole eats and grows.
        const w = C.createCity({ seed: 5, rival: false });
        for (let i = 0; i < 1200; i++) C.step(w, 1 / 60, [{ dx: Math.cos(i / 200), dy: Math.sin(i / 260) }]);
        const p = w.players[0];
        // Hole eats hole: B is 30% bigger and sits on A.
        const v = C.createCity({ seed: 9, rival: false, players: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] });
        v.players[1].r = v.players[0].r * 1.3; v.players[1].x = v.players[0].x; v.players[1].y = v.players[0].y;
        v.t = C.GRACE;   // past the start, when holes can't eat each other
        C.step(v, 1 / 60, []);
        const ko = v.events.find(e => e.type === 'ko');
        // A bot hole on its own for 20 s.
        const bw = C.createCity({ seed: 11, rival: false });
        for (let i = 0; i < 1200; i++) C.step(bw, 1 / 60, [C.botInput(bw, 0, 0.8)]);
        // The rival turns up.
        const rw = C.createCity({ seed: 12 });
        for (let i = 0; i < 400; i++) C.step(rw, 1 / 60, []);
        return { same, differ, eaten: p.score, size: C.sizeOf(p), ko: !!ko && ko.p === 1 && ko.victim === 0, respawn: v.players[0].respawn > 0,
                 bot: bw.players[0].score, botSize: C.sizeOf(bw.players[0]), rival: !!rw.rival };
    }));
    ok(eng.same && eng.differ, 'the same seed builds the same city, another seed a different one');
    ok(eng.eaten > 10 && eng.size > 1.15, `a hole driven round for 20 s eats (${eng.eaten}) and grows (${eng.size.toFixed(2)}×)`);
    ok(eng.ko && eng.respawn, 'a hole 30% bigger swallows the other, which comes back after a moment');
    ok(eng.bot > 10, `a bot hole hunts on its own (${eng.bot} eaten, ${eng.botSize.toFixed(2)}×)`);
    ok(eng.rival, 'the Crimson Rival turns up');

    // ── 2. SOLO card ──
    await page.evaluate(() => window.__claw.show('home'));
    await page.click('[data-go="solo"]'); await page.waitForSelector('#scr-solo:not([hidden])');
    const card = await page.$('#solo-list [data-game="hole"]');
    ok(!!card, 'SOLO lists Little Big City');
    await page.$eval('#solo-list [data-game="hole"]', e => e.scrollIntoView({ block: 'center' }));
    await page.click('#solo-list [data-game="hole"]'); await page.click('#pv-play');
    await page.waitForSelector('.hc-wrap .hc-go');
    ok(await page.$$eval('.hc-wrap .hc-mis', m => m.length) === 3, 'City Hall shows three missions before the first round');
    await shot(page, 'solo-start');
    await page.click('.hc-wrap .hc-go');
    await page.waitForFunction(() => !!window.__holePlay);
    // Drag a thumbstick for 3 s.
    const box = await page.$eval('.hc-wrap canvas', c => { const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.7 }; });
    await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 40, box.y - 20, { steps: 4 });
    await page.waitForTimeout(3000);
    await shot(page, 'solo-play');
    const moved = await page.evaluate(() => { const p = window.__holePlay.world.players[0]; return Math.hypot(p.x, p.y); });
    await page.mouse.up();
    ok(moved > 200, `the thumbstick moves the hole (${Math.round(moved)} px from the start)`);
    await page.evaluate(() => window.__holePlay.endNow());
    await page.waitForSelector('.hc-wrap .hc-over');
    const endText = await page.$eval('.hc-wrap .hc-over', e => e.textContent);
    await shot(page, 'solo-end');
    ok(/grew to/.test(endText) && /Best:/.test(endText), `the end card shows the size and the best ("${endText.replace(/\s+/g, ' ').slice(0, 60)}…")`);
    const best = await page.evaluate(() => import('/src/games/hole/HubGame.js').then(m => m.bestText()));
    ok(/best \d/.test(best), `the SOLO card's line: "${best}"`);
    await page.click('#scr-sologame [data-back]');
    await page.waitForTimeout(300);
    ok(!(await page.$('.hc-wrap')), 'leaving the game takes it off the screen');

    // ── 3. Two on one phone, P2 a bot ──
    const listed = await page.evaluate(async () => (await import('/src/arcade/Catalog.js')).eligible(2).includes('holecity'));
    ok(listed, 'the arcade lists Little Big City at 2 seats');
    await page.evaluate(() => { const c = window.__claw; c.seats.count = 2; c.seats.bots = [false, true]; c.show('grid'); c.play('holecity'); });
    let started = false;
    for (let i = 0; i < 40 && !started; i++) {
        started = await page.evaluate(() => {
            for (const id of ['btn-mg-intro-next', 'btn-mg-launch', 'mg-ready-1', 'mg-ready-2']) {
                const b = document.getElementById(id);
                if (b && b.offsetParent) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            }
            return !!window.__holePlay;
        });
        if (!started) await page.waitForTimeout(400);
    }
    ok(started, 'the round starts');
    await page.waitForTimeout(4000);
    await shot(page, 'split');
    const two = await page.evaluate(() => import('/src/games/HoleCity.js').then(m => m.debugState()));
    ok(two && two.players.length === 2 && two.players[1].score > 0, `two holes, and the bot is eating (${two && two.players[1].score})`);
    await page.evaluate(() => window.__holePlay.endNow());
    let back = false;
    for (let i = 0; i < 40 && !back; i++) {
        await page.waitForTimeout(500);
        back = await page.evaluate(() => {
            const fire = id => { const b = document.getElementById(id); if (b && b.offsetParent) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); };
            ['btn-mg-continue', 'btn-mg-done', 'btn-mg-next'].forEach(fire);
            return !window.__claw.state.mgActive;
        });
    }
    ok(back, 'the round ends and the arcade takes over');

    // ── 4. Play Together: two phones, one seed ──
    const a = await open(), b = await open();
    const go = p => p.evaluate(() => import('/src/claw-core/minigames/SoloArena.js').then(S => {
        window.__score = null; document.getElementById('arcade').hidden = true;
        S.play('holecity', 4242, sc => { window.__score = sc; }, 90000);
    }));
    await go(a); await go(b);
    await a.waitForFunction(() => !!window.__holePlay); await b.waitForFunction(() => !!window.__holePlay);
    await a.waitForTimeout(500);
    const city = p => p.evaluate(() => [...window.__holePlay.world.tiles.values()].flat().slice(0, 30).map(o => `${o.kind}${Math.round(o.x)}`).join('|'));
    ok(await city(a) === await city(b), 'both phones are in the same city');
    await shot(a, 'online');
    ok(await a.evaluate(() => window.__holePlay.world.players.length === 1), 'one hole on each phone');
    await a.evaluate(() => window.__holePlay.endNow()); await b.evaluate(() => window.__holePlay.endNow());
    await a.waitForFunction(() => window.__score !== null, null, { timeout: 10000 });
    await b.waitForFunction(() => window.__score !== null, null, { timeout: 10000 });
    const sa = await a.evaluate(() => window.__score), sb = await b.evaluate(() => window.__score);
    ok(sa >= 100 && sb >= 100, `each phone reports its size × 100 (${sa}, ${sb})`);

    ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    console.log(fail.length ? `\n${fail.length} FAIL` : '\nHOLE PASS');
    process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
