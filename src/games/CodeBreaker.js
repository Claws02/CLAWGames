// ============================================================
// CODE BREAKER — crack each other's secret code, two players on one phone.
//
// Each player secretly sets a code of 4 pegs from 6 colours (repeats
// allowed). Then take turns guessing the other's code. Every guess is marked:
//   ●  a peg the right colour in the right spot
//   ○  a right colour, but in the wrong spot
// Crack it in fewer guesses than they need for yours to win. If the first
// player cracks it, the second still gets that turn to tie. Ten guesses each.
//
// A win doesn't stop the other player (Caleb, Dec 27): the result is settled,
// and they go on alone with the guesses they have left, until they crack it
// too, run out, or FORFEIT (two taps, offered from the moment the other has
// cracked theirs). Nothing after the win changes who won. A bot that has lost
// just stops. The winner's code stays hidden until the end card.
//
// On the shared board-game base (board/Tabletop.js). Bot: guesses only codes
// that fit every mark so far (about five guesses to crack one); lower skill
// sometimes guesses carelessly. On the TV (board/Secret.js) both codes are
// dealt at random and each sits on its owner's phone, never on the screen.
// ============================================================
import { sfx, haptic } from '../claw-core/engine/AudioManager.js';
import { extendWatchdog } from '../claw-core/minigames/MinigameManager.js';
import { tabletop } from './board/Tabletop.js';
import * as Secret from './board/Secret.js';
import { IDLE_MS } from '../arcade/NoClock.js';
import * as Pause from '../arcade/Pause.js';

// ── Rules ───────────────────────────────────────────────────────────────────
export const PEGS = 4, COLOURS = 6, TRIES = 10;
// Finishing after a win: the win is called if nobody touches the table for this
// long (just inside NoClock's limit, which would call the game a tie), or if the
// finisher's phone has been gone from a TV room this long (drops mend in ~30 s).
export const FINISH_IDLE_MS = IDLE_MS - 60000, FINISH_GONE_MS = 60000;
// Each colour also has a symbol, so it reads without colour vision too.
export const PALETTE = [
    { hex: '#ef4444', sym: '●' }, { hex: '#3b82f6', sym: '■' }, { hex: '#22c55e', sym: '▲' },
    { hex: '#facc15', sym: '★' }, { hex: '#a855f7', sym: '◆' }, { hex: '#f97316', sym: '♥' },
];
/** The marks for guess g against code c: { exact, near }. */
export function mark(g, c) {
    let exact = 0;
    const gc = new Array(COLOURS).fill(0), cc = new Array(COLOURS).fill(0);
    for (let i = 0; i < PEGS; i++) { if (g[i] === c[i]) exact++; gc[g[i]]++; cc[c[i]]++; }
    let both = 0;
    for (let k = 0; k < COLOURS; k++) both += Math.min(gc[k], cc[k]);
    return { exact, near: both - exact };
}
/** Every code, as arrays. */
export const ALL = (() => { const out = []; for (let n = 0; n < COLOURS ** PEGS; n++) { const a = []; let x = n; for (let i = 0; i < PEGS; i++) { a.push(x % COLOURS); x = Math.floor(x / COLOURS); } out.push(a); } return out; })();
export const randomCode = () => Array.from({ length: PEGS }, () => Math.floor(Math.random() * COLOURS));
/** The codes that fit every guess and mark so far. */
export const fits = rows => ALL.filter(c => rows.every(r => { const m = mark(r.guess, c); return m.exact === r.exact && m.near === r.near; }));
/** The bot's next guess, from its rows so far. */
export function botGuess(rows, skill = 1) {
    if (!rows.length) return [0, 0, 1, 1];
    if (Math.random() < (1 - skill) * 0.8) return randomCode();
    const left = fits(rows);
    return left.length ? left[Math.floor(Math.random() * left.length)] : randomCode();
}
/**
 * Who has won, once both have had the same number of guesses (or someone is
 * out of them): { winner (-1 a draw), done }. solved[p]: the guess number
 * player p cracked it on, or 0.
 */
export function verdict(solved, used) {
    const [a, b] = solved;
    if (used[0] !== used[1] && !(used[0] >= TRIES && used[1] >= TRIES)) return { done: false };
    if (a && b) return { done: true, winner: a === b ? -1 : a < b ? 0 : 1 };
    if (a || b) return { done: true, winner: a ? 0 : 1 };
    if (used[0] >= TRIES && used[1] >= TRIES) return { done: true, winner: -1 };
    return { done: false };
}

