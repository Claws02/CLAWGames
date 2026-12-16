// qa/hidden-time.mjs: a game's time limit doesn't count while the phone is locked (src/arcade/HiddenTime.js), in jsdom.
//   1. Locking the phone during a game pushes the time limit 30 minutes out.
//   2. Coming back gives the game its whole window again (at least 2 minutes).
//   3. With a PAUSED card up (Pause.guard), coming back leaves the game's own limit alone.
//   4. With no game on, nothing happens.
// Run: node qa/hidden-time.mjs      Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'https://claws02.github.io/CLAWGames/' });
const { window } = dom;
Object.assign(globalThis, { window, document: window.document });
let isHidden = false;
Object.defineProperty(window.document, 'hidden', { configurable: true, get: () => isHidden });
const vis = h => { isHidden = h; window.document.dispatchEvent(new window.Event('visibilitychange')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const H = await import('../src/arcade/HiddenTime.js');
const state = { mgActive: true, mgType: 'pinball' };
const calls = []; let held = false;
H.init({ state, extend: ms => calls.push(ms), windowFor: t => ({ pinball: 150000, pig: 90000 })[t], held: () => held });

vis(true); await wait(5);
ok(calls.at(-1) === 30 * 60 * 1000, `locked during a game: the limit moves 30 minutes out (${calls.at(-1)} ms)`);
vis(false); await wait(5);
ok(calls.at(-1) === 150000, `back: Pinball gets its whole 150 s again (${calls.at(-1)} ms)`);
state.mgType = 'pig'; vis(true); vis(false); await wait(5);
ok(calls.at(-1) === 120000, `back: a short window is raised to 2 minutes (${calls.at(-1)} ms)`);
held = true; const n = calls.length; vis(true); vis(false); await wait(5);
ok(calls.length === n + 1 && calls.at(-1) === 30 * 60 * 1000, 'back with a PAUSED card up: the game keeps its own limit');
held = false; state.mgActive = false; const m = calls.length; vis(true); vis(false); await wait(5);
ok(calls.length === m, 'no game on: nothing changes');
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
