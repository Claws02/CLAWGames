// Plays the real page in jsdom with real WebGL2 (npm "gl", no browser), and takes 3D pictures.
//   NODE_MODULES=<folder with jsdom, gl, pngjs> xvfb-run -a -s "-ac -screen 0 1280x1024x24" node qa/page.mjs [outdir]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), req = createRequire(path.join(process.env.NODE_MODULES || path.join(root, 'node_modules'), 'x.js'));
const { JSDOM } = req('jsdom'), glm = req('gl'), createGL = glm.default || glm, { PNG } = req('pngjs');
const out = process.argv[2] || path.join(root, 'qa/out'); fs.mkdirSync(out, { recursive: true });
const W = 960, H = 540, R = []; const ok = (n, c, x = '') => { R.push(!!c); console.log(c ? 'PASS' : 'FAIL', n, x); };
const dom = new JSDOM(fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script.*<\/script>/, ''), { url: 'https://example.test/fv/?test', pretendToBeVisual: false });
const w = dom.window, gl = createGL(W, H, { antialias: true }, { contextType: 'webgl2' }); let now = 0, cbs = [], errs = [];
Object.defineProperty(w, 'innerWidth', { value: W }); Object.defineProperty(w, 'innerHeight', { value: H }); Object.defineProperty(w, 'devicePixelRatio', { value: 1 });
const canvas = w.document.getElementById('c'); canvas.getContext = t => t === 'webgl2' ? gl : null; canvas.setPointerCapture = () => {};
w.matchMedia = q => ({ matches: false, addEventListener() {}, removeEventListener() {} });
const G = { window: w, document: w.document, localStorage: w.localStorage, location: w.location, innerWidth: W, innerHeight: H, devicePixelRatio: 1, matchMedia: w.matchMedia, addEventListener: w.addEventListener.bind(w), getComputedStyle: w.getComputedStyle.bind(w), requestAnimationFrame: f => cbs.push(f), cancelAnimationFrame: () => { cbs = []; }, performance: { now: () => now }, HTMLCanvasElement: w.HTMLCanvasElement, self: globalThis };
for (const k in G) Object.defineProperty(globalThis, k, { value: G[k], configurable: true, writable: true });
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', vibrate: () => true, getGamepads: () => [] }, configurable: true });
const cw = console.warn, ce = console.error; console.error = (...a) => { errs.push(a.join(' ').slice(0, 200)); ce(...a); };
await import(path.join(root, 'src/main.js'));
const fv = w.__fv, real = fv.view.gl.render.bind(fv.view.gl), fr = (sec, each, draw) => { fv.view.gl.render = draw ? real : () => {}; for (let i = 0; i < sec * 60; i++) { if (each) each(); now += 1000 / 60; const q = cbs; cbs = []; for (const f of q) f(now); } };
const snap = n => { fr(1 / 60, null, true); const px = new Uint8Array(W * H * 4), p = new PNG({ width: W, height: H }); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let y = 0; y < H; y++) p.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let i = 3; i < p.data.length; i += 4) p.data[i] = 255; fs.writeFileSync(path.join(out, n + '.png'), PNG.sync.write(p)); };
const key = (t, code) => w.dispatchEvent(new w.KeyboardEvent(t, { code, bubbles: true, cancelable: true })), $ = s => w.document.querySelector(s), click = s => { const e = $(s); if (!e) throw new Error('no ' + s); e.click(); }, text = s => ($(s) || {}).textContent || '', byText = (s, t) => [...w.document.querySelectorAll(s)].find(e => e.textContent.trim() === t);
const { driver } = await import(path.join(root, 'qa/drivers.mjs'));

