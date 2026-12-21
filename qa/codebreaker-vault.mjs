// qa/codebreaker-vault.mjs: Code Breaker shows each player their own code while the other one guesses (Caleb, Dec 20), in jsdom.
//   1. Two players: while one guesses, the vault holds the OTHER player's code, turned round to face them, hidden until held.
//   2. Holding 👁 shows that player's real code; letting go hides it again.
//   3. Each guess row spells its marks out ("2 spot · 1 colour") beside the dots.
//   4. Against the bot: the vault is always the person's own code, facing them, also on the bot's go.
// Run: node qa/codebreaker-vault.mjs      Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><body><div id="minigame-layer"></div><div id="mg-neutral"></div></body>', { url: 'https://claws02.github.io/CLAWGames/', pretendToBeVisual: true });
const w = dom.window;
Object.assign(globalThis, { window: w, document: w.document, localStorage: w.localStorage, MutationObserver: w.MutationObserver, HTMLElement: w.HTMLElement, getComputedStyle: w.getComputedStyle, requestAnimationFrame: w.requestAnimationFrame, cancelAnimationFrame: w.cancelAnimationFrame });
try { Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true }); } catch (e) {}
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const { state } = await import('../src/AppHost.js');
state.players = [{ name: 'Ana', hex: '#ff4d6d' }, { name: 'Ben', hex: '#3b9dff' }];
const CB = await import('../src/games/CodeBreaker.js');
const q = s => document.querySelector(s);
const press = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
const tapProbe = async () => { const sel = CB._probeTap(); if (!sel) { await wait(120); return false; } press(q(sel), 'pointerdown'); await wait(sel.includes('ok') ? 520 : 20); return true; };
const syms = () => [...document.querySelectorAll('.cb-vault .code .cb-peg')].map(e => e.textContent).join('');
const codeSyms = c => c.map(k => CB.PALETTE[k].sym).join('');

// 1–3: two people on one phone.
CB.start(false, () => {});
for (let i = 0; i < 40 && CB._debugState().phase === 'set'; i++) await tapProbe();
let st = CB._debugState();
ok(st.phase === 'guess', 'both codes set, guessing has started');
const owner = 1 - st.turn, v = q('.cb-vault');
ok(v.classList.contains('far') && v.style.visibility !== 'hidden', 'the vault faces the far end (the player whose code it is)');
ok(q('.cb-vault .lbl').textContent === `${['ANA', 'BEN'][owner]}: YOUR CODE`, `it's labelled for its owner ("${q('.cb-vault .lbl').textContent}")`);
ok(syms() === '????', 'hidden until held');
press(q('.cb-peek'), 'pointerdown');
ok(syms() === codeSyms(st.codes[owner]), `holding 👁 shows the owner's real code (${syms()})`);
press(q('.cb-peek'), 'pointerup');
ok(syms() === '????', 'letting go hides it');
for (let i = 0; i < 12 && CB._debugState().rows[st.turn] === 0; i++) await tapProbe();
await wait(1000);
st = CB._debugState();
// After the guess the turn moves on; the guesser's row is on their board once it's their go again, so look at any row.
const anyRow = () => q('.cb-row:not(.cur):not(.empty) .cb-cnt');
for (let i = 0; i < 20 && !anyRow(); i++) await tapProbe();
const cnt = anyRow();
ok(cnt && /^(\d spot · \d colour|CRACKED)$/.test(cnt.textContent.trim()), `a guess row spells its marks out ("${cnt && cnt.textContent.trim()}")`);
st = CB._debugState();
ok(q('.cb-vault .lbl').textContent.startsWith(['ANA', 'BEN'][1 - st.turn]), 'when the turn moves, the vault moves to the other player');
document.querySelector('.bt')?.remove();

// 4: against the bot.
CB.start(true, () => {});
for (let i = 0; i < 20 && CB._debugState().phase === 'set'; i++) await tapProbe();
st = CB._debugState();
ok(!q('.cb-vault').classList.contains('far') && q('.cb-vault .lbl').textContent === 'YOUR CODE', 'against the bot: the vault faces the person and says YOUR CODE');
press(q('.cb-peek'), 'pointerdown');
ok(syms() === codeSyms(st.codes[0]), "on the person's go, peeking shows their own code");
press(q('.cb-peek'), 'pointerup');
for (let i = 0; i < 20 && CB._debugState().turn === 0; i++) await tapProbe();
await wait(200);
ok(CB._debugState().turn === 1, "it's the bot's go");
press(q('.cb-peek'), 'pointerdown');
ok(syms() === codeSyms(st.codes[0]), "on the bot's go, the person can still peek at the code it's cracking");
press(q('.cb-peek'), 'pointerup');

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
