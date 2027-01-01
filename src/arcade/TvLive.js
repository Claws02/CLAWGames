// ============================================================
// TV LIVE — the TV runs the game itself (docs/DESIGN.md §13, phase 2).
//
// A shared-screen game plays on the TV exactly as it plays on one phone, one
// seat per player, and every phone is a touchpad for its seat. The game never
// knows: each phone's touches arrive as Room PAD messages and are replayed
// here as pointer events inside that seat's zone on the TV, the same events a
// thumb on a shared phone would make.
//
// Where a touch lands: the phone's pad is fitted (same shape, as big as fits)
// into the seat's zone, so a drag on the phone is a drag of the same shape on
// the TV. The TV is watched upright by everyone, so nothing is rotated: what a
// player sees on the TV is what their thumb moves.
//
// The beats around the game are run here too: the rules card stays up long
// enough to read from the sofa, the hold diagram is skipped, and each seat's
// READY is its phone's READY.
// ============================================================
import * as Room from '../net/Room.js';
import * as MinigameManager from '../claw-core/minigames/MinigameManager.js';
import { MG_TYPES, MG_INFO, MG_PROFILE, MG_PARALLEL, orientationOf } from '../claw-core/config/MinigameRegistry.js';
import * as Layout from '../claw-core/config/MinigameLayout.js';
import * as Together from './Together.js';
import { state, setPlayerCount } from '../host/ArcadeState.js';
import { BOARD, SECRET, QUIZ, RELAY } from './TvModes.js';
import * as Turn from '../games/board/Turn.js';
import * as Secret from '../games/board/Secret.js';
import * as Toast from './Toast.js';

const $ = id => document.getElementById(id);

// ---- which games the TV runs (docs/TV_GAMES.md has the table and the reasons) ----
//
// Every game that plays on one shared screen runs on the TV the same way: the
// game never knows its touches come from phones. Three kinds don't run here yet,
// each for a reason a relayed touch can't fix:
//   SCREEN   built for claw-core's screen mode: upright at any count, up to 12.
//   NOT_YET  not on the TV yet, each with why (docs/TV_GAMES.md says what comes).
// Everything else seats what it seats on one phone (at most four), upright
// because claw-core's screen mode turns no seat round.
export const SCREEN = {
    sumospheres: 12, bumpercars: 12, tag: 12, musicalchairs: 12, snowball: 12, blockparty: 12, sackrace: 12,
    coinrush: 12, turfwar: 12, skyfall: 12, sweeper: 12, lightcycles: 12, redlight: 12, rooftop: 12, lilypad: 12,
};
export const NOT_YET = {
};
/** How many seats `type` has on the TV (0: the TV doesn't run it). */
export function seatsOn(type) {
    if (NOT_YET[type] || !MG_INFO[type]) return 0;
    // A quiz (otherwise one player per phone) seats the whole room: answers are on the phones.
    if (QUIZ.has(type)) return 12;
    if (MG_INFO[type].onlineOnly) return 0;
    if (type === 'tankclash') return 2;   // claw-core plans four, and builds two tanks
    const max = MG_PROFILE[type]?.seats?.[1] || 2;
    // A claw-core without screen mode (an older pin) seats four, upright or not.
    return Layout.setScreen && SCREEN[type] ? SCREEN[type] : Math.min(max, 4);
}
/** The games the TV can run, and how many each seats on the TV. Filled on first
 *  use, once CLAWGames' own games have joined the roster (src/games/index.js). */
export const TV_SEATS = {};
export const GAMES = [];
function _roster() {
    if (GAMES.length) return;
    MG_TYPES.forEach(t => { const n = seatsOn(t); if (n) { TV_SEATS[t] = n; GAMES.push(t); } });
}
/** Does the TV run `type` (at some seat count)? */
export const runs = type => (_roster(), !!TV_SEATS[type]);
const _maxOn = type => (_roster(), TV_SEATS[type] || 0);
const RULES_MS = 4500;           // the rules card, read on the TV
const PID0 = 7100;               // synthetic pointer ids: one per seat (and finger)
const FINGER2 = 20;              // a seat's second thumb: pointer PID0 + seat + 20