// ── The game ────────────────────────────────────────────────────────────────
const CSS = `
.cb{background:linear-gradient(180deg,#2b2f45,#151827)}
.cb.p2{background:linear-gradient(180deg,#24314f,#121a2e)}
.cb .bt-hint{color:#e7e9f5}
.cb-vault{display:flex;align-items:center;gap:calc(var(--c)*.2);background:#3a3f5c;border:3px solid #0d0f1a;border-radius:calc(var(--c)*.25);padding:calc(var(--c)*.1) calc(var(--c)*.25);color:#e7e9f5;font:800 calc(var(--c)*.18) Nunito,system-ui,sans-serif}
.cb-vault .code{display:flex;gap:4px}
.cb-vault.far{transform:rotate(180deg)}
.cb-vault .lbl{white-space:nowrap}
.cb-peek{background:#5b6185;color:#fff;border:0;border-radius:999px;padding:4px 12px;font:900 calc(var(--c)*.18) Nunito,system-ui,sans-serif;touch-action:none}
.cb-board{display:flex;flex-direction:column;gap:calc(var(--c)*.08);background:#0f1220;border:calc(var(--c)*.07) solid #000;border-radius:calc(var(--c)*.3);padding:calc(var(--c)*.15) calc(var(--c)*.25);box-shadow:inset 0 0 calc(var(--c)*.4) rgba(0,0,0,.8)}
.cb-row{display:flex;align-items:center;gap:calc(var(--c)*.25);opacity:.95}
.cb-row .n{width:calc(var(--c)*.35);font:calc(var(--c)*.26) 'Bebas Neue',Impact,sans-serif;color:#6b7194;text-align:right}
.cb-row .pegs{display:flex;gap:calc(var(--c)*.12)}
.cb-row.cur{background:rgba(255,255,255,.06);border-radius:calc(var(--c)*.2);outline:2px dashed #6b7194;outline-offset:2px}
.cb-row.empty{opacity:.35}
.cb-peg{width:calc(var(--c)*.5);height:calc(var(--c)*.5);border-radius:50%;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.7),var(--pc) 45%);border:2px solid #000;display:flex;align-items:center;justify-content:center;font:900 calc(var(--c)*.24)/1 Nunito,system-ui,sans-serif;color:rgba(0,0,0,.55);box-shadow:0 2px 0 #000}
.cb-peg.hole{background:#1d2133;box-shadow:inset 0 2px 4px #000;color:transparent}
.cb-peg.hide{background:#5b6185;color:#fff}
.cb-marks{display:grid;grid-template-columns:repeat(2,auto);gap:3px;margin-left:calc(var(--c)*.1)}
.cb-marks i{width:calc(var(--c)*.2);height:calc(var(--c)*.2);border-radius:50%;background:#2a2f45;border:1px solid #000}
.cb-marks i.x{background:#2fd67b;box-shadow:0 0 4px #2fd67b}
.cb-marks i.o{background:#fff}
.cb-cnt{font:900 calc(var(--c)*.2)/1.1 Nunito,system-ui,sans-serif;color:#aeb3d4;margin-left:calc(var(--c)*.12);white-space:nowrap}
.cb-cnt b{color:#2fd67b} .cb-cnt em{color:#fff;font-style:normal}
.cb-rows{display:flex;flex-direction:column;gap:calc(var(--c)*.08)}
.cb-title{font:calc(var(--c)*.26) 'Bebas Neue',Impact,sans-serif;letter-spacing:1px;color:#aeb3d4;text-align:center}
.cb-palette{display:flex;gap:calc(var(--c)*.15)}
.cb-palette .cb-peg{width:calc(var(--c)*.85);height:calc(var(--c)*.85);font-size:calc(var(--c)*.4);cursor:pointer}
.cb-palette .cb-peg:active{transform:translateY(2px)}
.cb-them{font:800 calc(var(--c)*.18) Nunito,system-ui,sans-serif;color:#aeb3d4;text-align:center}
.cb-key{font:800 calc(var(--c)*.17) Nunito,system-ui,sans-serif;color:#aeb3d4;text-align:center}
.cb-key b{color:#2fd67b} .cb-key em{color:#fff;font-style:normal}
.cb-quit{display:none}
.cb.may-quit .cb-quit{display:block}
.cb.may-quit .bt-btn{min-width:0}
.cb.may-quit .bt-btn.go{min-width:calc(var(--c)*2.6)}
.cb-quit.sure{background:#facc15;color:#1b1e2e}
`;