ok('a new player lands straight in a chase', fv.mode === 'play' && $('#hud') && $('#title').getAttribute('aria-label') === 'Funnel Vision' && $('#title svg path'));
fr(1); ok('tip says how to start', /at the storm/.test(text('#say')), text('#say'));
key('keydown', 'KeyW'); fr(0.1); ok('first input clears the title', !fv.ui.x && fv.inp.y === 1); fr(4); ok('W drives at the storm', fv.run.z > 20 || Math.hypot(fv.run.x, fv.run.z) > 20, `band ${fv.run.band}`); snap('1-first-drive'); key('keyup', 'KeyW');
// a pointer drag does the same as keys
const pe = (t, x, y) => { const e = new w.MouseEvent(t, { clientX: x, clientY: y, bubbles: true }); Object.defineProperty(e, 'pointerId', { value: 7 }); canvas.dispatchEvent(e); };
pe('pointerdown', 200, 400); pe('pointermove', 200, 480); fr(0.05); ok('dragging down steers away', fv.inp.y < -0.8); pe('pointerup', 200, 480); fr(0.05); ok('letting go stops', fv.inp.y === 0);
click('.sq'); ok('pause button pauses', fv.mode === 'paused' && /PAUSED/.test(text('#pau'))); const t0 = fv.run.t; fr(1); ok('nothing moves while paused', fv.run.t === t0);
const order = [...w.document.querySelectorAll('#pau button')].map(b => b.textContent); ok('pause menu order', order.join('|') === 'RESUME|Restart|Settings|Quit to garage', order.join('|')); key('keydown', 'KeyP'); ok('P resumes', fv.mode === 'play');
Object.defineProperty(w.document, 'hidden', { value: true, configurable: true }); w.document.dispatchEvent(new w.Event('visibilitychange')); ok('hiding the page pauses', fv.mode === 'paused'); Object.defineProperty(w.document, 'hidden', { value: false, configurable: true }); w.document.dispatchEvent(new w.Event('visibilitychange')); ok('and it waits for you', fv.mode === 'paused'); byText('#pau button', 'RESUME').click();
// let a driver finish it, through the same input the player uses
const drive = D => { const f = driver(D); let shot = 0, k = 0; while (fv.mode === 'play' || fv.mode === 'end') { const i = fv.mode === 'play' ? f(fv.run) : { x: 0, y: 0 }; for (const [c, on] of [['KeyW', i.y > 0.3], ['KeyS', i.y < -0.3], ['KeyA', i.x < -0.3], ['KeyD', i.x > 0.3], ['Space', i.probe]]) key(on ? 'keydown' : 'keyup', c); fr(1 / 60); if (fv.run.phase === 'air' && fv.run.air.t > 1.2 && !shot++) snap('2-thrown'); if (++k > 60 * 240) break; } for (const c of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space']) key('keyup', c); return shot; };
drive({ target: 0, hold: 60, skill: 0 }); fr(1.2); ok('a reckless chase ends in the result screen', fv.mode === 'result' && /TOOK YOUR TRUCK|WRECKED/.test(text('#res')), text('#res').slice(0, 90)); ok('money is paid', fv.sv.cash > 0 && fv.sv.tot.runs === 1, fv.sv.cash); ok('it is saved', JSON.parse(w.localStorage.getItem('claw.funnel-vision')).cash === fv.sv.cash);
click('#res .alt'); ok('garage opens', fv.mode === 'garage' && $('#gar')); fr(0.5); snap('3-garage'); fv.sv.cash = 1e6; fv.garage(); click('.row[data-id=engine]'); ok('an upgrade is bought', fv.sv.lv.engine === 1 && fv.sv.cash < 1e6);
byText('.tabs button', 'Trucks').click(); [...w.document.querySelectorAll('.row')][2].click(); ok('a truck is bought and driven', fv.sv.truck === 'van'); byText('.tabs button', 'Missions').click(); ok('three missions show', w.document.querySelectorAll('.swap').length === 3); w.document.querySelector('.swap').click(); ok('a mission can be swapped', fv.sv.open.some(m => m.i === 3));
click('.reg button'); ok('a locked region cannot start', fv.sv.region === 'ember' && $('#go').disabled); for (let i = 0; i < 1; i++) w.document.querySelectorAll('.reg button')[1].click(); ok('back to an open one', fv.sv.region === 'prairie' && !$('#go').disabled);
byText('#gar .alt div', 'Daily storm').parentNode.click(); ok('daily card', /DAILY STORM/.test(text('#pau'))); byText('#pau button', 'CHASE').click(); ok('daily chase starts', fv.mode === 'play' && fv.run.seed > 0); drive({ target: 34, hold: 8, skill: 1 }); fr(1.2); if (fv.mode !== 'result') console.log('   ', fv.mode, fv.run.t, fv.run.phase, fv.run.end, text('#pau')); ok('daily pays its bonus and streak', fv.sv.daily.streak === 1 && /Daily storm, day 1/.test(text('#res')), text('#res').slice(0, 160));
key('keydown', 'KeyR'); ok('R goes again', fv.mode === 'play'); click('.sq'); byText('#pau button', 'Settings').click(); byText('.opt .tog', 'Off').click(); ok('settings change and stay', JSON.parse(w.localStorage.getItem('claw.funnel-vision')).set.calm === true || JSON.parse(w.localStorage.getItem('claw.funnel-vision')).set.low === true); byText('#pau button', 'Done').click(); ok('settings go back to pause', /PAUSED/.test(text('#pau'))); byText('#pau button', 'Quit to garage').click(); ok('quit to the garage', fv.mode === 'garage');
const ev = new w.Event('webglcontextlost', { cancelable: true }); canvas.dispatchEvent(ev); ok('a lost picture shows a way back', /RELOAD/.test(text('#pau')));
ok('no errors on the way', errs.length === 0, errs.slice(0, 3).join(' / '));
console.log(`${R.filter(Boolean).length} of ${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