let _on = null;                  // { type, n, done, targets: Map(seat → element), down: Map(seat → {x, y}) }

// ---- big rooms: taking turns -------------------------------------------------------
// A room bigger than a game seats still gets it, and the players who've sat out
// most play while the rest watch: as long as only one sits out, or the game
// seats four or more (a two-player game for a room of eight is a long wait).
// A game the phones can all play at once (MG_PARALLEL) goes to the phones
// instead, where nobody waits.
const _turns = new Map();   // player name → { played, last } on this TV
let _deal = 0;
/** Would `type` seat a turn of this room? (how many play; 0: it can't)
 *  any: the captain picked it, so a turn of two is fine in a room of any size. */
export function seatsFor(type, n = Room.seats().length, any = false) {
    const min = MG_PROFILE[type]?.seats?.[0] || 2, cap = _maxOn(type);
    if (!cap || n < min) return 0;
    if (n <= cap) return n;
    if (MG_PARALLEL.includes(type)) return 0;
    if (any) return cap;
    return cap >= 4 || n === cap + 1 ? cap : 0;
}
/** Which room seats play `type` now: the k who've played least, longest ago first. */
export function pickSeats(k, seats = Room.seats()) {
    const idx = seats.map((_, i) => i);
    if (k >= idx.length) return idx;
    const rec = i => _turns.get(seats[i].name) || { played: 0, last: 0 };
    const rnd = new Map(idx.map(i => [i, Math.random()]));
    return idx.sort((a, b) => rec(a).played - rec(b).played || rec(a).last - rec(b).last || rnd.get(a) - rnd.get(b))
        .slice(0, k).sort((a, b) => a - b);
}
function _played(sat, seats) {
    _deal++;
    sat.forEach(i => { const name = seats[i].name, r = _turns.get(name) || { played: 0, last: 0 }; _turns.set(name, { played: r.played + 1, last: _deal }); });
}

/** Can the TV run `type` for this room now (everyone, or by turns)? */
export function fits(type, n = Room.seats().length, any = false) {
    // A game with secrets needs every phone to show its player's (an older build can't).
    // A quiz needs every phone to show its answer buttons.
    return seatsFor(type, n, any) >= 2 && !!Room.liveReady?.() && (!SECRET.has(type) || !!Room.privReady?.()) && (!QUIZ.has(type) || !!Room.askReady?.()) && (!RELAY.has(type) || !!Room.keysReady?.());
}
/** The live games this room could be dealt. */
export const pool = () => (_roster(), GAMES.filter(t => fits(t)));
export const playing = () => !!_on;
/** Who would play `type` in this room now: room seats, or null for everybody. (Room.startRound's sat.) */
export function turnOf(type) {
    const n = Room.seats().length, k = seatsFor(type, n, true);
    return k >= n ? null : pickSeats(k);
}
/** The room seats in the game on now, by game player (probes). */
export const seated = () => (_on ? _on.sat.slice() : []);

/**
 * Run `type` on the TV for every seat. onDone(result) after Room has sent the
 * RESULT (or with null if it could not start).
 */