let T = null, _skill = 0.55, _turn = 0, _first = 0, _phase = 'set', _codes = [null, null], _rows = [[], []], _cur = [], _solved = [0, 0], _note = '', _peek = false;
// After a win: _won the winner (-1 before), _out[p] why p stopped short, _sure FORFEIT tapped once.
let _won = -1, _out = ['', ''], _sure = false, _sureN = 0, _touched = 0, _goneAt = 0;
/** May p give up? From the moment the other has cracked it, until p has too. */
const _mayQuit = p => _phase === 'guess' && !!_solved[1 - p] && !_solved[p] && !_out[p] && !T.botTurn(p);

const peg = (k, cls = '', act = '') => (k === undefined || k === null
    ? `<span class="cb-peg hole ${cls}"></span>`
    : `<span class="cb-peg ${cls}" style="--pc:${PALETTE[k].hex}"${act}>${PALETTE[k].sym}</span>`);

export function start(isBot, onWin, botSkill = 0.55) {
    _skill = botSkill; _codes = [null, null]; _rows = [[], []]; _cur = []; _solved = [0, 0]; _note = ''; _peek = false;
    _won = -1; _out = ['', '']; _sure = false; _touched = _goneAt = 0;
    _first = _turn = Math.random() < 0.5 ? 0 : 1;
    _phase = 'set';
    T = tabletop({
        isBot, onWin, probe: () => _probeTap(), cls: 'cb', css: CSS, cols: 7.5, rows: 13,
        html: `<div class="bt-head"><div class="bt-turn"></div><div class="bt-hint"></div></div>
            <div class="cb-vault"><span class="lbl">YOUR CODE</span><span class="code"></span><button class="cb-peek">👁 HOLD TO PEEK</button></div>
            <div class="cb-them"></div>
            <div class="cb-board"><div class="cb-title"></div><div class="cb-rows"></div></div>
            <div class="cb-palette">${PALETTE.map((_, k) => `<span class="cb-peg" data-act="pick" data-k="${k}" style="--pc:${PALETTE[k].hex}">${PALETTE[k].sym}</span>`).join('')}</div>
            <div class="bt-row"><button class="bt-btn cb-quit" data-act="quit">FORFEIT</button><button class="bt-btn alt" data-act="undo">⌫ UNDO</button><button class="bt-btn go" data-act="ok">GUESS</button></div>
            <div class="cb-key"><b>● spot</b>: right colour in the right spot · <em>○ colour</em>: right colour, wrong spot</div>`,
        onAct: (act, el) => {
            if (T.botTurn(_turn)) return;
            if (act === 'quit') return _forfeit();
            _sure = false;
            if (act === 'pick') _pick(+el.dataset.k);
            else if (act === 'undo') { _cur.pop(); haptic([6]); _render(); }
            else if (act === 'ok') _ok();
        },
    });
    // Hold to peek at your own code (pointer events of its own, not a tap).
    const pk = T.q('.cb-peek');
    const on = e => { e.preventDefault(); _peek = true; _render(); }, off = () => { if (_peek) { _peek = false; _render(); } };
    pk.addEventListener('pointerdown', on); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => pk.addEventListener(t, off));
    T.el.addEventListener('pointerdown', () => { _touched = Pause.now(); }, true);
    // Against the bot, its code is set already.
    if (T.isBot) _codes[1] = randomCode();
    // On the TV everyone sees the screen, so nobody can set a code there: both
    // codes are dealt at random, each shown only on its owner's phone, and the
    // cracking starts at once.
    if (Secret.on()) {
        _codes = [randomCode(), randomCode()];
        _phase = 'guess'; _note = 'CODES DEALT · YOURS IS ON YOUR PHONE';
        [0, 1].forEach(q => Secret.show(q, {
            title: 'YOUR SECRET CODE',
            items: _codes[q].map(k => ({ t: PALETTE[k].sym, c: PALETTE[k].hex })),
            note: `${T.name(1 - q)} is cracking this one. You crack theirs on the TV.`,
        }));
    }
    if (T.isBot && _turn === 1) _turn = 0;     // the human sets theirs first
    T.face(_turn, true);
    _render();
}

