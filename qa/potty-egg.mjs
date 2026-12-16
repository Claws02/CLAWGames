// qa/potty-egg.mjs: Porta Potty Racer's thank-you Easter egg, in jsdom.
//   1. A quick brake tap (under a second) shows nothing.
//   2. Holding BRAKE from the start until the tank runs dry: the thank-you note shows while held, and the
//      first time ever pays 100,000 coins, banked at once; the end card shows it and the bank isn't paid twice.
//   3. The next time pays 5,000.
//   4. With a big tank, 10 seconds of holding pays before the fuel runs out; the run carries on.
//   5. Touching the gas starts the count over (no bonus).
// Run: node qa/potty-egg.mjs      Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><body><div id="host"></div></body>', { url: 'https://claws02.github.io/CLAWGames/', pretendToBeVisual: true });
const { window } = dom;
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
window.HTMLCanvasElement.prototype.getContext = () => ctx;   // no real canvas in jsdom: drawing is a no-op
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, Image: window.Image, Node: window.Node,
    matchMedia: window.matchMedia,
    requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const key = (code, down) => window.dispatchEvent(new window.KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const seed = lv => window.localStorage.setItem('claw.potty', JSON.stringify({ v: 2, coins: 0, tut: true, lv: lv || {}, open: 1 }));
const P = await import('../src/games/potty/HubGame.js');
const host = window.document.getElementById('host');
const egg = () => window.document.querySelector('.pr-egg');
const coins = () => JSON.parse(window.localStorage.getItem('claw.potty')).coins;

// 1. a short tap
seed(); P.mount(host); window.__potty.start(0);
key('ArrowLeft', true); await wait(500); key('ArrowLeft', false); await wait(300);
ok(!egg() && !window.__potty.run().egg, 'a half-second brake tap shows no thank-you note');
P.unmount();

// 2. first time, held until the tank runs dry (level 0: about 5 s)
seed(); P.mount(host); window.__potty.start(0);
key('ArrowLeft', true); await wait(2000);
ok(!!egg() && /THANK/.test(egg().textContent.replace(/ /g, ' ')), 'holding the brake: the thank-you note is up');
await wait(4000); key('ArrowLeft', false);
const r1 = window.__potty.run(), c1 = coins();
ok(r1.egg === P.EGG_FIRST, `first time pays ${r1.egg}`);
ok(c1 >= P.EGG_FIRST && c1 < P.EGG_FIRST + 500, `banked right away (bank ${c1})`);
await wait(2600);
const card = window.document.querySelector('.pr-result');
ok(!!card && /THANK YOU/.test(card.textContent) && /Thanks for playing/.test(card.textContent), 'end card: THANK YOU and the bonus row');
ok(coins() < P.EGG_FIRST + 1000 && coins() >= c1, `not paid twice when the run is banked (bank ${coins()})`);
P.unmount();

// 3. again: 5,000
P.mount(host); window.__potty.start(0);
const before = coins();
key('ArrowLeft', true); await wait(6000); key('ArrowLeft', false);
ok(window.__potty.run().egg === P.EGG_AGAIN && coins() - before >= P.EGG_AGAIN, `second time pays ${window.__potty.run().egg}`);
P.unmount();

// 4. big tank: 10 s pays first, and the run carries on
seed({ fuel: 4 }); P.mount(host); window.__potty.start(0);
key('ArrowLeft', true); await wait(10900); key('ArrowLeft', false);
const r4 = window.__potty.run();
ok(r4.egg === P.EGG_FIRST && r4.fuel > 0 && !r4.over, `10 seconds of brake pays with fuel left (${r4.fuel.toFixed(1)} s) and the run goes on`);
P.unmount();

// 5. gas resets the count
seed(); P.mount(host); window.__potty.start(0);
key('ArrowLeft', true); await wait(1800); const up = !!egg(); key('ArrowRight', true); await wait(100); key('ArrowRight', false);
const gone = !egg(); await wait(600); key('ArrowLeft', false); await wait(300);
ok(up && gone && !egg() && !window.__potty.run().egg, 'touching the gas takes the note down and pays nothing');
P.unmount();

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
