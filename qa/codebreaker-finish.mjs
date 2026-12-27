// qa/codebreaker-finish.mjs: Code Breaker goes on after a win, so the other player can finish or forfeit (Caleb, Dec 27), in jsdom.
//   1. The first player wins: the other plays on alone, cracks it, and the win and its scores stand.
//   2. The second player wins: the first plays on; FORFEIT takes two taps (one tap lapses); the forfeit gives the winner nothing new.
//   3. FORFEIT is there on the go that could tie, and never before anyone has cracked it.
//   4. Out of guesses ends it. A draw, and a win on the last guess, end as before.
//   5. Against the bot: the person can finish; a bot that has lost just stops.
//   6. The winner's code is never on the screen while it's being cracked, even if a peek was held as the go passed.
//   7. A finisher who walks away, or whose phone leaves a TV room, doesn't cost the winner the win.
//   8. On the TV each phone's card says what's going on; a new game starts clean.
// Run: node qa/codebreaker-finish.mjs      Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><body><div id="minigame-layer"></div><div id="mg-neutral"></div></body>', { url: 'https://claws02.github.io/CLAWGames/', pretendToBeVisual: true });
const w = dom.window;
// The game's clock runs 20 times faster than ours, and can be pushed on.
const SPEED = 20, realNow = performance.now.bind(performance), realST = globalThis.setTimeout;
let skip = 0;
performance.now = () => realNow() * SPEED + skip;
globalThis.setTimeout = (f, ms, ...a) => realST(f, (ms || 0) / SPEED, ...a);
Object.assign(globalThis, { window: w, document: w.document, localStorage: w.localStorage, MutationObserver: w.MutationObserver, HTMLElement: w.HTMLElement, getComputedStyle: w.getComputedStyle, requestAnimationFrame: w.requestAnimationFrame, cancelAnimationFrame: w.cancelAnimationFrame });
try { Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true }); } catch (e) {}
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));                      // game ms
const until = async (f, ms = 20000) => { for (let t = 0; t < ms; t += 50) { if (f()) return true; await wait(50); } return false; };
const { state } = await import('../src/AppHost.js');
state.players = [{ name: 'Ana', hex: '#ff4d6d' }, { name: 'Ben', hex: '#3b9dff' }];
const CB = await import('../src/games/CodeBreaker.js');
const Secret = await import('../src/games/board/Secret.js');
const { pointsFor } = await import('../src/arcade/Party.js');
const q = s => document.querySelector(s), st = () => CB._debugState();
const press = (el, type = 'pointerdown') => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
const tap = act => press(q(`.bt-btn[data-act="${act}"]`));
const NAMES = ['ANA', 'BEN'], quitShown = () => q('.cb').classList.contains('may-quit');
const sym = c => c.map(k => CB.PALETTE[k].sym).join('');
const vault = () => [...document.querySelectorAll('.cb-vault .code .cb-peg')].map(e => e.textContent).join('');

let result = null;
const free = () => !!CB._probeTap();                                        // somebody can tap now
async function put(code) { await until(free); for (const k of code) press(q(`.cb-palette .cb-peg[data-k="${k}"]`)); tap('ok'); }
/** A new game: both codes set (unless bot or TV), at the first guess. */
async function begin(bot = false) {
    result = null; q('.bt')?.remove();
    CB.start(bot, (winner, _pay, standings) => { result = { winner, standings }; }, 1);
    if (st().phase === 'set') { await put([0, 1, 2, 3]); if (!bot) await put([2, 3, 4, 5]); }
    await until(() => st().phase === 'guess');
}
const wrong = p => { const c = st().codes[1 - p]; return c.map(k => (k + 1) % 6); };   // never cracks it
/** Player `win` cracks it on their go; the other misses. */
async function winBy(win) {
    for (let i = 0; i < 6 && st().won < 0; i++) {
        await until(() => free() || st().won >= 0);
        if (st().won >= 0) break;
        const p = st().turn;
        await put(p === win ? st().codes[1 - p] : wrong(p));
        await until(() => st().won >= 0 || st().turn !== p, 4000);
    }
    return until(() => st().won === win && free());
}
const finish = async () => { await until(() => q('.bt-end')); const card = q('.bt-endbox').textContent; press(q('.bt-end')); return card; };