function _pick(k) {
    if (_cur.length >= PEGS || T.done) return;
    _cur.push(k); haptic([6]); sfx('tick');
    _render();
}

function _ok() {
    if (_cur.length < PEGS || T.done) { _note = 'FILL ALL FOUR PEGS'; return _render(); }
    extendWatchdog(IDLE_MS);   // no clock: only a table nobody touches for a long while ends it
    if (_phase === 'set') {
        _codes[_turn] = _cur.slice(); _cur = [];
        sfx('coin_gain'); haptic([12]);
        if (!_codes[0] || !_codes[1]) {
            // The other one sets theirs now: the table turns, this code is hidden.
            _turn = 1 - _turn; _peek = false; _note = 'CODE LOCKED · NOW THE OTHER PLAYER SETS ONE';
            T.face(_turn); _render();
            return;
        }
        _phase = 'guess'; _turn = _first; _peek = false; _note = 'BOTH CODES LOCKED · START CRACKING!';
        T.face(_turn); _render();
        if (T.botTurn(_turn)) T.after(_botStep, 1100);
        return;
    }
    _guess(_cur.slice());
}

function _guess(g) {
    const p = _turn, m = mark(g, _codes[1 - p]), cracked = m.exact === PEGS;
    _rows[p].push({ guess: g, ...m });
    _cur = []; _sure = false;
    if (cracked && !_solved[p]) { _solved[p] = _rows[p].length; T.wow('CRACKED!'); sfx('mg_win'); haptic([20, 30, 20]); }
    else { sfx(m.exact ? 'coin_gain' : 'tick'); haptic([10]); }
    _note = cracked ? `${T.name(p)} CRACKED IT${_won < 0 ? '' : ' TOO,'} IN ${_rows[p].length}!` : `${m.exact} ● · ${m.near} ○`;
    if (_won >= 0) {
        // Finishing after the other's win: the go never passes.
        const n = _rows[p].length, over = cracked || n >= TRIES;
        if (over && !cracked) _note = `OUT OF TRIES · ${_note}`;
        if (over) T.lock(1500);
        _render();
        return over ? T.after(() => _end(_won), 1500)
            : T.after(() => { if (_rows[p].length === n) { _note = ''; _render(); } }, 1400);
    }
    const used = [_rows[0].length, _rows[1].length];
    const v = verdict(_solved, used);
    _render();
    // Nothing more goes in until the go passes (a quick tap would land in the other player's row).
    T.lock(v.done ? 1500 : 900);
    if (v.done) {
        // Someone won: the other can still finish, if they're a person with guesses left.
        const l = 1 - v.winner, more = v.winner >= 0 && !_solved[l] && !T.botTurn(l) && used[l] < TRIES;
        return T.after(() => (more ? _finishing(v.winner) : _end(v.winner)), 1500);
    }
    // Whoever's cracked it waits; the other keeps guessing until the counts match.
    const next = _solved[1 - p] ? p : 1 - p;
    T.after(() => { _turn = next; _note = ''; _peek = false; T.face(_turn); _render(); if (T.botTurn(_turn)) T.after(_botStep, 800); }, 900);
}

// ── After a win ─────────────────────────────────────────────────────────────
/** w has won; the other player goes on alone until they crack it, run out or forfeit. */
function _finishing(w) {
    const l = 1 - w;
    _won = w; _turn = l; _cur = []; _peek = false; _sure = false;
    _touched = Pause.now(); _goneAt = 0;
    _note = `${T.name(w)} WINS! CRACK IT TOO, OR FORFEIT`;
    T.wow(`${T.name(w)} WINS!`); sfx('mg_win');
    // On the TV the winner's phone still holds the code being cracked.
    const card = (q, note) => Secret.show(q, { title: 'YOUR SECRET CODE', items: _codes[q].map(k => ({ t: PALETTE[k].sym, c: PALETTE[k].hex })), note });
    card(w, `You won! ${T.name(l)} is still cracking this one, so keep it hidden.`);
    card(l, `${T.name(w)} cracked this one and won. Finish theirs on the TV, or tap FORFEIT.`);
    T.face(l); _render();
    T.after(() => { if (_note.includes('WINS!')) { _note = ''; _render(); } }, 2600);
    _watch();
}
/** Nobody left to finish it? Then the win stands and the game ends. */
function _watch() {
    const l = 1 - _won, now = Pause.now(), gone = Secret.gone(l);
    if (gone !== !!_goneAt) { _goneAt = gone ? now : 0; if (!gone) _touched = now; _render(); }
    if (now - _touched >= FINISH_IDLE_MS || (gone && now - _goneAt >= FINISH_GONE_MS)) { _out[l] = 'did not finish'; return _end(_won); }
    T.after(_watch, 1000);
}
/** FORFEIT: the first tap asks, a second within 3 s gives up. The other player wins, as they already had. */
function _forfeit() {
    const p = _turn;
    if (!_mayQuit(p)) return;
    if (!_sure) {
        const n = ++_sureN;
        _sure = true; haptic([12]); T.lock(300); _render();
        T.after(() => { if (_sure && n === _sureN) { _sure = false; _render(); } }, 3000);
        return;
    }
    _out[p] = 'forfeited'; _sure = false; _cur = []; _note = `${T.name(p)} FORFEITS`;
    haptic([20]); T.lock(900); _render();
    T.after(() => _end(1 - p), 900);
}

