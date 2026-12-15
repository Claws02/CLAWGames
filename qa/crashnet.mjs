// qa/crashnet.mjs: the crash net (src/arcade/CrashNet.js) in jsdom: which errors show the banner,
// the once-a-minute limit, the saved log, and a lost 3D context. Run: node qa/crashnet.mjs
// Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><body><section class="screen" data-screen="home"></section></body>', { url: 'https://claws02.github.io/CLAWGames/' });
const { window } = dom;
const store = {};
Object.defineProperty(window, 'localStorage', { value: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => delete store[k] } });
let reloads = 0;
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, location: { reload: () => reloads++ } });
// jsdom's own location.reload isn't implemented; point the module at our stub through globalThis.
const now = { t: 0 }; globalThis.performance = { now: () => now.t };
const C = await import('../src/arcade/CrashNet.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const banner = () => window.document.getElementById('crash-banner');
const visible = () => !!banner() && !banner().hidden;
const err = (message, filename) => window.dispatchEvent(new window.ErrorEvent('error', { message, filename, lineno: 3 }));
const rej = reason => { const e = new window.Event('unhandledrejection'); e.reason = reason; window.dispatchEvent(e); };

ok(C.isOurs('TypeError: x is undefined', 'https://h/CLAWGames/src/arcade/Grid.js:4'), 'app code counts');
ok(!C.isOurs('TypeError', 'https://h/CLAWGames/vendor/trystero-nostr.min.js:1'), 'vendor code does not');
ok(!C.isOurs('Script error.', ''), 'opaque cross-origin errors do not');
ok(!C.isOurs('NotAllowedError: play() failed', 'https://h/CLAWGames/src/arcade/GameCards.js:9'), 'blocked video/audio play does not');

err('Script error.', ''); ok(!visible(), 'extension/cross-origin error: no banner');
err('boom', 'https://h/CLAWGames/vendor/three.min.js'); ok(!visible(), 'three.js error: no banner');
err('TypeError: cannot read x', 'https://h/CLAWGames/src/games/Pig.js'); ok(visible(), 'app error: banner shows');
ok(banner().textContent.includes('Something went wrong') && banner().querySelector('.cb-go'), 'banner has message + RESTART');
banner().querySelector('.cb-x').click(); ok(!visible(), '✕ hides it');
now.t += 5000; err('TypeError again', 'https://h/CLAWGames/src/games/Pig.js'); ok(!visible(), 'second error within a minute: no new banner');
now.t += 61000; const e2 = new Error('bad'); e2.stack = 'Error: bad\n at https://h/CLAWGames/src/net/Room.js:5:1'; rej(e2); ok(visible(), 'app rejection after a minute: banner');
banner().querySelector('.cb-go').click(); ok(reloads === 1, 'RESTART reloads');
C.hide(); now.t += 61000;
const n = new Error('x'); n.name = 'NotAllowedError'; n.stack = 'at https://h/CLAWGames/src/arcade/GameCards.js:1'; rej(n); ok(!visible(), 'blocked play() rejection: no banner');
const log = C.log(); ok(log.length === 6 && log[0].kind === 'error' && log[0].screen === 'home', `log keeps every error with the screen (${log.length})`);
for (let i = 0; i < 20; i++) err('x' + i, 'https://h/CLAWGames/src/a.js'); ok(C.log().length === 10, 'log keeps the last 10');
// WebGL: lost and restored in time -> nothing; lost for good -> banner even inside the quiet minute
C.hide(); now.t += 1000;
const cv = window.document.createElement('canvas'); window.document.body.appendChild(cv);
await new Promise(r => { cv.dispatchEvent(new window.Event('webglcontextlost')); setTimeout(() => { cv.dispatchEvent(new window.Event('webglcontextrestored')); r(); }, 500); });
await new Promise(r => setTimeout(r, 2600)); ok(!visible(), 'context lost then restored: no banner');
cv.dispatchEvent(new window.Event('webglcontextlost'));
await new Promise(r => setTimeout(r, 2700)); ok(visible() && banner().textContent.includes('3D view'), 'context lost for good: banner offers a restart');
store['claw.crashlog'] = '{broken'; ok(Array.isArray(C.log()) && C.log().length === 0, 'broken saved log reads as empty');
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
