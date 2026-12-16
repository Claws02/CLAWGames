// ============================================================
// PORTA POTTY RACER (src/games/potty/): the SOLO hill-climb with upgrades.
//   1. The engine: the same stage is the same hill; with no upgrades the bot
//      runs dry well short of the first flag (upgrades matter); with every
//      upgrade maxed it clears all five (every stage can be beaten); a ramp
//      sends it flying and bigger wings fly further; landing on the roof
//      ends the run; a fuel can refills the tank.
//   2. The garage: listed in SOLO, stage 1 open and the rest locked, a buy
//      with no coins fails, a buy with coins spends them and survives a reload.
//   3. The controls: holding the RIGHT half of the screen drives, the LEFT
//      half slows it down (first race: the hint goes on the first press);
//      the pause button stops the run and Resume carries on.
//   4. A whole run: the flag pays a bonus and a star, opens stage 2, banks.
//   5. Leaving mid-run banks what was picked up and cleans up.
//
// usage: node qa/potty.js        (static server on :8140)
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
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(e.message));
    const shot = async name => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/potty-${name}.png` }); };
    await page.goto(BASE); await page.waitForFunction(() => !!window.__claw);
    await page.evaluate(() => localStorage.removeItem('claw.potty'));

    // ── 1. Engine ──
    const eng = await page.evaluate(() => import('/src/games/potty/Sim.js').then(S => {
        const drive = (si, lv) => { const r = S.createRun(si, lv); while (!r.over && r.t < 300) { S.step(r, 1 / 60, S.pilotInput(r)); r.events.length = 0; if (!isFinite(r.body.x + r.body.y + r.body.a)) return { over: 'NaN', dist: 0 }; } return { over: r.over || 'time', dist: Math.round(r.dist) }; };
        const same = S.STAGES.every(st => [3, 77.7, 240].every(x => S.ground(st, x) === S.ground(st, x)));
        const max = { engine: 5, wheels: 5, susp: 5, fuel: 5, wings: 5, rocket: 5 };
        const zero = S.STAGES.map((_, i) => drive(i, {})), maxed = S.STAGES.map((_, i) => drive(i, max));
        // Off the first ramp with small and big wings: how far does it fly?
        // Stage 1 with the bot flying: longest flight with no wings vs. maxed wings.
        const fly = lv => { const r = S.createRun(0, lv); while (!r.over && r.t < 120) { S.step(r, 1 / 60, S.pilotInput(r)); r.events.length = 0; } return Math.round(r.longest); };
        const flights = [fly({ engine: 2, fuel: 2 }), fly({ engine: 2, fuel: 2, wings: 5 })];
        // Upside down, dropped from a metre up: the roof hits and the run ends.
        const f = S.createRun(0, {}); f.body.a = Math.PI; f.body.y += 2.2; f.wheels.forEach(w => { w.y += 4.2; });
        for (let i = 0; i < 240 && !f.over; i++) S.step(f, 1 / 60, {});
        // A fuel can refills the tank.
        const c = S.createRun(0, {}); c.fuel = 1; const can = c.cans[0];
        const dx = can.x - c.body.x - 0.5; c.body.x += dx; c.wheels.forEach(w => { w.x += dx; }); const gy = S.ground(c.stage, can.x) - S.ground(c.stage, c.x0); c.body.y += gy; c.wheels.forEach(w => { w.y += gy; });
        for (let i = 0; i < 30 && !can.got; i++) S.step(c, 1 / 60, {});
        // In the air: gas (right) spins it counter-clockwise, nose up; brake (left) clockwise, nose down (Caleb, Dec 16).
        const spun = inp => { const r = S.createRun(0, {}), b = r.body; b.y += 30; b.vx = 12; b.vy = 4; r.wheels.forEach(w => { w.y += 30; w.vx = 12; w.vy = 4; w.ground = false; }); for (let i = 0; i < 6; i++) S.step(r, 1 / 60, {}); const a0 = b.a; for (let i = 0; i < 60; i++) S.step(r, 1 / 60, inp); return (b.a - a0) * 180 / Math.PI; };
        const air = { brake: spun({ brake: true }), gas: spun({ gas: true }), none: spun({}) };
        return { air, same, zero, maxed, flights, len0: S.STAGES[0].len, flip: f.over, refill: c.fuel > c.s.tank - 0.1 && can.got, costs: S.UPGRADES.map(u => S.cost(u.id, 0)).join(',') };
    }));
    ok(eng.same, '1. the hills are the same every time (seeded per stage)');
    ok(eng.air.gas > 120 && eng.air.brake < -120 && Math.abs(eng.air.none) < 40, `   in the air, real control: gas (right) lifts the nose, counter-clockwise ${eng.air.gas.toFixed(0)}°, brake (left) dips it, clockwise ${eng.air.brake.toFixed(0)}° in a second; hands off it just glides (${eng.air.none.toFixed(0)}°)`);
    // (0.45, was 0.4: with real air control the bot lands its first flights better)
    ok(eng.zero.every(z => z.over !== 'finish') && eng.zero[0].dist < eng.len0 * 0.45, `   no upgrades: the bot stops well short of every flag (${eng.zero.map(z => `${z.over} ${z.dist}m`).join(' · ')})`);
    ok(eng.flights[0] >= 14 && eng.flights[1] > eng.flights[0] * 1.5, `   the ramps send it flying, and bigger wings fly further (${eng.flights.join(' m → ')} m)`);
    ok(eng.maxed.every(z => z.over === 'finish'), `   every upgrade maxed: the bot clears all five stages (${eng.maxed.map(z => `${z.over} ${z.dist}m`).join(' · ')})`);
    ok(eng.flip === 'flip', `   landing on the roof ends the run (${eng.flip})`);
    ok(eng.refill, `   a fuel can fills the tank; first-level costs ${eng.costs}`);

    // ── 2. Garage ──
    const openGarage = async () => {
        await page.click('[data-go="solo"]'); await page.waitForSelector('#scr-solo:not([hidden])');
        await page.click('#solo-list [data-game=potty]'); await page.click('#pv-play');
        await page.waitForSelector('.pr-gar'); await page.waitForTimeout(500);
    };
    ok(await page.evaluate(() => !!document.querySelector('[data-go="solo"]')), '2. the SOLO screen is there');
    await openGarage();
    const g1 = await page.evaluate(() => ({ stages: document.querySelectorAll('.pr-stage').length, locked: document.querySelectorAll('.pr-stage.lock').length, bank: document.getElementById('pr-bank').textContent, buyOff: document.querySelector('[data-up=engine]').classList.contains('no') }));
    ok(g1.stages === 5 && g1.locked === 4, `   5 stages, 4 locked (${g1.stages}, ${g1.locked})`);
    ok(/0/.test(g1.bank) && g1.buyOff, `   no coins: the buttons are off (${g1.bank})`);
    await page.click('.pr-stage[data-si="2"]', { force: true });
    ok(await page.evaluate(() => document.querySelector('.pr-stage.on').dataset.si === '0'), '   a locked stage can\'t be picked');
    await shot('garage');
    // Coins in the bank, then buy an engine level.
    await page.evaluate(() => { const s = window.__potty.save(); s.coins = 500; });
    const bought = await page.evaluate(async () => (await import('/src/games/potty/HubGame.js')).buy('engine'));
    const after = await page.evaluate(() => ({ lv: window.__potty.save().lv.engine, coins: window.__potty.save().coins, pips: document.querySelectorAll('.pr-up')[0].querySelectorAll('.pr-pips i.f').length }));
    ok(bought && after.lv === 1 && after.coins === 500 - 190 && after.pips === 1, `   buying Engine 1 spends 190 coins and fills a pip (level ${after.lv}, ${after.coins} left)`);
    await page.reload(); await page.waitForFunction(() => !!window.__claw);
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('claw.potty') || '{}'));
    ok(kept.lv?.engine === 1 && kept.coins === 500 - 190, `   it's still there after a reload (${JSON.stringify(kept.lv)}, ${kept.coins})`);

    // ── 3. Half-screen controls ──
    await openGarage();
    await page.click('.pr-go'); await page.waitForSelector('.pr-touch');
    ok(await page.evaluate(() => !!document.querySelector('.pr-tut')), '3. the first race shows which half does what');
    await page.mouse.move(300, 500); await page.mouse.down();
    await page.waitForTimeout(2500);
    const v1 = await page.evaluate(() => { const r = window.__potty.run(); return { d: r.dist, v: r.body.vx, tut: !!document.querySelector('.pr-tut'), lit: document.querySelector('.pr-zone.r').classList.contains('on') }; });
    await page.mouse.up();
    ok(v1.d > 8 && v1.v > 2 && !v1.tut && v1.lit, `   holding the right half drives (${v1.d.toFixed(1)} m, ${v1.v.toFixed(1)} m/s), the hint is gone`);
    await shot('drive');
    await page.mouse.move(90, 500); await page.mouse.down();
    await page.waitForTimeout(1200);
    const v2 = await page.evaluate(() => ({ v: window.__potty.run().body.vx, inp: window.__potty.input() }));
    await page.mouse.up();
    ok(v2.v < v1.v - 1 && v2.inp.brake && !v2.inp.gas, `   holding the left half brakes (${v1.v.toFixed(1)} → ${v2.v.toFixed(1)} m/s)`);
    await page.click('.pr-pause');
    const t0 = await page.evaluate(() => window.__potty.run().t);
    await page.waitForTimeout(500);
    const p = await page.evaluate(() => ({ t: window.__potty.run().t, paused: window.__potty.paused(), box: !!document.querySelector('.pr-pausebox') }));
    ok(p.paused && p.box && p.t === t0, '   the pause button stops the run');
    await shot('pause');
    await page.click('.pr-pausebox [data-a=resume]'); await page.waitForTimeout(400);
    ok(await page.evaluate(t => !window.__potty.paused() && window.__potty.run().t > t, t0), '   Resume carries on');
    await page.evaluate(() => window.__potty.stop());
    await page.waitForSelector('.pr-result');
    await page.click('.pr-result [data-a=garage]'); await page.waitForSelector('.pr-gar');

    // ── 4. A whole run to the flag (maxed cart, the bot drives) ──
    const bank0 = await page.evaluate(() => window.__potty.save().coins);
    await page.evaluate(() => { const s = window.__potty.save(); s.lv = { engine: 5, wheels: 5, susp: 5, fuel: 5, wings: 5, rocket: 0 }; window.__pottyAutoplay = true; window.__potty.start(0); });
    await page.waitForFunction(() => window.__potty?.run()?.over, null, { timeout: 90000 });
    const fin = await page.evaluate(() => ({ over: window.__potty.run().over, coins: window.__potty.run().coins }));
    await page.waitForSelector('.pr-result', { timeout: 5000 });
    await shot('finish');
    const card = await page.evaluate(() => ({ text: document.querySelector('.pr-result').innerText, save: JSON.parse(localStorage.getItem('claw.potty')) }));
    ok(fin.over === 'finish' && /MADE IT/i.test(card.text), `4. the bot reaches the flag: "${card.text.split('\n')[0]}"`);
    ok(card.save.open === 2 && /Desert Dunes is open/.test(card.text) && card.save.stars.field[0], `   stage 2 is open and the flag star is kept (open=${card.save.open})`);
    // Picked-up coins and stunts, 0.5 a metre for 600 m, 150 for the flag, 100 per new star.
    const stars = card.save.stars.field.filter(Boolean).length;
    ok(card.save.coins === bank0 + fin.coins + 300 + 150 + 100 * stars && card.save.best.field === 600, `   coins banked with distance pay, the flag and ${stars} star(s) (bank ${card.save.coins}); best 600 m kept`);
    const best = await page.evaluate(async () => (await import('/src/arcade/SoloStats.js')).best('potty'));
    ok(best >= 600, `   SoloStats keeps the total best distance (${best})`);
    await page.evaluate(() => { window.__pottyAutoplay = false; });

    // ── 5. Leave mid-run ──
    await page.click('.pr-result [data-a=again]');
    await page.waitForSelector('.pr-touch');
    ok(await page.evaluate(() => window.__potty.run().si === 1), '5. "Next stage" starts Desert Dunes');
    await page.mouse.move(300, 500); await page.mouse.down();
    await page.waitForFunction(() => window.__potty.run().coins > 0, null, { timeout: 20000 }).catch(() => {});
    await page.mouse.up();
    const mid = await page.evaluate(() => ({ c: window.__potty.run().coins, bank: window.__potty.save().coins }));
    await page.click('#scr-sologame .bar button');
    await page.waitForTimeout(400);
    const left = await page.evaluate(() => ({ wrap: !!document.querySelector('.pr-wrap'), hook: !!window.__potty, bank: JSON.parse(localStorage.getItem('claw.potty')).coins }));
    ok(mid.c > 0 && left.bank >= mid.bank + mid.c, `   leaving mid-run banks the ${mid.c} coins picked up and the distance pay (bank ${left.bank})`);
    ok(!left.wrap && !left.hook, '   and cleans up (no overlay, no hooks)');
    const txt = await page.evaluate(() => document.querySelector('#solo-list [data-game=potty]')?.innerText || '');
    ok(/stage 2\/5/.test(txt), `   the card shows the progress: "${txt.replace(/\s+/g, ' ').trim()}"`);

    ok(!errs.length, `no page errors${errs.length ? `: ${errs.slice(0, 3).join(' | ')}` : ''}`);
    await browser.close();
    console.log(fail.length ? `\nPOTTY FAIL — ${fail.length} checks` : '\nPOTTY PASS');
    process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
