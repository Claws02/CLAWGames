// ============================================================
// HIGHER OR LOWER — one deck, one card at a time, until you call it wrong.
//
// A card is face up: is the next one HIGHER or LOWER? Aces are high, and the
// same rank again is a free pass. Six seconds a call (out of time is out).
// 10 points a right call, plus up to 9 for how quickly you call on average,
// so two players on the same streak still have a winner.
//
// Online (SoloArena): every phone deals the same deck from the round's seed,
// so everyone faces the same run of cards. On the TV (board/TvQuiz.js) the
// cards are on the screen, everyone still in calls on their phone at once, and
// a wrong call (or none) puts you out; the same scoring.
// ============================================================
import * as Solo from '../claw-core/minigames/SoloArena.js';
import { registerMinigameCleanup } from '../claw-core/minigames/MinigameManager.js';
import { sfx, haptic } from '../claw-core/engine/AudioManager.js';
import { mount, button, neutral, finishSolo, notSolo } from './PhoneGame.js';
import * as Secret from './board/Secret.js';
import { quiz } from './board/TvQuiz.js';

const PICK_MS = 6000, SHOW_MS = 900, MAX_CALLS = 40;
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = [['♠', '#1f1530'], ['♥', '#e11d48'], ['♦', '#e11d48'], ['♣', '#1f1530']];

let _done = true, _ui = null, _timers = [], _raf = 0;
let _deck = [], _i = 0, _pass = 0, _right = 0, _bonus = 0, _phase = '', _t0 = 0;
let _card = null, _nextCard = null, _head = null, _sub = null, _bar = null, _hi = null, _lo = null;

/** 10 a right call, plus the average speed bonus (0–9). */
export function soloScore() { return _right * 10 + (_right ? Math.min(9, Math.round(_bonus / _right)) : 0); }

export function start(isBot, onWin) {
    if (Secret.on()) return _startTv(onWin);
    if (notSolo(onWin)) return;
    _done = false; _right = 0; _bonus = 0; _timers = [];
    registerMinigameCleanup(_destroy);
    _pass = 0; _deck = _shuffled(0);
    _i = 0;
    _ui = mount('radial-gradient(circle at 50% 30%, #11603f, #08301f)');
    const { el, root } = _ui;
    _head = el('font-size:16px;letter-spacing:2px;opacity:.9;');
    const table = el('display:flex;gap:14px;align-items:center;justify-content:center;');
    _card = el('', table); _nextCard = el('', table);
    _sub = el('font-size:18px;min-height:1.4em;');
    _bar = el('width:min(80vw,320px);height:10px;border-radius:99px;background:rgba(255,255,255,.2);overflow:hidden;', root);
    const fill = el('height:100%;width:100%;background:#ffd23f;', _bar);
    _bar.fill = fill;
    const row = el('display:flex;gap:14px;');
    _hi = button(row, '▲ HIGHER', '#4ade80', () => _call(1));
    _lo = button(row, '▼ LOWER', '#ff9f1c', () => _call(-1));
    _paint(_card, _deck[0]); _paint(_nextCard, null);
    _ask();
}

function _destroy() {
    _done = true;
    cancelAnimationFrame(_raf);
    _timers.forEach(clearTimeout); _timers = [];
    _ui?.root.remove(); _ui = null;
}
const _after = (fn, ms) => _timers.push(setTimeout(() => { if (!_done) fn(); }, ms));

// A 52-card deck in the round's order; pass k deals the k-th shuffle.
function _shuffled(k) {
    const d = [];
    for (let r = 0; r < 13; r++) for (let s = 0; s < 4; s++) d.push({ r, s });
    for (let j = d.length - 1; j > 0; j--) {
        const m = Math.floor(Solo.draw(k * 1000 + j) * (j + 1));
        [d[j], d[m]] = [d[m], d[j]];
    }
    return d;
}

function _paint(box, c) {
    box.style.cssText = 'width:min(34vw,140px);aspect-ratio:5/7;border-radius:14px;border:4px solid #2b1240;box-shadow:0 6px 0 #2b1240;' +
        'display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"Bebas Neue",sans-serif;line-height:1;' +
        (c ? `background:#fff8ee;color:${SUITS[c.s][1]};` : 'background:repeating-linear-gradient(45deg,#ff5fa2 0 10px,#c2185b 10px 20px);');
    box.innerHTML = c ? `<span style="font-size:min(16vw,68px)">${RANKS[c.r]}</span><span style="font-size:min(12vw,50px)">${SUITS[c.s][0]}</span>` : '';
}

function _ask() {
    _phase = 'pick'; _t0 = performance.now();
    _head.textContent = `STREAK ${_right} · ${soloScore()} PTS`;
    _sub.textContent = `Next card: higher or lower than ${RANKS[_deck[_i].r]}?`;
    [_hi, _lo].forEach(b => { b.disabled = false; b.style.opacity = '1'; });
    neutral(`STREAK ${_right}`);
    const tick = () => {
        if (_done || _phase !== 'pick') return;
        const left = 1 - (performance.now() - _t0) / PICK_MS;
        _bar.fill.style.width = `${Math.max(0, left) * 100}%`;
        if (left <= 0) return _call(0);                 // out of time
        _raf = requestAnimationFrame(tick);
    };
    _raf = requestAnimationFrame(tick);
}

