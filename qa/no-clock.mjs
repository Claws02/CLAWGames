// qa/no-clock.mjs: games with no clock of their own never hit the time limit while someone plays (src/arcade/NoClock.js).
// A model of MinigameManager's watchdog (a deadline that extendWatchdog moves) and a fake clock, in jsdom.
//   1. Code Breaker: a 10-minute think, with the game's own 2-minute pushes, never ends the game.
//   2. Code Breaker left alone: it ends 20 minutes after the last touch, not before.
//   3. A PAUSED card counts as being there.
//   4. A game with its own clock (Sumo Spheres) is left alone.
//   5. Every listed game is a real game type.
// Run: node qa/no-clock.mjs      Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'https://claws02.github.io/CLAWGames/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document });
Object.defineProperty(dom.window.document, 'hidden', { configurable: true, get: () => false });   // jsdom says hidden by default
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const N = await import('../src/arcade/NoClock.js');
let now = 0, deadline = Infinity, held = false, ended = false;
const state = { mgActive: false, mgType: null };
const extend = ms => { if (state.mgActive) deadline = now + ms; };
N.init({ state, extend, held: () => held, now: () => now, every: () => {} });   // the test drives tick()
const touch = () => document.dispatchEvent(new dom.window.Event('pointerdown'));
const start = (type, armMs) => { state.mgType = type; state.mgActive = true; ended = false; deadline = now + armMs; };
// Run the clock forward in 1 s steps: the watchdog fires at its deadline; NoClock ticks every 5 s.
const run = (sec, each = () => {}) => {
    for (let s = 0; s < sec && !ended; s++) {
        now += 1000; each(s);
        if (now % N.TICK_MS === 0) N.tick();
        if (now >= deadline) { ended = true; state.mgActive = false; }
    }
};

// 1. Long thinks, with the game pushing its own 2 minutes on every turn.
start('codebreaker', 300000); N.tick();
run(30 * 60, s => { if (s % 600 === 599) { touch(); extend(120000); } });   // a move every 10 minutes
ok(!ended, 'Code Breaker: 30 minutes of slow turns (10 minutes a think) never hit the time limit');

// 2. Nobody touches it.
const from = now; run(60 * 60);
const idleFor = (now - from) / 60000;
ok(ended && idleFor >= 20 && idleFor <= 20.5, `Code Breaker left alone ends after ${idleFor.toFixed(2)} minutes (wants 20)`);

// 3. A PAUSED card up for 40 minutes.
start('yatzy', 300000); N.tick(); held = true; run(40 * 60); held = false;
ok(!ended, 'Yatzy with a PAUSED card up for 40 minutes is still on');
state.mgActive = false; N.tick();

// 4. A game with its own clock keeps the manager's 90 s net.
const t0 = now; start('sumospheres', 90000); N.tick(); run(120);
ok(ended && now - t0 === 90000, `Sumo Spheres (own clock) is left to the 90 s net (ended at ${(now - t0) / 1000} s)`);

// 5. Every listed type is a real game.
const R = await import('../src/claw-core/config/MinigameRegistry.js');
const own = (await import('fs')).readFileSync(new URL('../src/games/index.js', import.meta.url), 'utf8');
const missing = [...N.SELF_PACED].filter(t => !R.MG_TYPES.includes(t) && !new RegExp(`^    ${t}: \\{`, 'm').test(own));
ok(!missing.length, `every listed game exists${missing.length ? ` (missing: ${missing})` : ''}`);

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
