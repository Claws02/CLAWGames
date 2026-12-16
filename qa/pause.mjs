// qa/pause.mjs: what happens when the phone locks or the player switches apps (src/arcade/Pause.js
// and the games wired to it), in jsdom with a fake clock. Run: node qa/pause.mjs
// Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

const dom = new JSDOM('<!DOCTYPE html><body><div id="host"></div></body>', { url: 'https://claws02.github.io/CLAWGames/' });
const { window } = dom;
const store = {};
Object.defineProperty(window, 'localStorage', { value: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => delete store[k] } });
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, Event: window.Event });

// A fake clock with its own timers, so "the phone was locked for 10 minutes" takes no time.
const clock = { t: 1000 };
let seq = 0; const due = new Map(); const intervals = new Map();
globalThis.performance = { now: () => clock.t };
globalThis.setTimeout = (fn, ms = 0) => { const id = ++seq; due.set(id, { fn, at: clock.t + ms }); return id; };
globalThis.clearTimeout = id => due.delete(id);
globalThis.setInterval = (fn, ms) => { const id = ++seq; intervals.set(id, fn); return id; };
globalThis.clearInterval = id => intervals.delete(id);
const advance = ms => {
    const end = clock.t + ms;
    for (;;) {
        const next = [...due.entries()].filter(([, r]) => r.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        clock.t = Math.max(clock.t, next[1].at); due.delete(next[0]); next[1].fn();
    }
    clock.t = end;
};
let isHidden = false;
Object.defineProperty(window.document, 'hidden', { configurable: true, get: () => isHidden });
const hide = () => { isHidden = true; window.document.dispatchEvent(new window.Event('visibilitychange')); };
const show = () => { isHidden = false; window.document.dispatchEvent(new window.Event('visibilitychange')); };

const P = await import('../src/arcade/Pause.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const card = () => window.document.getElementById('pause-card');

// --- the game clock
let t0 = P.now(); advance(2000); ok(Math.round(P.now() - t0) === 2000, 'game clock runs while visible');
t0 = P.now(); hide(); advance(600000); ok(Math.round(P.now() - t0) === 0 && P.hidden(), 'game clock stands still for 10 minutes hidden');
show(); advance(500); ok(Math.round(P.now() - t0) === 500 && !P.hidden(), 'and picks up where it stopped');

// --- pausable timers
let fired = 0; P.after(() => fired++, 1000);
advance(400); hide(); advance(5000); ok(fired === 0, 'timer does not fire while hidden');
show(); advance(500); ok(fired === 0, 'nor before the time it still had left');
advance(200); ok(fired === 1, 'fires once its remaining 600 ms have passed');
const id = P.after(() => fired++, 100); P.cancel(id); advance(1000); ok(fired === 1, 'cancel stops a timer');
const ids = [P.after(() => fired++, 100), P.after(() => fired++, 200)]; hide(); P.cancelAll(ids); show(); advance(1000); ok(fired === 1, 'cancelAll while hidden stops them too');

// --- onHide
let hides = 0; const off = P.onHide(() => hides++);
hide(); hide(); show(); ok(hides === 1, 'onHide once per trip out of sight');
off(); hide(); show(); ok(hides === 1, 'off() stops it');

// --- pagehide / pageshow (bfcache) count as hidden
t0 = P.now(); window.dispatchEvent(new window.Event('pagehide')); advance(3000); window.dispatchEvent(new window.Event('pageshow'));
ok(Math.round(P.now() - t0) === 0, 'pagehide to pageshow is hidden time too');

// --- guard: the PAUSED card
let paused = 0, resumed = 0;
const release = P.guard({ onPause: () => paused++, onResume: () => resumed++ });
ok(!card(), 'no card while playing');
hide(); ok(paused === 1 && !card(), 'hidden: game told to pause, no card yet');
show(); ok(!!card() && P.held() && resumed === 0, 'back: PAUSED card up, game still held');
ok(card().textContent.includes('PAUSED') && card().querySelector('button')?.textContent === 'CARRY ON', 'card reads PAUSED and offers CARRY ON');
ok(card().getAttribute('role') === 'dialog' && window.document.activeElement === card().querySelector('button'), 'card is a dialog with the button focused');
hide(); show(); ok(paused === 1 && window.document.querySelectorAll('#pause-card').length === 1, 'locking again while paused: one card, no second pause');
card().click(); ok(!card() && resumed === 1 && !P.held(), 'tap: card gone, game resumes');
hide(); show(); release(); ok(!card(), 'game ends while paused: card goes with it');
hide(); show(); ok(!card() && paused === 2, 'released guard: no card after that');
const r2 = P.guard({ onPause: () => paused++ }); hide(); const r3 = P.guard({ onPause: () => paused++ });
ok(paused === 4, 'a game that starts while hidden is held at once');
show(); card().click(); r2(); r3();

// --- Lighthouse: the solve time leaves out time with the phone locked
const L = await import('../src/arcade/Lighthouse.js');
const host = window.document.getElementById('host');
L.mount(host, {}); L.start('easy');
const tick = () => [...intervals.values()].forEach(f => f());
advance(5000); tick(); const shown1 = host.querySelector('#lh-time').textContent;
hide(); advance(300000); show(); tick(); const shown2 = host.querySelector('#lh-time').textContent;
ok(shown1 === '0:05' && shown2 === '0:05', `Lighthouse clock: ${shown1} before, ${shown2} after 5 minutes locked`);
L.unmount();

// --- wiring: each game uses it where it matters
const src = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
ok(/Pause\.guard\(/.test(src('src/games/ChompChamps.js')) && /!_over && !_held/.test(src('src/games/ChompChamps.js')) && /onResume[^\n]*extendWatchdog/.test(src('src/games/ChompChamps.js')), 'Chomp Champs holds the round on the PAUSED card, and the backstop waits too');
for (const f of ['src/games/Yatzy.js', 'src/games/AnimalStack.js', 'src/games/ChompChamps.js'])
    ok(/Pause\.after\(/.test(src(f)) && !/setTimeout\(/.test(src(f)), `${f.split('/').pop()}: every timer waits while hidden`);
ok(/Pause\.now\(\) - _t0/.test(src('src/arcade/Paths.js')) && !/performance\.now/.test(src('src/arcade/Paths.js')), 'Rock Pool Paths clock leaves out hidden time');
ok(/Pause\.onHide\(/.test(src('src/arcade/PrizeShelf.js')), 'Prize Shelf lets go of held arrows when hidden');
ok(/visibilitychange[\s\S]{0,200}releases\.forEach/.test(src('src/games/parkour/Game.js')), 'Playroom Parkour lets go of held buttons when hidden');

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