function _call(dir) {
    if (_phase !== 'pick') return;
    _phase = 'show';
    cancelAnimationFrame(_raf);
    [_hi, _lo].forEach(b => { b.disabled = true; b.style.opacity = '.45'; });
    const secs = (performance.now() - _t0) / 1000;
    const cur = _deck[_i], nxt = _deck[_i + 1];
    _paint(_nextCard, nxt);
    const same = nxt.r === cur.r;
    const ok = dir !== 0 && (same || Math.sign(nxt.r - cur.r) === dir);
    if (ok) {
        _right++;
        _bonus += Math.max(0, 9 - Math.floor(secs / 0.5));
        _sub.textContent = same ? 'Same rank: free pass!' : 'Right!';
        sfx('land_good'); haptic([12]);
    } else {
        _sub.textContent = dir === 0 ? 'Out of time!' : 'Wrong call!';
        sfx('land_bad'); haptic([60]);
    }
    _head.textContent = `STREAK ${_right} · ${soloScore()} PTS`;
    _after(() => {
        if (!ok || _right >= MAX_CALLS) return _end();
        // The next card slides over; a finished deck is reshuffled the same way everywhere.
        _i++;
        if (_i >= _deck.length - 1) { _deck = [_deck[_i], ..._shuffled(++_pass)]; _i = 0; }
        _paint(_card, _deck[_i]); _paint(_nextCard, null);
        _ask();
    }, SHOW_MS);
}

function _end() {
    _phase = 'over';
    _sub.textContent = `${_right} in a row`;
    _hi.parentElement.style.display = 'none'; _bar.style.display = 'none';
    sfx('mg_win');
    const score = soloScore();
    finishSolo(score, `${_right} IN A ROW · ${score} PTS`, _destroy);
}

export function _debugState() { return { phase: _phase, right: _right, cur: _deck[_i], next: _deck[_i + 1] }; }

// ── On the TV ─────────────────────────────────────────────────────────────────
const TV_PICK_MS = 7000, TV_SHOW_MS = 2400, TV_MAX_CALLS = 30;
let _tv = null;   // the TV's cards now (probes)
/** Probes: the card up and the one under it. */
export function _tvState() { return _tv; }

async function _startTv(onWin) {
    const Q = quiz({ bg: 'radial-gradient(circle at 50% 30%, #11603f, #08301f)', onWin });
    const all = [...Array(Q.n).keys()], right = Array(Q.n).fill(0), bonus = Array(Q.n).fill(0), out = Array(Q.n).fill(false);
    const scoreOf = g => right[g] * 10 + (right[g] ? Math.min(9, Math.round(bonus[g] / right[g])) : 0);
    const table = Q.el('display:flex;gap:28px;align-items:center;justify-content:center;', Q.main);
    const cur = Q.el('', table), nxt = Q.el('', table);
    const say = Q.el('font-size:34px;min-height:1.3em;', Q.main);
    const big = box => { box.style.width = 'min(22vw,220px)'; box.querySelectorAll('span').forEach((x, i) => { x.style.fontSize = i ? '72px' : '104px'; }); };
    // A deck, and another shuffled under it when it runs out.
    const deal = () => { const d = []; for (let r = 0; r < 13; r++) for (let s = 0; s < 4; s++) d.push({ r, s }); for (let j = d.length - 1; j > 0; j--) { const m = Math.floor(Math.random() * (j + 1)); [d[j], d[m]] = [d[m], d[j]]; } return d; };
    let deck = deal(), i = 0;
    all.forEach(g => Q.chip(g, { line: '0' }));
    for (let call = 0; call < TV_MAX_CALLS; call++) {
        const live = all.filter(g => !out[g]);
        if (!live.length) break;
        if (i >= deck.length - 1) { deck = [deck[i], ...deal()]; i = 0; }
        const a = deck[i], b = deck[i + 1];
        _tv = { cur: a, next: b };
        _paint(cur, a); _paint(nxt, null); big(cur); big(nxt);
        Q.head(`CALL ${call + 1} · ${live.length} STILL IN`);
        say.textContent = `Higher or lower than ${RANKS[a.r]}?`;
        const got = await Q.ask({ id: call, ms: TV_PICK_MS, who: live, title: `HIGHER OR LOWER THAN ${RANKS[a.r]}?`, note: 'Aces high. The same rank is a free pass.',
            choices: ['▲ HIGHER', '▼ LOWER'] });
        if (Q.done) return;
        _paint(nxt, b); big(nxt);
        const same = b.r === a.r;
        live.forEach(g => {
            const ans = got.get(g), dir = !ans ? 0 : ans.a === 0 ? 1 : -1;
            const ok = dir !== 0 && (same || Math.sign(b.r - a.r) === dir);
            if (ok) { right[g]++; bonus[g] += Math.max(0, 9 - Math.floor(ans.ms / 500)); }
            else out[g] = true;
            Q.chip(g, { line: `${scoreOf(g)}${ok ? '' : ' · OUT'}`, out: !ok });
            Q.tell(g, { title: ok ? (same ? '🎟️ SAME RANK: FREE PASS' : '✅ RIGHT!') : dir === 0 ? '⏰ OUT OF TIME: YOU\'RE OUT' : '❌ WRONG CALL: YOU\'RE OUT',
                items: [], note: ok ? `${right[g]} in a row · ${scoreOf(g)} points` : `${right[g]} in a row · ${scoreOf(g)} points. Watch the rest on the TV.` });
        });
        const left = all.filter(g => !out[g]).length;
        say.textContent = same ? 'Same rank: everyone who called goes through!' : `${RANKS[b.r]}! ${live.length - left} out, ${left} still in.`;
        sfx(left ? 'land_good' : 'land_bad');
        i++;
        await Q.wait(TV_SHOW_MS);
        if (Q.done) return;
    }
    Q.finish(all.map(scoreOf), v => `${v} PTS`);
}
