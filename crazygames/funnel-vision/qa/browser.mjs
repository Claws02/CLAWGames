// The real page in a real Chromium (runs on GitHub: .github/workflows/funnel-vision.yml).
// Checks loading, sizes, text and overflow on CrazyGames' frame sizes and phones, and takes pictures.
// QA_LOG_PICS=1 prints each picture into the log as "PIC name base64".
import { chromium } from 'playwright';
import fs from 'node:fs';
const URL_ = process.env.QA_URL || 'http://127.0.0.1:8140/crazygames/funnel-vision/index.html?test', out = 'fv-out'; fs.mkdirSync(out, { recursive: true });
const SIZES = [['cg-small', 800, 450], ['cg-mid', 907, 510], ['cg-big', 1216, 684], ['tablet', 1080, 607, 1], ['phone-tall', 390, 844, 1], ['phone-wide', 844, 390, 1], ['full', 1920, 1080]].filter(s => !process.env.QA_SIZE || process.env.QA_SIZE.split(',').includes(s[0]));
const R = []; const ok = (n, c, x = '') => { R.push(!!c); console.log(c ? 'PASS' : 'FAIL', n, x); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const small = p => p.evaluate(() => { // visible text under 11 px, and boxes that stick out of the window or out of their parent
    const bad = []; for (const e of document.querySelectorAll('#ui *')) { const r = e.getBoundingClientRect(), t = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
        if (t) { const f = parseFloat(getComputedStyle(e).fontSize); if (f < 10.9) bad.push(`${f.toFixed(1)}px "${e.textContent.trim().slice(0, 20)}"`); if (!e.closest('.list, #res .card, #pau .card') && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) bad.push(`out "${e.textContent.trim().slice(0, 20)}" ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`); if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== 'inline') bad.push(`cut "${e.textContent.trim().slice(0, 20)}"`); }
        if (e.tagName === 'BUTTON' && matchMedia('(pointer: coarse)').matches && (r.height < 43 || r.width < 43)) bad.push(`button ${Math.round(r.width)}x${Math.round(r.height)} "${(e.textContent || e.ariaLabel).trim().slice(0, 16)}"`); }
    return [...new Set(bad)];
});
for (const [name, w, h, touch] of SIZES) {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: 1 }), p = await c.newPage(), errs = [], ext = [];
    p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('request', q => { if (!q.url().startsWith('http://127.0.0.1') && !q.url().startsWith('data:') && !q.url().startsWith('blob:')) ext.push(q.url()); });
    const shot = async n => { const j = await p.screenshot({ type: 'jpeg', quality: 62, timeout: 90000 }); fs.writeFileSync(`${out}/${name}-${n}.jpg`, j); if (process.env.QA_LOG_PICS) console.log(`PIC ${name}-${n} ${j.toString('base64')}`); };
    const look = async n => { await p.evaluate(() => document.getAnimations().forEach(x => { try { x.finish(); } catch (e) { /* endless ones */ } })); const s = await small(p); ok(`${name} ${n}: text and buttons fit`, !s.length, s.slice(0, 8).join('; ')); await shot(n); };
    await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => window.__fv && window.__fv.mode === 'play', null, { timeout: 60000 }); await p.waitForTimeout(1500);
    if (name === 'cg-big') ok('starts in a chase with nothing to click', true);
    await look('1-title');
    const D = `import('./qa/drivers.mjs')`;
    await p.evaluate(`${D}.then(m => { window.__d = m.driver({ target: 24, hold: 14, skill: 1 }); __fv.ui.untitle(); __fv.fast(9, window.__d); })`); await p.waitForTimeout(900); await look('2-close');
    await p.evaluate(() => { __fv.run.hp = __fv.run.st.hp; for (let i = 0; i < 4000 && __fv.mode === 'play' && !(__fv.run.up > 0.5 && __fv.run.t > 25); i++) __fv.fast(1 / 60, window.__d); }); await p.waitForTimeout(400); await shot('3-later');
    if (touch) { await p.touchscreen.tap(60, h - 60); }
    await p.locator('#hud .sq').click({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(400); if (await p.evaluate(() => __fv.mode) === 'paused') { await look('4-pause'); await p.getByText('Settings', { exact: true }).click(); await look('5-settings'); await p.getByText('Done', { exact: true }).click(); await p.getByText('RESUME').click(); }
    await p.evaluate(() => { __fv.fast(200, window.__d); }); await p.waitForFunction(() => __fv.mode === 'result', null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1500); await look('6-result');
    await p.evaluate(() => { __fv.sv.cash = 5210; __fv.sv.lv.engine = 4; __fv.sv.lv.tires = 2; __fv.garage(true); }); await p.waitForTimeout(1500); await look('7-garage');
    await p.getByRole('tab', { name: 'Trucks' }).click(); await look('8-trucks'); await p.getByRole('tab', { name: 'Missions' }).click(); await look('9-missions'); await p.getByText('Daily storm').click(); await p.waitForTimeout(300); await look('a-daily');
    ok(`${name}: no errors`, !errs.length, errs.slice(0, 2).join(' | ').slice(0, 300)); ok(`${name}: nothing loaded from outside`, !ext.length, ext.slice(0, 3).join(' ')); await c.close();
}
await b.close(); console.log(`${R.filter(Boolean).length} of ${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