function _botStep() {
    if (T.done || !T.botTurn(_turn) || _phase !== 'guess') return;
    const g = botGuess(_rows[1], _skill);
    // Show it going in, peg by peg.
    let i = 0;
    const put = () => { if (T.done) return; _cur = g.slice(0, ++i); _render(); if (i < PEGS) T.after(put, 220); else T.after(() => _guess(g), 400); };
    put();
}

function _end(w) {
    const s = [0, 1].map(p => (_solved[p] ? TRIES + 1 - _solved[p] : 0));
    const line = p => (_solved[p] ? `cracked in ${_solved[p]}` : _out[p] || 'not cracked');
    T.end({ winner: w, standings: s, head: w < 0 ? 'A DRAW!' : `${T.name(w)} WINS!`,
        html: `<table><tr><th style="color:${T.hex(0)}">${T.name(0)}</th><th style="color:${T.hex(1)}">${T.name(1)}</th></tr><tr><td>${line(0)}</td><td>${line(1)}</td></tr>
            <tr><td>${_codes[0].map(k => PALETTE[k].sym).join('')}</td><td>${_codes[1].map(k => PALETTE[k].sym).join('')}</td></tr></table>` });
}

function _render() {
    if (!T || T.done) return;
    const p = _turn, bot = T.botTurn(p), set = _phase === 'set';
    T.head(p, set ? `${T.name(p)}: SET YOUR CODE` : _won >= 0 ? `${T.name(p)}: FINISH IT` : `${T.name(p)}'S GO`,
        (_goneAt ? `${T.name(p)}'S PHONE DROPPED OFF · WAITING FOR IT` : _note) || (bot ? 'THINKING…' : set ? `PICK 4 PEGS (${T.name(1 - p)}, LOOK AWAY!)`
            : _won >= 0 ? `${T.name(_won)} WON IN ${_solved[_won]} · YOUR TRY ${_rows[p].length + 1} OF ${TRIES}`
            : _solved[1 - p] ? `${T.name(1 - p)} CRACKED IT IN ${_solved[1 - p]} · CRACK IT NOW TO TIE`
            : `GUESS ${T.name(1 - p)}'S CODE · TRY ${_rows[p].length + 1} OF ${TRIES}`));
    // The vault is for whoever's code is being cracked, so they can check it against the guesses
    // (Caleb, Dec 20). Two players: it sits at the far edge, turned round to face them. Against the
    // bot it's always the person's own code. Hidden unless its owner holds to peek.
    const owner = T.isBot ? 0 : 1 - p, mine = _codes[owner], far = !T.isBot;
    T.q('.cb-vault .lbl').textContent = far ? `${T.name(owner)}: YOUR CODE` : 'YOUR CODE';
    T.q('.cb-vault .code').innerHTML = mine ? mine.map(k => (_peek ? peg(k) : '<span class="cb-peg hide">?</span>')).join('') : '<span style="opacity:.6">not set yet</span>';
    T.q('.cb-vault').classList.toggle('far', far);
    // On the TV the codes are on the phones, never on the screen.
    T.q('.cb-vault').style.visibility = set ? 'hidden' : 'visible';
    T.q('.cb-vault').style.display = Secret.on() ? 'none' : '';
    // Words for whoever holds the phone: against the bot that's always the person, even on the bot's go.
    const them = _rows[1 - p], best = them.reduce((b, r) => Math.max(b, r.exact), 0);
    const plural = n => `${n} guess${n === 1 ? '' : 'es'}`;
    T.q('.cb-them').textContent = set ? ''
        : bot ? `YOU: ${plural(them.length)} at ${T.name(p)}'S code${_solved[1 - p] ? ` · CRACKED IN ${_solved[1 - p]}` : ''}`
        : `${T.name(1 - p)}: ${plural(them.length)} at your code${_solved[1 - p] ? ' · CRACKED IT' : them.length ? ` · best ${best} ●` : ''}`;
    T.q('.cb-title').textContent = set ? 'YOUR SECRET CODE' : bot ? `${T.name(p)}'S GUESSES AT YOUR CODE` : `YOUR GUESSES AT ${T.name(1 - p)}'S CODE`;
    // The board: this player's guesses at the other's code, then the row being made.
    const rows = set ? [] : _rows[p];
    let html = rows.map((r, i) => `<div class="cb-row"><span class="n">${i + 1}</span><span class="pegs">${r.guess.map(k => peg(k)).join('')}</span>` +
        `<span class="cb-marks">${'<i class="x"></i>'.repeat(r.exact)}${'<i class="o"></i>'.repeat(r.near)}${'<i></i>'.repeat(PEGS - r.exact - r.near)}</span>` +
        `<span class="cb-cnt">${r.exact === PEGS ? '<b>CRACKED</b>' : `<b>${r.exact}</b> spot · <em>${r.near}</em> colour`}</span></div>`).join('');
    const solved = !set && _solved[p];
    if (!solved && (set || rows.length < TRIES)) html += `<div class="cb-row cur"><span class="n">${set ? '🔒' : rows.length + 1}</span><span class="pegs">${Array.from({ length: PEGS }, (_, i) => peg(_cur[i])).join('')}</span><span class="cb-marks">${'<i></i>'.repeat(PEGS)}</span></div>`;
    const blank = set ? 0 : Math.max(0, Math.min(3, TRIES - rows.length - 1));
    html += Array.from({ length: blank }, () => `<div class="cb-row empty"><span class="n"></span><span class="pegs">${'<span class="cb-peg hole"></span>'.repeat(PEGS)}</span><span class="cb-marks">${'<i></i>'.repeat(PEGS)}</span></div>`).join('');
    T.q('.cb-rows').innerHTML = html;
    const ok = T.q('.bt-btn[data-act="ok"]');
    ok.textContent = set ? '🔒 LOCK IT' : 'GUESS';
    ok.classList.toggle('off', bot || _cur.length < PEGS || solved);
    const undo = T.q('.bt-btn[data-act="undo"]'), quit = T.q('.cb-quit'), may = _mayQuit(p);
    undo.classList.toggle('off', bot || !_cur.length);
    undo.textContent = may ? '⌫' : '⌫ UNDO'; undo.setAttribute('aria-label', 'Undo');
    T.el.classList.toggle('may-quit', may);
    quit.classList.toggle('sure', _sure);
    quit.textContent = _sure ? 'SURE?' : 'FORFEIT';
    T.q('.cb-palette').style.opacity = bot || solved ? '.4' : '1';
}