// 1. Whoever goes first wins on their first go; the other misses the tie, then plays on.
await begin();
ok(!quitShown(), 'no FORFEIT before anyone has cracked it');
let first = st().turn, other = 1 - first;
await put(st().codes[1 - first]);
await until(() => st().turn === other && free());
ok(st().won < 0 && quitShown() && /TO TIE/.test(q('.bt-hint').textContent), `the go that could tie still comes first, and says so ("${q('.bt-hint').textContent}")`);
await put(wrong(other));
await until(() => st().won === first && free());
ok(st().won === first && st().turn === other && !q('.bt-end'), 'the first player has won, and the other is still playing');
ok(q('.bt-turn').textContent === `${NAMES[other]}: FINISH IT` && quitShown(), `the head says whose it is to finish ("${q('.bt-turn').textContent}"), with FORFEIT beside it`);
await put(wrong(other));
await wait(1500);
ok(st().turn === other && st().rows[other] === 2, 'the go stays with them after a miss');
ok(new RegExp(`${NAMES[first]} WON IN 1`).test(q('.bt-hint').textContent), `the hint says who won and which try this is ("${q('.bt-hint').textContent}")`);
await put(st().codes[1 - other]);
let card = await finish();
ok(result?.winner === first && result.standings[first] === 10 && result.standings[other] === 8, `they crack it on their third; ${NAMES[first]} still wins (${JSON.stringify(result)})`);
ok(card.includes(`${NAMES[first]} WINS!`) && card.includes('cracked in 1') && card.includes('cracked in 3'), 'the end card has the winner and both counts');
const won0 = [0, 1].map(i => (i === first ? 10 : 0));
ok(pointsFor(first, result.standings, 2).join() === pointsFor(first, won0, 2).join(), 'party points are the same as if the game had stopped at the win');

// 2. The second player wins; the first forfeits.
await begin();
first = st().turn; other = 1 - first;
await winBy(other);
ok(st().won === other && st().turn === first, 'the second player wins: the first plays on');
tap('quit');
ok(q('.cb-quit').textContent === 'SURE?' && !q('.bt-end'), 'one tap on FORFEIT only asks');
await wait(3300);
ok(q('.cb-quit').textContent === 'FORFEIT' && st().out.join('') === '', 'left alone, the question lapses');
tap('quit'); tap('quit');
ok(st().out.join('') === '', 'a bounce (two taps at once) does not forfeit');
await wait(400); press(q('.cb-palette .cb-peg')); await wait(20);
ok(q('.cb-quit').textContent === 'FORFEIT', 'carrying on takes the question away');
tap('quit'); await wait(400); tap('quit');
card = await finish();
ok(result?.winner === other && result.standings[first] === 0 && result.standings[other] === 10, `forfeited: ${NAMES[other]} wins (${JSON.stringify(result)})`);
ok(card.includes('forfeited') && card.includes(sym([0, 1, 2, 3])) && card.includes(sym([2, 3, 4, 5])), 'the end card says forfeited and shows both codes');

// 3. Forfeit the go that could tie.
await begin();
first = st().turn; other = 1 - first;
await put(st().codes[1 - first]);
await until(() => st().turn === other && free());
tap('quit'); await wait(400); tap('quit');
await finish();
ok(result?.winner === first && result.standings[other] === 0, 'forfeiting the go that could tie gives the other the win');

// 4. Out of guesses; a draw; a win on the last guess.
await begin();
first = st().turn; other = 1 - first;
await winBy(first);
while (st().rows[other] < CB.TRIES) { const n = st().rows[other]; await put(wrong(other)); await until(() => st().rows[other] > n); }
card = await finish();
ok(result?.winner === first && card.includes('not cracked'), 'ten guesses used: the game ends and the win stands');
await begin();
for (let i = 0; i < 2; i++) { const p = st().turn; await put(st().codes[1 - p]); await until(() => st().turn !== p || q('.bt-end')); }
card = await finish();
ok(result?.winner === -1 && card.includes('A DRAW!'), 'both crack it in the same number: still a draw');
await begin();
first = st().turn;
for (let i = 0; i < 19; i++) { const p = st().turn; await until(free); if (st().rows[p] === 9) await put(p === first ? st().codes[1 - p] : wrong(p)); else await put(wrong(p)); await until(() => st().turn !== p || q('.bt-end')); }
await put(wrong(1 - first));
await finish();
ok(result?.winner === first, 'a win on the tenth guess, with none left for the other, ends at once');