export function play(type, onDone, { force = false, on = null } = {}) {
    // Only a game the TV runs, for a room it seats (a wrong deal fails clean).
    // force (probes: qa/tvsweep.js surveys every game): any game, at what it seats on a phone.
    const cap = force ? (QUIZ.has(type) ? 12 : Layout.setScreen && SCREEN[type] ? SCREEN[type] : Math.min(MG_PROFILE[type]?.seats?.[1] || 2, 4)) : _maxOn(type);
    const room = Room.seats(), want = room.length;
    // on: the room has already been told and everybody is ready (Room 'tvgo'): go straight in.
    // Otherwise the whole room, or (a bigger room than the game seats) a turn of it.
    const k = on ? on.seats.length : force ? (want <= cap ? want : 0) : seatsFor(type, want);
    const sat = on ? on.seats.slice() : k >= 2 ? pickSeats(k, room) : null;
    if (_on || !sat || (!on && !Room.startLive?.(type, sat.length < want ? sat : null))) { onDone?.(null); return false; }
    _played(sat, room);
    // Game player i is room seat sat[i].
    const seats = sat.map(i => room[i]), n = seats.length, turn = n < want;
    // Every seat upright, and room for twelve (off again when the game ends).
    Layout.setScreen?.(true);
    setPlayerCount(n, cap);
    const colors = Together.NET_COLORS || [];
    seats.forEach((s, i) => {
        const p = state.players[i];
        p.name = s.name; p.isBot = false;
        if (s.char) p.charType = s.char;
        // Each player in their room colour (their phone's pad is in it): the table's
        // own colours are the room's first four, so only a turn or seats past four differ.
        const c = colors[sat[i]];
        if ((turn || i >= 4) && c) { p.hex = c; p.color = parseInt(c.slice(1), 16); }
    });
    _on = { type, n, sat, done: false, targets: new Map(), down: new Map(), soon: new Set(), onDone, launched: false, early: new Set(on ? seats.map((_, i) => i) : []),
            board: BOARD.has(type), quiz: QUIZ.has(type), relay: RELAY.has(type), keys: new Map(), drag: MG_PROFILE[type]?.control === 'thumb', last: new Map() };
    Turn.clear();
    // A turn: say on the TV who's up (their phones turn into pads; the rest are told to watch).
    if (turn && !on) Toast.show?.(`${seats.map(s => s.name).join(', ')} play this one. Everyone else watches.`);
    // Secrets (a player's dice, their code) go to that player's phone only.
    if (SECRET.has(type) || QUIZ.has(type) || RELAY.has(type)) Secret.attach((g, card) => Room.sendPriv?.(sat[g], card), g => fairness.oneWay(sat[g]), g => !!Room.seats()[sat[g]]?.away);
    document.body.classList.add('tv-live');
    document.body.classList.toggle('tv-straight', !!on);   // the intro was Together's: claw-core's own card stays out of sight
    if (_on.board) _cursors(seats);
    $('arcade').hidden = true;
    _fixed = new Set($('minigame-layer').children);
    MinigameManager.triggerStandalone(type, false, n, {
        bots: seats.map(() => false),
        onComplete: (winnerId, standings) => _end(winnerId, standings),
    });
    _autoIntro(on ? 60 : RULES_MS);
    return true;
}

// The rules card: up long enough to read, then on. The hold page: straight past.
function _autoIntro(rules) {
    const press = id => { const b = $(id); if (b && b.offsetParent !== null) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); };
    setTimeout(() => {
        if (!_on) return;
        press('btn-mg-intro-next');
        setTimeout(() => {
            if (!_on) return;
            press('btn-mg-launch');
            // The ready board is up now: READYs tapped during the rules count.
            setTimeout(() => {
                if (!_on) return;
                _on.launched = true;
                _on.early.forEach(seat => { try { MinigameManager.setReady(seat); } catch (e) {} });
            }, 400);
        }, 300);
    }, rules);
}

function _end(winnerId, standings) {
    const on = _on;
    if (!on || on.done) return;
    on.done = true;
    // Let go of anything still held, so no stale pointer or key outlives the game.
    on.targets.forEach((el, seat) => _fire(el, 'pointerup', seat, on.down.get(seat) || { x: 0, y: 0 }));
    _keysFor(on, -2);
    _on = null;
    _tidy();
    $('arcade').hidden = false;
    const r = Room.endLive?.(winnerId, standings) || null;
    on.onDone?.(r);
}

/** Abandon the game (the captain called it off, or the room closed): no result. */
export function abort() {
    if (!_on) return;
    _keysFor(_on, -2);
    _on.done = true;
    _on = null;
    // endMinigame, not forceEnd: that one stops the game but leaves its layer up and its clock running.
    try { MinigameManager.endMinigame(-1); } catch (e) {}
    // Called off during 3-2-1, claw-core still counts to GO (then sees nothing wants it): don't let it say a game is on.
    setTimeout(() => { if (!_on && state.gameState === 'INIT') state.mgActive = false; }, 4500);
    _tidy();
    $('arcade').hidden = false;
}

