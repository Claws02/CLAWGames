// Sparkwright: a control held when the phone is backgrounded must be released on return.
// Before the fix the pointerup was lost, so the player kept running after coming back.
// Needs `npm run serve` (:8140).  Run: node qa/archive/sparkwright-background.js
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const URL = process.env.QA_URL || 'http://127.0.0.1:8140/src/arcade/archive/sparkwright/preview.html?reset';

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(URL);
    await page.waitForFunction(() => window.__swrCampaign && window.__swrCampaign.game && window.__swrCampaign.game.world);
    const x = () => page.evaluate(() => window.__swrCampaign.game.world.s.p.x);
    const rightOn = () => page.evaluate(() => [...document.querySelectorAll('.swr-btn')].find(b => b.textContent === '▶').classList.contains('on'));

    // Hold ▶ with a pointer that never lifts.
    await page.evaluate(() => {
        const b = [...document.querySelectorAll('.swr-btn')].find(b => b.textContent === '▶');
        b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch' }));
    });
    const x0 = await x();
    await page.waitForTimeout(400);
    const x1 = await x();
    const movingWhileHeld = Math.abs(x1 - x0) > 0.05;

    // Background, then return. The pointerup is never delivered (as on iOS).
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(300);           // let any residual velocity settle
    const x2 = await x();
    await page.waitForTimeout(500);
    const x3 = await x();
    const stoppedAfterReturn = Math.abs(x3 - x2) < 0.02;
    const buttonReleased = !(await rightOn());

    // A fresh tap-and-release still works afterwards (pointer set really cleared).
    await page.evaluate(() => {
        const b = [...document.querySelectorAll('.swr-btn')].find(b => b.textContent === '▶');
        b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 8, pointerType: 'touch' }));
        b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 8, pointerType: 'touch' }));
    });
    await page.waitForTimeout(100);
    const releasedAfterTap = !(await rightOn());

    const checks = { movingWhileHeld, stoppedAfterReturn, buttonReleased, releasedAfterTap, noPageErrors: errors.length === 0 };
    for (const [k, v] of Object.entries(checks)) console.log(`${v ? 'PASS' : 'FAIL'} ${k}`);
    if (errors.length) console.log(errors.join('\n'));
    console.log(`x: ${x0.toFixed(2)} → ${x1.toFixed(2)} (held) · ${x2.toFixed(2)} → ${x3.toFixed(2)} (after return)`);
    await browser.close();
    process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