// 5. The bot.
await begin(true);
for (let i = 0; i < 12 && st().won < 0 && !q('.bt-end'); i++) { await until(() => free() || q('.bt-end')); if (st().won < 0 && !q('.bt-end')) { const n = st().rows[0]; await put(wrong(0)); await until(() => st().rows[0] > n); await until(() => free() || q('.bt-end')); } }
ok(st().won === 1 && st().turn === 0 && quitShown(), 'the bot wins: the person plays on, or can forfeit');
await put(st().codes[1]);
await finish();
ok(result?.winner === 1 && result.standings[0] > 0 && result.standings[0] < result.standings[1], `they crack the bot's code; the bot still wins (${JSON.stringify(result)})`);
await begin(true);
for (let i = 0; i < 3 && !q('.bt-end'); i++) { await until(() => free() || q('.bt-end')); if (!q('.bt-end') && !st().solved[0]) await put(st().codes[1]); await wait(200); await until(() => q('.bt-end') || free()); }
ok(st().won < 0, 'the person wins: the bot just stops');
await finish();
ok(result?.winner === 0 || result?.winner === -1, `and the game ends (${JSON.stringify(result)})`);

// 6. A peek held as the go passes. The winner is guessing; the other holds 👁 on their own code.
await begin();
first = st().turn; other = 1 - first;
await put(wrong(first)); await until(() => st().turn === other && free());
press(q('.cb-peek'));                                                       // first's own code: their eyes
ok(vault() === sym(st().codes[first]), 'the player not guessing can peek at their own code');
await put(st().codes[1 - other]);                                           // other wins; first plays on
await until(() => st().won === other && free());
ok(vault() === '????', "the go passes with 👁 still held: the winner's code is not shown to the player cracking it");
ok(q('.cb-vault .lbl').textContent === `${NAMES[other]}: YOUR CODE` && !q('.cb-board').textContent.includes(sym(st().codes[other])), "the winner's code is hidden while it's being cracked");

// 7. Walking away.
skip += CB.FINISH_IDLE_MS + 1000;
card = await finish();
ok(result?.winner === other && card.includes('did not finish'), 'nobody touches it for 19 minutes: the win is called, not a tie');
const { IDLE_MS } = await import('../src/arcade/NoClock.js');
ok(CB.FINISH_IDLE_MS < IDLE_MS, "that comes before NoClock's limit, which would call it a tie");

// 8. The TV: both codes dealt, a card on each phone, a phone that leaves.
const cards = [], away = [false, false];
Secret.attach((s, c) => { cards[s] = c; }, null, s => away[s]);
await begin();
ok(st().won === -1 && st().out.join('') === '' && st().rows.join() === '0,0' && !quitShown(), 'a new game starts clean');
first = st().turn; other = 1 - first;
const before = cards.map(c => c.items.map(i => i.t).join(''));
await winBy(first);
ok(cards.map(c => c.items.map(i => i.t).join('')).join() === before.join() && /You won!.*still cracking/.test(cards[first].note) && /FORFEIT/.test(cards[other].note), `each phone keeps its own code and says what's going on ("${cards[first].note}" / "${cards[other].note}")`);
ok(q('.cb-vault').style.display === 'none' && !q('.cb-frame, .bt-frame').textContent.includes(sym(st().codes[first])), "the TV doesn't show the code being cracked");
away[other] = true; await wait(1500);
ok(/DROPPED OFF/.test(q('.bt-hint').textContent), `the finisher's phone drops: the TV says so ("${q('.bt-hint').textContent}")`);
await wait(20000); away[other] = false; await wait(1500);
ok(!q('.bt-end') && !/DROPPED/.test(q('.bt-hint').textContent) && free(), 'back within the minute, they carry on');
away[other] = true; await wait(CB.FINISH_GONE_MS + 3000);
card = await finish();
ok(result?.winner === first && card.includes('did not finish'), 'gone for a minute: the win is called');
Secret.attach(null);

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