// The game is won and its last screen is up: the result is seconds away, and calling it off now would land on the next game.
const WRAP_MS = 9000;
/** Is the game on the TV just finishing? */
export const wrapping = () => !!_on && _on.ran && !state.mgActive && performance.now() - _on.ranAt < WRAP_MS;
setInterval(() => {
    if (_on && state.mgActive) { _on.ran = true; _on.ranAt = performance.now(); }
    // claw-core's pill between the two halves of a phone says MINIGAME TIME when it has nothing to say: on a big screen it's only in the way.
    const pill = $('mg-neutral'), idle = document.body.classList.contains('tv-live') && pill?.textContent === 'MINIGAME TIME';
    if (pill && pill.classList.contains('idle') !== idle) pill.classList.toggle('idle', idle);
}, 300);

// Screen mode off, the cursors down, the turn forgotten.
function _tidy() {
    Layout.setScreen?.(false);
    document.body.classList.remove('tv-live', 'tv-straight');
    document.getElementById('tv-cursors')?.remove();
    Turn.clear();
    Secret.attach(null);
}

// ---- board games: a cursor per player, the whole board for whoever is up ----------
function _cursors(seats) {
    document.getElementById('tv-cursors')?.remove();
    const box = document.createElement('div');
    box.id = 'tv-cursors';
    seats.forEach((s, i) => {
        const c = document.createElement('div');
        c.className = 'tv-cur';
        c.dataset.seat = i;
        c.style.setProperty('--c', state.players[i]?.hex || '#fff');
        c.innerHTML = `<i></i><b>${String(s.name || 'P' + (i + 1)).replace(/[&<>"]/g, '')}</b>`;
        box.appendChild(c);
    });
    document.body.appendChild(box);
}
function _cursor(seat, p, how) {
    const c = document.querySelector(`#tv-cursors .tv-cur[data-seat="${seat}"]`);
    if (!c) return;
    clearTimeout(c._hide);
    c.style.transform = `translate(${p.x}px, ${p.y}px)`;
    c.classList.toggle('on', how !== 'gone');
    c.classList.toggle('down', how === 'down');
    c.classList.toggle('wait', !_mayAct(seat));
    if (how === 'up') c._hide = setTimeout(() => c.classList.remove('on'), 1400);
}
/** May `seat` play now? Whoever's go it is (board/Turn.js); anyone when nobody's is set. */
function _mayAct(seat) {
    const up = Turn.seat();
    return up < 0 || up === seat;
}
/** A tap where the finger lifted: what a thumb on one phone would do there. */
function _tapAt(seat, p) {
    const el = document.elementFromPoint(p.x, p.y);
    if (!el) return;
    _fire(el, 'pointerdown', seat, p);
    _fire(el, 'pointerup', seat, p);
    try { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y })); } catch (e) {}
}
function _boardPad(on, seat, k, p) {
    on.last.set(seat, p);
    if (!on.drag) {
        // Tap games: aim with the finger down, tap where it lifts.
        _cursor(seat, p, k === 'up' ? 'up' : 'down');
        if (k === 'up' && _mayAct(seat)) _tapAt(seat, p);
        return;
    }
    // Drag games: the drag goes straight through for whoever is up.
    _cursor(seat, p, k === 'up' ? 'up' : 'down');
    if (k === 'down') {
        if (!_mayAct(seat)) return;
        const el = document.elementFromPoint(p.x, p.y);
        if (!el) return;
        on.targets.set(seat, el); on.down.set(seat, p);
        _fire(el, 'pointerdown', seat, p);
    } else {
        const el = on.targets.get(seat);
        if (!el) return;
        on.down.set(seat, p);
        _fire(el, k === 'up' ? 'pointerup' : 'pointermove', seat, p);
        if (k === 'up') on.targets.delete(seat);
    }
}

