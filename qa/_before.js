// temporary: pictures of the flow as it is today
const { chromium } = require('playwright'); const fs = require('fs');
const BASE = 'http://127.0.0.1:8140/index.html?net=local', NAMES = ['Ann','Bob','Cy','Dee','Eli','Fay','Gus','Hal','Ivy','Jo','Kit','Maximilian'];
(async () => { fs.mkdirSync('out/before', { recursive: true });
  const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] }), ctx = await b.newContext({ hasTouch: true });
  const open = async (w, h, u) => { const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: h }); await p.goto(u); await p.waitForFunction(() => !!window.__claw); return p; };
  const shot = (p, n) => p.screenshot({ path: `out/before/${n}.jpg`, type: 'jpeg', quality: 70 });
  const tv = await open(1180, 820, BASE); await tv.click('[data-go="together"]'); await shot(tv, '0-together-ipad'); await tv.click('#btn-net-tv');
  await tv.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('tv-code').textContent)); const code = await tv.textContent('#tv-code'); const ph = [];
  for (const n of NAMES) { const p = await open(390, 844, BASE.replace('?net=local', `?join=${code}&net=local`)); if (!ph.length) await shot(p, '1-join-phone'); await p.fill('#net-name', n); await p.click('#btn-net-join'); ph.push(p); }
  await tv.waitForFunction(() => document.querySelectorAll('#tv-seats .st-row').length === 12, null, { timeout: 30000 }); await tv.waitForTimeout(1500);
  await shot(tv, '2-lobby-ipad'); await shot(ph[0], '2-lobby-captain'); await shot(ph[3], '2-lobby-phone');
  await ph[0].click('#btn-room-spin'); await tv.waitForFunction(() => !document.getElementById('wheel-result').hidden, null, { timeout: 40000 }); await tv.waitForTimeout(800); await shot(tv, '3-wheel-ipad'); await shot(ph[0], '3-wheel-captain');
  await tv.evaluate(() => window.__claw.tvLive.play('tag', () => {})); await tv.waitForTimeout(2000); await shot(tv, '4-rules-ipad'); await shot(ph[0], '4-rules-captain'); await tv.waitForTimeout(6000); await shot(tv, '5-ready-ipad'); 
  for (const p of ph) await p.evaluate(() => document.querySelectorAll('.pad-ready').forEach(b => b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))); await tv.waitForTimeout(12000); await shot(tv, '6-play-ipad'); await shot(ph[0], '6-play-captain');
  await tv.waitForFunction(() => !document.getElementById('scr-tvresult').hidden, null, { timeout: 200000 }).catch(() => {}); await tv.waitForTimeout(800); await shot(tv, '7-result-ipad'); await shot(ph[0], '7-result-captain');
  await b.close(); })();
