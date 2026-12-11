// ============================================================
// PARKOUR — Playroom Parkour (src/games/parkour/), headless, in the real app.
//   1. SOLO lists it; its card opens the Toy Box (the hub, four floors), full screen; the hero is drawn
//      from a sheet of poses (your own character, rigged), and it really changes pose
//   2. the real buttons: ▶ walks, JUMP jumps; door 2 is locked at first;
//      ▲ GO at door 1 starts the course; ✕ in a course goes back to the Toy Box at that door
//   3. every course, played by the checker's ★★★ route: the hero cheers, then COURSE CLEAR with ★★★,
//      BACK TO THE TOY BOX lands at that course's door and opens the next one
//   3b. BONUS: the 🌿 button jumps to the gold door (and reads 🧩 PUZZLES there), ▲ opens the Swing Room,
//      all ten bonus courses on their ★★★ routes, ↩ goes back to the latest course's door, ✕ out
//   3b2. THE JUNGLE: the green door at the end of the Swing Room opens the Jungle, all its rope courses on their
//      ★★★ routes, counted on their own, ✕ back out to that door
//   3c. PUZZLES: 🧩 at the gold door jumps to the purple door (↩ 20 there), ▲ opens the Puzzle Wing, all six
//      puzzle courses on their ★★★ routes, counted on their own, ✕ out to the purple door
//   4. progress survives a reload (the card shows 20/20 · 60★); ✕ in the Toy Box leaves to SOLO;
//      the jack-in-the-boxes take you up a shelf at a time to doors 5–8, 9–12, 13–16 and 17–20
//   no page errors throughout. The course checker is separate:
//   node src/games/parkour/tools/check.mjs (+ tests/physics.test.mjs).
//
// usage: node qa/parkour.js        (static server on :8140)
// ============================================================
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8140/index.html';

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`); if (!cond) failed++; };

(async () => {
    const exe = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => fs.existsSync(p));
    const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--mute-audio'] });
    const page = await browser.newPage({ viewport: { width: 412, height: 892 }, hasTouch: true });
    const errs = [];
    page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
    await page.addInitScript(() => { if (!sessionStorage.getItem('ppk-keep')) { try { localStorage.clear(); } catch (e) {} } });
    await page.goto(BASE); await page.waitForFunction(() => !!window.__claw);
    const C = fn => page.evaluate(fn);

    // ── 1. SOLO card → the Toy Box ──
    const openGame = async () => {
        await page.evaluate(() => window.__claw.show('home'));
        await page.click('[data-go="solo"]'); await page.waitForSelector('#scr-solo:not([hidden])');
        await page.$eval('#solo-list [data-game="parkour"]', e => e.scrollIntoView({ block: 'center' }));
        const sub = await page.$eval('#solo-list [data-game="parkour"] .cs', e => e.textContent);
        await page.click('#solo-list [data-game="parkour"]'); await page.click('#pv-play');
        await page.waitForFunction(() => window.__ppkCampaign?.scene === 'hub', null, { timeout: 10000 });
        await page.waitForTimeout(300);
        return sub;
    };
    const sub0 = await openGame();
    ok(sub0 === 'not played yet', `SOLO lists Playroom Parkour ("${sub0}")`);
    const hub = await C(() => ({ full: !!document.querySelector('.ppk-full .ppk canvas'), doors: window.__ppkCampaign.game.world.L.dev.portal.length, hero: !!document.querySelector('.ppk') }));
    ok(hub.full && hub.doors === 23, `the Toy Box opens full screen with ${hub.doors} doors`);
    // The doors follow the way you walk: left to right on the floor, the third shelf and the top shelf, right to
    // left on the second and fourth (the jacks drop you off at the right there).
    const order = await C(() => {
        const ps = window.__ppkCampaign.game.world.L.dev.portal.filter(p => p.to !== 'soon' && p.to !== 'bonus' && p.to !== 'puzzle');
        const floor = y => (y < 8 ? 5 : y < 16 ? 4 : y < 24 ? 3 : y < 32 ? 2 : 1);
        return [1, 2, 3, 4, 5].map(f => ps.filter(p => floor(p.y) === f).sort((a, b) => a.x - b.x).map(p => +p.to.slice(1)));
    });
    const zig = order.every((ids, i) => ids.join() === [...ids].sort((a, b) => (i % 2 ? b - a : a - b)).join());
    ok(zig, `the doors are numbered the way you walk past them (${order.map(o => o.join('→')).join(' | ')})`);
    const sheet = await C(() => { const v = window.__ppkCampaign.game; const s = v && document.querySelector('.ppk canvas') && window.__ppkCampaign.heroSheet; return s ? { w: s.canvas.width, h: s.canvas.height, run: s.count('run'), cheer: s.count('cheer') } : null; });
    ok(!!sheet && sheet.run === 8 && sheet.cheer === 4, `your character is posed from a sprite sheet (${sheet ? `${sheet.w}×${sheet.h}, run ${sheet.run} frames` : 'none'})`);
    await page.screenshot({ path: 'qa/shot-parkour-hub.png' });

    // ── 2. Real buttons ──
    const pressBtn = async (sel, ms) => {
        const b = await page.$(sel); const r = await b.boundingBox();
        await page.evaluate(([s, x, y]) => { const e = document.querySelector(s); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7, clientX: x, clientY: y })); }, [sel, r.x + r.width / 2, r.y + r.height / 2]);
        await page.waitForTimeout(ms);
        await page.evaluate(s => { const e = document.querySelector(s); e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 7 })); }, sel);
    };
    const x0 = await C(() => window.__ppkCampaign.game.world.s.p.x);
    await pressBtn('.ppk-btn:nth-child(2)', 500);   // ▶
    const x1 = await C(() => window.__ppkCampaign.game.world.s.p.x);
    ok(x1 > x0 + 1.5, `holding ▶ walks right (${x0.toFixed(1)} → ${x1.toFixed(1)})`);
    await page.evaluate(() => { window.__ppkJumped = false; const g = window.__ppkCampaign.game; const iv = setInterval(() => { if (!g.world.s.p.grounded) window.__ppkJumped = true; }, 16); setTimeout(() => clearInterval(iv), 900); });
    await pressBtn('.ppk-btn.jump', 200);
    await page.waitForTimeout(700);
    ok(await C(() => window.__ppkJumped && window.__ppkCampaign.game.world.s.p.grounded), 'JUMP jumps and you land again');
    // The pose follows what you do: standing still is idle (or a wave), running is the run cycle.
    const poseOf = () => C(() => window.__ppkCampaign.game.pose?.());
    const still = await poseOf();
    await page.evaluate(() => { const b = document.querySelectorAll('.ppk-btn')[1]; b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 9 })); });
    await page.waitForTimeout(250);
    const running = await poseOf();
    await page.evaluate(() => { const b = document.querySelectorAll('.ppk-btn')[1]; b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9 })); });
    await page.waitForTimeout(400);
    ok(['idle', 'blink', 'wave'].includes(still) && running === 'run', `the hero's pose follows what you do (still: ${still}, running: ${running})`);

    const doorAt = async to => { await page.evaluate(to => window.__ppkCampaign.toHub(to), to); await page.waitForTimeout(250); };
    await doorAt('c2');
    ok(await C(() => document.querySelector('.ppk-btn.enter').classList.contains('show')), 'standing at a door shows ▲ GO');
    await pressBtn('.ppk-btn.enter', 80); await page.waitForTimeout(250);
    ok(await C(() => window.__ppkCampaign.scene) === 'hub', 'door 2 is locked before course 1 is cleared');
    await doorAt('c1');
    await pressBtn('.ppk-btn.enter', 80); await page.waitForTimeout(300);
    ok(await C(() => window.__ppkCampaign.scene) === 'c1', '▲ GO at door 1 starts Bounce House');
    await page.waitForTimeout(700);
    await page.screenshot({ path: 'qa/shot-parkour-course.png' });
    // ↺: before any flag it starts the course again; after a flag it goes back to that flag (not a fall)
    const flagBtn = '.ppk-hud button[title="Back to the last flag"]';
    await page.evaluate(() => { window.__ppkCampaign.game.world.s.p.x += 3; });
    await page.click(flagBtn); await page.waitForTimeout(200);
    const r0 = await C(() => { const w = window.__ppkCampaign.game.world; return { x: w.s.p.x, t: w.s.t }; });
    ok(Math.abs(r0.x - 2.15) < 0.6 && r0.t < 40, `↺ before any flag starts the course again (x ${r0.x.toFixed(2)})`);
    await page.evaluate(() => { const w = window.__ppkCampaign.game.world; w.s.check = 0; w.s.checkG = 1; w.s.p.x = 40; });
    await page.waitForTimeout(150);
    await page.click(flagBtn); await page.waitForTimeout(200);
    const r1 = await C(() => { const w = window.__ppkCampaign.game.world, f = w.L.dev.flag[0]; return { x: w.s.p.x, fx: f.x + 0.15, deaths: w.s.deaths, scene: window.__ppkCampaign.scene }; });
    ok(r1.scene === 'c1' && Math.abs(r1.x - r1.fx) < 0.4 && r1.deaths === 0, `↺ after a flag goes back to it, not counted as a fall (x ${r1.x.toFixed(2)})`);
    await page.click('.ppk-hud button[title="Back to the Toy Box"]'); await page.waitForTimeout(300);
    const back = await C(() => ({ scene: window.__ppkCampaign.scene, x: window.__ppkCampaign.game.world.s.p.x }));
    ok(back.scene === 'hub' && Math.abs(back.x - 9.15) < 0.6, `✕ in a course goes back to the Toy Box at its door (x ${back.x.toFixed(2)})`);

    // ── 3. Every course, ★★★ route ──
    const courses = await page.evaluate(async () => (await import('/src/games/parkour/levels/index.js')).COURSES.map(c => ({ id: c.id, name: c.name })));
    await page.evaluate(() => { window.__ppkAutoplay = true; });
    let allGood = true;
    for (let i = 0; i < courses.length; i++) {
        const c = courses[i];
        const t0 = Date.now();
        await page.evaluate(id => window.__ppkCampaign.play(id), c.id);
        const done = await page.waitForFunction(() => window.__ppkCampaign.game?.done, null, { timeout: 90000 }).then(() => true).catch(() => false);
        await page.waitForTimeout(200);
        const cheer = await C(() => window.__ppkCampaign.game.pose?.());
        await page.waitForSelector('.ppk-card.show', { timeout: 3000 }).catch(() => {});
        const card = await C(() => ({ show: !!document.querySelector('.ppk-card.show'), stars: document.querySelector('.ppk-card .stars')?.textContent || '', text: document.querySelector('.ppk-card')?.textContent || '' }));
        const good = done && card.show && card.stars === '★★★' && cheer === 'cheer';
        ok(good, `${c.name}: the hero ${cheer === 'cheer' ? 'cheers' : `doesn't cheer (${cheer})`}, then COURSE CLEAR ${card.stars} in ${Math.round((Date.now() - t0) / 1000)}s`);
        if (i === 0) await page.screenshot({ path: 'qa/shot-parkour-clear.png' });
        await page.click('.ppk-card button.go'); await page.waitForTimeout(350);
        const at = await C(() => ({ scene: window.__ppkCampaign.scene, x: window.__ppkCampaign.game.world.s.p.x }));
        const door = await page.evaluate(id => window.__ppkCampaign.game.world.L.dev.portal.find(d => d.to === id).x, c.id);
        const next = courses[i + 1];
        const nextOpen = next ? await page.evaluate(id => window.__ppkCampaign.progress.isUnlocked(id), next.id) : true;
        const atDoor = at.scene === 'hub' && Math.abs(at.x - (door + 0.15)) < 0.2;
        ok(atDoor && nextOpen, `${c.name}: back in the Toy Box at its door${next ? `, door ${i + 2} open` : ''}`);
        allGood = allGood && good && atDoor && nextOpen;
    }
    const sum = await C(() => window.__ppkCampaign.progress.summary());
    ok(sum.done === 20 && sum.stars === 60, `every course cleared with every star (${sum.done}/20, ${sum.stars}★)`);

    // ── 3b. BONUS: the 🌿 button to the gold door, the Swing Room, every rope course, ↩ back ──
    await page.evaluate(() => window.__ppkCampaign.toHub('c20'));
    await page.waitForTimeout(300);
    const trav = () => C(() => document.querySelector('.ppk-hud .trav')?.textContent || '');
    const t0 = await trav();
    await page.click('.ppk-hud .trav'); await page.waitForTimeout(400);
    const atGold = await C(() => { const g = window.__ppkCampaign.game, d = g.world.L.dev.portal.find(p => p.to === 'bonus'); return { scene: window.__ppkCampaign.scene, dx: Math.abs(g.world.s.p.x - (d.x + 0.15)), state: 'bonus' }; });
    const t1 = await trav();
    ok(t0.includes('BONUS') && atGold.scene === 'hub' && atGold.dx < 0.2 && /PUZZLES/.test(t1), `the 🌿 BONUS button ("${t0}") jumps to the gold door; there it reads "${t1}"`);
    await page.screenshot({ path: 'qa/shot-parkour-bonus-door.png' });
    await page.click('.ppk-btn.enter'); await page.waitForTimeout(400);
    const room = await C(() => ({ scene: window.__ppkCampaign.scene, doors: window.__ppkCampaign.game.world.L.dev.portal.map(p => p.to).join() }));
    ok(room.scene === 'swing' && room.doors === 'back,b1,b2,b3,b4,b5,b6,b7,b8,b9,b10,jungle', `▲ at the gold door opens the Swing Room (${room.doors})`);
    await page.screenshot({ path: 'qa/shot-parkour-swing-room.png' });
    const bonus = await page.evaluate(async () => (await import('/src/games/parkour/levels/index.js')).BONUS.map(c => ({ id: c.id, name: c.name })));
    for (let i = 0; i < bonus.length; i++) {
        const c = bonus[i], t = Date.now();
        await page.evaluate(id => window.__ppkCampaign.play(id), c.id);
        if (i === 0) { await page.waitForTimeout(1500); await page.screenshot({ path: 'qa/shot-parkour-vine.png' }); }
        const done = await page.waitForFunction(() => window.__ppkCampaign.game?.done, null, { timeout: 90000 }).then(() => true).catch(() => false);
        await page.waitForSelector('.ppk-card.show', { timeout: 3000 }).catch(() => {});
        const stars = await C(() => document.querySelector('.ppk-card .stars')?.textContent || '');
        await page.click('.ppk-card button.go'); await page.waitForTimeout(350);
        const at = await C(() => ({ scene: window.__ppkCampaign.scene, x: window.__ppkCampaign.game.world.s.p.x }));
        const door = await page.evaluate(id => window.__ppkCampaign.game.world.L.dev.portal.find(d => d.to === id)?.x ?? -9, c.id);
        const next = bonus[i + 1], nextOpen = next ? await page.evaluate(id => window.__ppkCampaign.progress.isUnlocked(id), next.id) : true;
        ok(done && stars === '★★★' && at.scene === 'swing' && Math.abs(at.x - (door + 0.15)) < 0.2 && nextOpen, `B${i + 1} ${c.name}: COURSE CLEAR ${stars} in ${Math.round((Date.now() - t) / 1000)}s, back in the Swing Room at its door${next ? ', the next one open' : ''}`);
    }
    const bs = await C(() => window.__ppkCampaign.progress.bonusSummary()), ms = await C(() => window.__ppkCampaign.progress.summary());
    ok(bs.done === 10 && bs.stars === 30 && ms.done === 20 && ms.stars === 60, `rope courses count on their own (${bs.done}/10, ${bs.stars}★) and the main total stays ${ms.done}/20 · ${ms.stars}★`);
    // ── 3b2. THE JUNGLE: the green door at the end of the Swing Room, every generated rope course, ✕ back to that door ──
    await page.evaluate(() => { const g = window.__ppkCampaign.game, d = g.world.L.dev.portal.find(p => p.to === 'jungle'); g.world.s.p.x = d.x + 0.15; g.world.s.p.y = d.y + 0.1; g.world.s.p.vx = 0; });
    await page.waitForTimeout(300);
    await page.click('.ppk-btn.enter'); await page.waitForTimeout(400);
    const jroom = await C(() => ({ scene: window.__ppkCampaign.scene, doors: window.__ppkCampaign.game.world.L.dev.portal.map(p => p.to).join() }));
    const jungle = await page.evaluate(async () => (await import('/src/games/parkour/levels/index.js')).JUNGLE.map(c => ({ id: c.id, name: c.name })));
    ok(jroom.scene === 'jungle' && jroom.doors === ['back', ...jungle.map(c => c.id)].join(), `▲ at the Swing Room's green door opens the Jungle (${jroom.doors})`);
    await page.screenshot({ path: 'qa/shot-parkour-jungle.png' });
    for (let i = 0; i < jungle.length; i++) {
        const c = jungle[i], t = Date.now();
        await page.evaluate(id => window.__ppkCampaign.play(id), c.id);
        if (i === 3) { await page.waitForTimeout(4000); await page.screenshot({ path: 'qa/shot-parkour-jungle-course.png' }); }
        const done = await page.waitForFunction(() => window.__ppkCampaign.game?.done, null, { timeout: 150000 }).then(() => true).catch(() => false);
        await page.waitForSelector('.ppk-card.show', { timeout: 3000 }).catch(() => {});
        const stars = await C(() => document.querySelector('.ppk-card .stars')?.textContent || '');
        await page.click('.ppk-card button.go'); await page.waitForTimeout(350);
        const at = await C(() => ({ scene: window.__ppkCampaign.scene, x: window.__ppkCampaign.game.world.s.p.x }));
        const door = await page.evaluate(id => window.__ppkCampaign.game.world.L.dev.portal.find(d => d.to === id)?.x ?? -9, c.id);
        const next = jungle[i + 1], nextOpen = next ? await page.evaluate(id => window.__ppkCampaign.progress.isUnlocked(id), next.id) : true;
        ok(done && stars === '★★★' && at.scene === 'jungle' && Math.abs(at.x - (door + 0.15)) < 0.2 && nextOpen, `J${i + 1} ${c.name}: COURSE CLEAR ${stars} in ${Math.round((Date.now() - t) / 1000)}s, back in the Jungle at its door${next ? ', the next one open' : ''}`);
    }
    const js = await C(() => window.__ppkCampaign.progress.jungleSummary()), bsJ = await C(() => window.__ppkCampaign.progress.bonusSummary());
    ok(js.done === jungle.length && js.stars === jungle.length * 3 && bsJ.done === 10, `Jungle courses count on their own (${js.done}/${jungle.length}, ${js.stars}★); the Swing Room's stay ${bsJ.done}/10`);
    await page.click('.ppk-hud button[title="Back to the Swing Room"]'); await page.waitForTimeout(400);
    const jout = await C(() => { const g = window.__ppkCampaign.game, d = g.world.L.dev.portal.find(p => p.to === 'jungle'); return { scene: window.__ppkCampaign.scene, dx: d ? Math.abs(g.world.s.p.x - (d.x + 0.15)) : 99 }; });
    ok(jout.scene === 'swing' && jout.dx < 0.2, '✕ in the Jungle goes back out to its door in the Swing Room');

    const t2 = await trav();
    await page.click('.ppk-hud .trav'); await page.waitForTimeout(400);
    const home = await C(() => { const g = window.__ppkCampaign.game, d = g.world.L.dev.portal.find(p => p.to === 'c20'); return { scene: window.__ppkCampaign.scene, dx: d ? Math.abs(g.world.s.p.x - (d.x + 0.15)) : 99 }; });
    ok(/↩ 20/.test(t2) && home.scene === 'hub' && home.dx < 0.2, `in the Swing Room "${t2}" goes back to the Toy Box at your latest course's door`);
    await page.evaluate(() => window.__ppkCampaign.toHub('b1'));
    await page.waitForTimeout(300);
    await page.click('.ppk-hud button[title="Back to the Toy Box"]'); await page.waitForTimeout(400);
    const out = await C(() => { const g = window.__ppkCampaign.game, d = g.world.L.dev.portal.find(p => p.to === 'bonus'); return { scene: window.__ppkCampaign.scene, dx: d ? Math.abs(g.world.s.p.x - (d.x + 0.15)) : 99 }; });
    ok(out.scene === 'hub' && out.dx < 0.2, '✕ in the Swing Room goes back out to the gold door');

    // ── 3c. PUZZLES: 🧩 at the gold door → the purple door, the Puzzle Wing, every puzzle course, ✕ out ──
    const t3 = await trav();
    await page.click('.ppk-hud .trav'); await page.waitForTimeout(400);
    const atPurple = await C(() => { const g = window.__ppkCampaign.game, d = g.world.L.dev.portal.find(p => p.to === 'puzzle'); return { scene: window.__ppkCampaign.scene, dx: Math.abs(g.world.s.p.x - (d.x + 0.15)) }; });
    const t4 = await trav();
    ok(/PUZZLES/.test(t3) && atPurple.scene === 'hub' && atPurple.dx < 0.2 && /↩ 20/.test(t4), `at the gold door "${t3}" jumps to the purple door; there it reads "${t4}"`);
    await page.click('.ppk-btn.enter'); await page.waitForTimeout(400);
    const wing = await C(() => ({ scene: window.__ppkCampaign.scene, doors: window.__ppkCampaign.game.world.L.dev.portal.map(p => p.to).join() }));
    ok(wing.scene === 'wing' && wing.doors === 'back,clock1,clock2,clock3,clock4,clock5,clock6', `▲ at the purple door opens the Puzzle Wing (${wing.doors})`);
    await page.screenshot({ path: 'qa/shot-parkour-puzzle-wing.png' });
    const puzzles = await page.evaluate(async () => (await import('/src/games/parkour/levels/index.js')).PUZZLE.map(c => ({ id: c.id, name: c.name })));
    for (let i = 0; i < puzzles.length; i++) {
        const c = puzzles[i], t = Date.now();
        await page.evaluate(id => window.__ppkCampaign.play(id), c.id);
        if (i === 1) { await page.waitForTimeout(2500); await page.screenshot({ path: 'qa/shot-parkour-puzzle.png' }); }
        const done = await page.waitForFunction(() => window.__ppkCampaign.game?.done, null, { timeout: 90000 }).then(() => true).catch(() => false);
        await page.waitForSelector('.ppk-card.show', { timeout: 3000 }).catch(() => {});
        const stars = await C(() => document.querySelector('.ppk-card .stars')?.textContent || '');
        await page.click('.ppk-card button.go'); await page.waitForTimeout(350);
        const at = await C(() => ({ scene: window.__ppkCampaign.scene, x: window.__ppkCampaign.game.world.s.p.x }));
        const door = await page.evaluate(id => window.__ppkCampaign.game.world.L.dev.portal.find(d => d.to === id)?.x ?? -9, c.id);
        const next = puzzles[i + 1], nextOpen = next ? await page.evaluate(id => window.__ppkCampaign.progress.isUnlocked(id), next.id) : true;
        ok(done && stars === '★★★' && at.scene === 'wing' && Math.abs(at.x - (door + 0.15)) < 0.2 && nextOpen, `P${i + 1} ${c.name}: COURSE CLEAR ${stars} in ${Math.round((Date.now() - t) / 1000)}s, back in the Puzzle Wing at its door${next ? ', the next one open' : ''}`);
    }
    const ps2 = await C(() => window.__ppkCampaign.progress.puzzleSummary()), bs2 = await C(() => window.__ppkCampaign.progress.bonusSummary()), ms2 = await C(() => window.__ppkCampaign.progress.summary());
    ok(ps2.done === 6 && ps2.stars === 18 && bs2.done === 10 && ms2.done === 20 && ms2.stars === 60, `puzzles count on their own (${ps2.done}/6, ${ps2.stars}★); bonus ${bs2.done}/10 and main ${ms2.done}/20 · ${ms2.stars}★ unchanged`);
    await page.click('.ppk-hud button[title="Back to the Toy Box"]'); await page.waitForTimeout(400);
    const out2 = await C(() => { const g = window.__ppkCampaign.game, d = g.world.L.dev.portal.find(p => p.to === 'puzzle'); return { scene: window.__ppkCampaign.scene, dx: d ? Math.abs(g.world.s.p.x - (d.x + 0.15)) : 99 }; });
    ok(out2.scene === 'hub' && out2.dx < 0.2, '✕ in the Puzzle Wing goes back out to the purple door');
    await page.evaluate(() => { window.__ppkAutoplay = false; });

    // ── 4. Progress survives a reload; ✕ in the Toy Box leaves ──
    await page.evaluate(() => sessionStorage.setItem('ppk-keep', '1'));
    await page.reload(); await page.waitForFunction(() => !!window.__claw);
    const sub1 = await openGame();
    ok(sub1 === '20/20 courses · 60★', `progress kept after a reload ("${sub1}")`);
    // Upstairs: the jack-in-the-boxes throw you up a shelf at a time (right wall, left wall, right wall).
    await doorAt('c4');
    await page.evaluate(() => { window.__ppkUp = 0; const g = window.__ppkCampaign.game; const iv = setInterval(() => { const p = g.world.s.p; if (!p.grounded) return; const f = p.y < 6 ? 4 : p.y < 14 ? 3 : p.y < 22 ? 2 : p.y < 30 ? 1 : 0; if (f > window.__ppkUp) window.__ppkUp = f; }, 16); setTimeout(() => clearInterval(iv), 40000); });
    const holdKeys = async (keys, ms) => { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of keys) await page.keyboard.up(k); };
    const heroX = () => C(() => window.__ppkCampaign.game.world.s.p.x);
    const hop = async (toward, level) => {
        // Walk to the jack-in-the-box against the wall, hop onto it, steer back over the shelf above.
        const key = toward > 0 ? 'ArrowRight' : 'ArrowLeft', back = toward > 0 ? 'ArrowLeft' : 'ArrowRight';
        await page.keyboard.down(key);
        for (let i = 0; i < 400 && (toward > 0 ? (await heroX()) < 40.4 : (await heroX()) > 2.6); i++) await page.waitForTimeout(25);
        await page.keyboard.down('Space'); await page.waitForTimeout(300);
        await page.keyboard.up('Space'); await page.keyboard.up(key);
        await page.waitForTimeout(250);
        await holdKeys([back], 700);
        await page.waitForFunction(l => window.__ppkUp >= l, level, { timeout: 4000 }).catch(() => {});
    };
    await hop(1, 1);
    ok(await C(() => window.__ppkUp >= 1), 'the jack-in-the-box by the right wall takes you up to doors 5–8');
    await hop(-1, 2);
    ok(await C(() => window.__ppkUp >= 2), 'the one by the left wall up there takes you to doors 9–12');
    await hop(1, 3);
    ok(await C(() => window.__ppkUp >= 3), 'and the one by the right wall up there to doors 13–16');
    await hop(-1, 4);
    ok(await C(() => window.__ppkUp >= 4), 'and the one by the left wall up there to the top shelf, doors 17–20');
    await page.click('.ppk-hud button[title="Leave"]'); await page.waitForTimeout(400);
    ok(await C(() => !document.getElementById('scr-solo').hidden && !document.querySelector('.ppk')), '✕ in the Toy Box goes back to SOLO');
    await page.evaluate(() => sessionStorage.removeItem('ppk-keep'));

    ok(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    await browser.close();
    console.log(failed ? `\nPARKOUR: ${failed} FAILED` : '\nPARKOUR PASS');
    process.exit(failed ? 1 : 0);
})();
