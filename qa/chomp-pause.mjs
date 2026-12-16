// qa/chomp-pause.mjs: Chomp Champs in jsdom: the round stands still while the phone is locked and
// on the PAUSED card, and runs again after CARRY ON. Run: node qa/chomp-pause.mjs
// Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><body><div id="minigame-layer"></div><div id="mg-neutral"></div></body>', { url: 'https://claws02.github.io/CLAWGames/', pretendToBeVisual: true });
const { window } = dom;
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
window.HTMLCanvasElement.prototype.getContext = () => ctx;   // no real canvas in jsdom: drawing is a no-op
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, Image: window.Image,
    requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window) });
let isHidden = false;
Object.defineProperty(window.document, 'hidden', { configurable: true, get: () => isHidden });
const vis = h => { isHidden = h; window.document.dispatchEvent(new window.Event('visibilitychange')); };
const wait = ms => new Promise(r => setTimeout(r, ms));

const { state } = await import('../src/AppHost.js');
state.mgActive = true;
const C = await import('../src/games/ChompChamps.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const card = () => window.document.getElementById('pause-card');

C.start(true, () => {}, 0.5);
await wait(600);
const a = C._debugState().clock; ok(a < 45, `round running (${a} s left)`);
vis(true); await wait(50); const b = C._debugState().clock;
vis(false); await wait(600); const c = C._debugState().clock;
ok(!!card() && Math.abs(c - b) < 0.05, `back from the lock screen: PAUSED card up, clock held at ${c} s`);
card().click(); await wait(600); const d = C._debugState().clock;
ok(!card() && d < c - 0.3, `CARRY ON: round runs again (${d} s left)`);
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