// ---- the touch relay ---------------------------------------------------------------
// The seat's area on the TV: its zone, or for a game held on its side, its
// strip of the width (slot 0 on the right), as StageKit.touch reads it.
function _area(seat) {
    const L = $('minigame-layer').getBoundingClientRect();
    // A board game: the whole board is everybody's (only whoever is up can tap).
    if (_on.board) return { x: L.left, y: L.top, w: L.width, h: L.height };
    // A side-on game (Block Party, Sack Race…) gives each seat a strip of the
    // width, slot 0 on the right (StageKit.touch's split 'x'): a half each at two.
    if (orientationOf(_on.type) === 'sideon') {
        const w = L.width / _on.n;
        return { x: L.left + (_on.n - 1 - seat) * w, y: L.top, w, h: L.height };
    }
    const z = Layout.zonesFor(_on.n, L.width, L.height)[seat];
    return z ? { x: L.left + z.rect.x, y: L.top + z.rect.y, w: z.rect.w, h: z.rect.h } : { x: L.left, y: L.top, w: L.width, h: L.height };
}

/** Where a pad point (x, y in 0–1, pad aspect a = w/h) lands on the TV for `seat`. */
export function map(seat, x, y, a) {
    const r = _area(seat);
    // The biggest box of the pad's shape that fits in the area, centred.
    let w = r.w, h = r.w / a;
    if (h > r.h) { h = r.h; w = r.h * a; }
    const ox = r.x + (r.w - w) / 2, oy = r.y + (r.h - h) / 2;
    return { x: ox + x * w, y: oy + y * h };
}

/** The pad point (0–1) that lands on TV point (px, py) for `seat` (probes). */
export function unmap(seat, px, py, a) {
    const r = _area(seat);
    let w = r.w, h = r.w / a;
    if (h > r.h) { h = r.h; w = r.h * a; }
    return { x: (px - (r.x + (r.w - w) / 2)) / w, y: (py - (r.y + (r.h - h) / 2)) / h };
}

function _fire(el, type, seat, p) {
    try {
        el.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, composed: true, pointerId: PID0 + seat, pointerType: 'touch',
            isPrimary: true, clientX: p.x, clientY: p.y, buttons: type === 'pointerup' ? 0 : 1,
        }));
    } catch (e) { /* the game came down under us */ }
}

// ---- fair timing: who-tapped-first games ----------------------------------------
// The TV judges a touch by when it arrives, and a phone on cellular through the
// relay arrives later than one on the TV's Wi-Fi. In these games every touch is
// held until the same lag after the finger came down: the slowest phone's (as
// Room measures it, half the round trip), capped. Everyone plays with that lag
// and nobody gets the faster network's head start.
export const FAIR = new Set(['snapstrike', 'highnoon', 'sortrush', 'gridrecall', 'rhythmforge']);
const FAIR_MAX_MS = 200;
/** Where the lag comes from (Room's measure; a probe can swap in its own). */
export const fairness = { oneWay: seat => Room.oneWay?.(seat) ?? null };
/** How long to hold a touch from `seat` before it goes to the game (ms). */
export function holdFor(seat) {
    const on = _on;
    if (!on || !FAIR.has(on.type)) return 0;
    const lag = s => Math.min(FAIR_MAX_MS, Math.max(0, fairness.oneWay(s) ?? 0));
    // seat is a game player; the lag is its phone's (room seat on.sat[...]).
    let worst = 0;
    for (let s = 0; s < on.n; s++) worst = Math.max(worst, lag(on.sat[s]));
    return Math.max(0, worst - lag(on.sat[seat]));
}

/** A PAD message from a room seat's phone (Room 'pad'); f is the finger (1: a two-thumb game's second thumb). */
export function pad(roomSeat, k, x, y, a, f = 0) {
    const on = _on;
    if (!on || on.done) return;
    // From here on, seat is the game's player (a turn seats only some of the room).
    const seat = on.sat.indexOf(roomSeat);
    if (seat < 0) return;
    // A quiz is answered with the phone's buttons (ANS), a relay driven by its controller (KEY), never by touching the TV.
    if ((on.quiz || on.relay) && k !== 'ready') return;
    if (k !== 'ready') {
        const hold = holdFor(seat);
        if (hold >= 2) { setTimeout(() => { if (_on === on && !on.done) _deliver(on, seat, k, x, y, a, f); }, hold); return; }
    }
    _deliver(on, seat, k, x, y, a, f);
}