/** Probes. */
export function _debugState() { return { phase: _phase, turn: _turn, codes: _codes.map(c => c && [...c]), rows: _rows.map(r => r.length), solved: [..._solved], won: _won, out: [..._out] }; }
export function _probeTap() {
    if (!T || T.done || T.botTurn(_turn) || T.locked()) return null;
    if (_phase === 'set') {
        if (!T._probeCode) T._probeCode = [randomCode(), randomCode()];
        const want = T._probeCode[_turn];
        if (_cur.length < PEGS) return `.cb-palette .cb-peg[data-k="${want[_cur.length]}"]`;
        return '.bt-btn[data-act="ok"]';
    }
    if (_solved[_turn]) return null;
    // Play it well: aim at a code that fits every mark so far.
    if (!T._probeAim || T._probeAim.n !== _rows[_turn].length || T._probeAim.p !== _turn) T._probeAim = { n: _rows[_turn].length, p: _turn, g: botGuess(_rows[_turn], 1) };
    const g = T._probeAim.g;
    for (let i = 0; i < _cur.length; i++) if (_cur[i] !== g[i]) return '.bt-btn[data-act="undo"]';
    if (_cur.length < PEGS) return `.cb-palette .cb-peg[data-k="${g[_cur.length]}"]`;
    return '.bt-btn[data-act="ok"]';
}