// ---- relays: whoever is up drives the game with their phone's controller ----------
// A key from a room seat's phone is pressed on the TV as the keyboard would, but
// only for the player whose go it is (board/Turn.js). A key still held when the
// go passes on (or the game ends) is let go.
export function key(roomSeat, code, down) {
    const on = _on;
    if (!on || on.done || !on.relay) return;
    const g = on.sat.indexOf(roomSeat);
    if (g < 0) return;
    _keysFor(on, Turn.seat());
    if (down && !_mayAct(g)) return;
    const held = on.keys.get(g) || new Set();
    if (down) held.add(code); else if (!held.delete(code)) return;
    on.keys.set(g, held);
    _press(code, down);
}
function _press(code, down) {
    try { window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true })); } catch (e) {}
}
// Let go of every key held by anyone but `up`.
function _keysFor(on, up) {
    on.keys.forEach((held, g) => { if (g !== up) { held.forEach(c => _press(c, false)); held.clear(); } });
}

function _deliver(on, seat, k, x, y, a, f) {
    if (k === 'ready') {
        if (!on.launched) on.early.add(seat);
        else try { MinigameManager.setReady(seat); } catch (e) {}
        return;
    }
    const p = map(seat, x, y, a);
    if (on.board) return _boardPad(on, seat, k, p);
    // Each finger is its own pointer on the TV (a two-thumb game takes two).
    const key = seat + (f ? FINGER2 : 0);
    if (k === 'down') {
        // A down while one is held (a lost up): finish the old touch first.
        if (on.targets.has(key)) _fire(on.targets.get(key), 'pointerup', key, on.down.get(key));
        const el = document.elementFromPoint(p.x, p.y);
        if (!el) return;
        on.targets.set(key, el);
        on.down.set(key, p);
        _inGame(el) ? on.soon.delete(key) : on.soon.add(key);
        _fire(el, 'pointerdown', key, p);
    } else {
        const el = on.targets.get(key);
        if (!el) return;
        on.down.set(key, p);
        _fire(el, k === 'up' ? 'pointerup' : 'pointermove', key, p);
        if (k === 'up') { on.targets.delete(key); on.soon.delete(key); }
    }
}
// A thumb already down when the game starts (everybody's is, during 3-2-1) landed on the countdown, and the game
// never heard of it: steering did nothing until you let go and pressed again. At GO, press it again for them.
// Only for thumbs that steer or hold: a resting thumb must not fire the gun in High Noon.
// The game's own screen is there a moment after GO: a child of the layer that wasn't there before the round.
let _fixed = new Set();
const _inGame = el => {
    const L = $('minigame-layer');
    while (el && el.parentElement !== L) el = el.parentElement;
    return !!state.mgActive && !!el && !_fixed.has(el) && el.id !== 'mg-ready-board' && el.id !== 'mg-load-cover';
};
setInterval(() => {
    const on = _on;
    if (!on || !on.soon.size || on.board || !state.mgActive || !['thumb', 'dual'].includes(MG_PROFILE[on.type]?.control)) return;
    [...on.soon].forEach(key => {
        const p = on.down.get(key), el = p && document.elementFromPoint(p.x, p.y);
        if (!el || !_inGame(el)) return;
        on.soon.delete(key);
        _fire(on.targets.get(key), 'pointerup', key, p);
        on.targets.set(key, el);
        _fire(el, 'pointerdown', key, p);
    });
}, 60);

export function init() {
    Room.on('pad', (seat, k, x, y, a, f) => pad(seat, k, x, y, a, f));
    // A quiz's answer from a room seat's phone, to the game's player.
    Room.on('key', (roomSeat, k, down) => key(roomSeat, k, down));
    Room.on('ans', (roomSeat, id, a) => { const g = _on && !_on.done ? _on.sat.indexOf(roomSeat) : -1; if (g >= 0) Secret.answered(g, id, a); });
    Room.on('closed', () => abort());
}
