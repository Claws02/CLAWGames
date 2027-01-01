// ============================================================
// CAPTAIN — the one phone that runs the room.
//
// With a big screen (an iPad, a TV), that screen only shows things: everything
// is done from here. The big screen says what's on offer (Room 'ctl', built by
// TvHost._control) and each tap goes back as Room.command(op, arg), which only
// the captain's phone may send. In a room with no big screen the phone that
// opened it is the captain, and the same taps run the room right here (LOCAL).
//
//   the PANEL   while choosing: SURPRISE US, the wheel, the same again, every game
//   👑          while a game is on: a button in the corner that opens
//   the SHEET   end it, call it off, start it over; players, drinks, sound, closing
//
// The panel is one element, moved into whichever room screen is up.
// ============================================================
import * as Room from '../net/Room.js';
import { MG_INFO, MG_PARALLEL } from '../claw-core/config/MinigameRegistry.js';
import * as Catalog from './Catalog.js';
import * as Films from './Films.js';
import * as Mix from './Mix.js';
import * as Drinks from './Drinks.js';
import * as Confirm from './Confirm.js';
import * as Share from './Share.js';

const $ = id => document.getElementById(id);
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const title = t => MG_INFO[t]?.title || '';
// What Together lends: surprise() a fair pick, memorable(type), color(i), close(), room() back to the room screen.
let _x = { surprise: () => '', memorable: () => false, color: () => '#fff', close: () => {}, room: () => {} };
let _panel = null, _btn = null, _sheet = null, _sheetAt = '';
let _genre = 'all', _gridKey = '', _sheetKey = '';
let _at = 'lobby', _last = '', _wait = [];      // a room with no big screen: where it's up to

/** Is this phone running the room? */
export const isMe = () => Room.isCaptain() || (Room.isHost() && !Room.isTv());

// ---- what's on offer -------------------------------------------------------------------
/** The room as the captain's phone should show it now, or null (not the captain, or not told yet). */
export function ctl() {
    if (Room.isTv()) return Room.control();
    if (!Room.isHost()) return null;
    const n = Room.seats().length, r = Room.roundOn();
    return {
        at: _at, n, r: r?.n || 0, cur: r?.type || '', tv: false, last: _last, wait: _wait, end: _at === 'play', local: true,
        // [type, how many play, on every phone, played, why not]
        games: [...MG_PARALLEL].sort((a, b) => !!MG_INFO[b].room - !!MG_INFO[a].room).map(t => [t, n, 1, 0, Room.roomNeeds(t) || '']),
        drink: Drinks.allowed() ? Room.mode() === 'drinking' : null, pts: Room.totals().some(Boolean),
    };
}

// ---- doing it --------------------------------------------------------------------------
const LOCAL = {
    game: t => { const why = Room.roomNeeds(t); if (Room.seats().length < 2 || why) return; if (Room.roundOn()) Room.cancelRound(); if (Room.startRound(t)) _last = t; },
    surprise: () => LOCAL.game(_x.surprise()),
    again: () => LOCAL.game(Room.roundOn()?.type || _last),
    start: () => Room.startNow(),
    skip: () => Room.cancelRound(),
    end: () => { if (Room.simRound()) import('../games/live/Host.js').then(H => H.finish()); else Room.finishNow(); },
    fresh: () => { if (Room.roundOn()) Room.cancelRound(); Room.resetScores(); },
    drink: on => { if (Drinks.allowed()) Room.setDrinking(!!on); },
    remove: i => Room.remove(i),
    close: () => _x.close(),
};
/** Do something to the room, from this phone. */
export function op(name, arg = null) {
    if (!isMe()) return;
    try { navigator.vibrate?.(12); } catch (e) {}
    if (Room.isTv()) Room.command(name, arg); else LOCAL[name]?.(arg);
    setTimeout(paint, 30);
}

// ---- the panel -------------------------------------------------------------------------
function _build() {
    if (_panel) return;
    _panel = document.createElement('div');
    _panel.className = 'panel cap-panel';
    _panel.id = 'cap-panel';
    _panel.innerHTML =
        `<div class="cap-head"><span class="bfont">👑 YOU'RE THE CAPTAIN</span><button class="ghost-btn bfont" id="btn-cap-room">⚙ ROOM</button></div>` +
        `<div class="cap-ask" id="cap-ask" hidden></div>` +
        `<button class="go-btn bfont cap-cheers" id="btn-cap-cheers" hidden>🍺 DRINKS DONE, MOVE ON</button>` +
        `<p class="cap-note" id="cap-note" hidden></p><div class="cap-share" id="cap-share" hidden></div>` +
        `<div class="cap-main"><button class="go-btn bfont" id="btn-cap-surprise">🎲 SURPRISE US</button>` +
        `<div class="cap-two"><button class="ghost-btn bfont" id="btn-cap-wheel">🎡 SPIN THE WHEEL</button><button class="ghost-btn bfont" id="btn-cap-again"></button></div></div>` +
        `<div class="cap-pick"><div class="panel-h bfont">Or pick a game</div><div class="cap-chips" id="cap-chips"></div><div class="cap-grid" id="room-games"></div></div>`;
    _panel.addEventListener('click', ev => {
        const b = ev.target.closest('button, .card');
        if (!b) return;
        if (b.id === 'btn-cap-room') return openSheet('room');
        if (b.dataset.genre) { _genre = b.dataset.genre; _gridKey = ''; return paint(); }
        if (b.dataset.hat) return op('hat', b.dataset.hat === 'yes');
        if (b.classList.contains('blocked') || b.classList.contains('sent')) return;   // once is enough
        const o = b.dataset.type ? ['game', b.dataset.type] : { 'btn-cap-surprise': ['surprise'], 'btn-cap-wheel': ['wheel'], 'btn-cap-again': ['again'], 'btn-cap-cheers': ['cheers'] }[b.id];
        if (!o) return;
        b.classList.add('sent'); setTimeout(() => b.classList.remove('sent'), 1500);
        op(...o);
    });
    _btn = document.createElement('button');
    _btn.id = 'btn-cap';
    _btn.className = 'cap-btn';
    _btn.hidden = true;
    _btn.textContent = '👑';
    _btn.setAttribute('aria-label', 'Captain: end, skip or restart this game');
    _btn.addEventListener('pointerdown', e => e.stopPropagation());
    _btn.addEventListener('click', () => openSheet('play'));
    document.body.appendChild(_btn);
}

const _choosing = at => ['lobby', 'wheel', 'result', 'final'].includes(at);

/** Bring this phone's controls up to date with the room. */
export function paint() {
    _build();
    const me = isMe(), c = me ? ctl() : null;
    _paintButton(c);
    _paintIntro(c);
    _paintSheet(c);
    // Which screen wants the panel: the room, or the results.
    const slot = !$('scr-room').hidden ? $('cap-slot-room') : !$('scr-netresult').hidden ? $('cap-slot-result') : null;
    const on = !!c && !!slot && _choosing(c.at);
    _panel.hidden = !on;
    if (!on) return;
    if (_panel.parentElement !== slot) slot.appendChild(_panel);
    const few = c.n < 2, wheel = c.at === 'wheel';
    const ask = $('cap-ask');
    ask.hidden = !c.hat;
    const q = c.hat ? `<b>${esc(c.hat.name)}</b> wants to be captain.<div class="cap-two"><button class="ghost-btn bfont" data-hat="yes">HAND IT OVER</button><button class="ghost-btn bfont" data-hat="no">NO, KEEP IT</button></div>` : '';
    if (ask.dataset.q !== q) { ask.dataset.q = q; ask.innerHTML = q; }
    $('btn-cap-cheers').hidden = !c.cheers;
    const note = few ? 'One more player and you can start.' : wheel ? '🎡 The wheel is spinning on the big screen…' : '';
    $('cap-note').hidden = !note; $('cap-note').textContent = note;
    // The night's final scores are on the big screen: sharing them is done from here.
    const fin = c.at === 'final', share = $('cap-share');
    if (fin && share.hidden) Share.result(share, { title: 'CLAW Games night', big: `${c.n} players, one champion`, recount: true });
    share.hidden = !fin;
    _panel.querySelector('.cap-main').hidden = _panel.querySelector('.cap-pick').hidden = few;
    $('btn-cap-wheel').hidden = !!c.local || wheel;
    const again = $('btn-cap-again');
    again.hidden = !c.last; again.textContent = c.last ? `↻ ${title(c.last).toUpperCase()} AGAIN` : '';
    if (!few) _paintGrid(c);
}

function _paintGrid(c) {
    const games = c.games || [], genreOf = t => Catalog.genreOf(t);
    const shared = !!c.local && Room.sharedPhone();
    const key = JSON.stringify([games, _genre, c.n, c.last, shared]);
    if (key === _gridKey) return;
    _gridKey = key;
    const genres = Object.entries(Catalog.MG_GENRES || {}).filter(([g]) => games.some(x => genreOf(x[0]) === g));
    if (_genre !== 'all' && !genres.some(([g]) => g === _genre)) _genre = 'all';
    $('cap-chips').innerHTML = [['all', { name: 'ALL' }], ...genres].map(([g, G]) => `<button class="mix-chip${_genre === g ? ' on' : ''} g-${g}" data-genre="${g}" aria-pressed="${_genre === g}">${esc(G.name)}</button>`).join('');
    const list = games.filter(x => _genre === 'all' || genreOf(x[0]) === _genre);
    const card = ([t, k, phones, played, why]) => {
        const f = Films.film(t, !!phones), warn = shared && _x.memorable(t);
        return `<button class="card${why ? ' blocked' : ''}${warn ? ' warn' : ''}${played ? ' played' : ''}" data-type="${t}"${warn ? ' title="A shared phone sees the answers to whoever plays second"' : ''}>` +
            (f ? `<img class="cc-pic" src="${f.poster}" alt="" loading="lazy" decoding="async">` : `<span class="cc-pic cc-ico">${MG_INFO[t].icon}</span>`) +
            `<span class="cn">${esc(title(t))}</span>` +
            `<span class="cc-n">${why ? esc(why) : warn ? '⚠ shared phone' : k >= c.n ? '' : `${k} play, ${c.n - k} watch`}${played ? '<i>✓ played</i>' : ''}</span></button>`;
    };
    const everyone = list.filter(x => x[1] >= c.n), some = list.filter(x => x[1] < c.n);
    $('room-games').innerHTML =
        (some.length && everyone.length ? `<div class="cap-sec bfont">EVERYONE PLAYS</div>` : '') + everyone.map(card).join('') +
        (some.length ? `<div class="cap-sec bfont">A FEW PLAY, THE REST WATCH</div>` + some.map(card).join('') : '') ||
        '<p class="hint">No games of this kind fit the room.</p>';
}

// ---- the intro card: start it, or pick something else ------------------------------------
function _paintIntro(c) {
    const box = $('nc-captain');
    if (!box) return;
    const on = !!c && c.at === 'intro';
    box.hidden = !on;
    if (!on) return;
    const w = (c.wait || []).map(x => x.replace(/ 💤$/, ''));
    $('btn-nc-force').textContent = w.length && w.length < 3 ? `▶ START WITHOUT ${w.join(' AND ').toUpperCase()}` : '▶ START NOW';
}

// ---- while a game is on --------------------------------------------------------------------
function _paintButton(c) { _btn.hidden = !(c && c.at === 'play' && $('scr-netresult').hidden); document.body.classList.toggle('cap-on', !_btn.hidden); }

// ---- the sheet -------------------------------------------------------------------------------
/** at: 'play' (the game that's on) or 'room' (players, drinks, sound, the scores, closing). */
export function openSheet(at) {
    if (!isMe()) return;
    closeSheet();
    _sheetAt = at;
    _sheet = document.createElement('div');
    _sheet.className = 'cap-sheet';
    _sheet.id = 'cap-sheet';
    _sheet.setAttribute('role', 'dialog');
    _sheet.setAttribute('aria-modal', 'true');
    _sheet.addEventListener('pointerdown', e => e.stopPropagation());
    _sheet.addEventListener('click', _tap);
    document.body.appendChild(_sheet);
    _sheetKey = '';
    _paintSheet(ctl());
}
export function closeSheet() { _sheet?.remove(); _sheet = null; }

const _switch = (id, on, label, sub = '') => `<button class="cap-row" data-op="${id}" aria-pressed="${!!on}"><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="cap-sw${on ? ' on' : ''} bfont">${on ? 'ON' : 'OFF'}</span></button>`;

function _paintSheet(c) {
    if (!_sheet) return;
    if (!c || (_sheetAt === 'play' && c.at !== 'play')) return closeSheet();
    const seats = Room.seats(), cap = Room.captainSeat();
    const key = JSON.stringify([_sheetAt, c.at, c.cur, c.end, c.mix, c.drink, c.sound, c.pts, cap, seats.map(s => [s.name, s.away, s.me]), c.games?.length]);
    if (key === _sheetKey) return;
    _sheetKey = key;
    const y = _sheet.querySelector('.cap-body')?.scrollTop || 0;
    const big = Room.isTv();
    if (_sheetAt === 'play') {
        _sheet.innerHTML = `<div class="cap-card"><div class="cap-head"><span class="bfont">👑 ${esc(title(c.cur).toUpperCase())} IS ON</span></div><div class="cap-body">` +
            (c.end ? `<button class="go-btn bfont" data-op="end">🏁 END IT NOW<small>Score it as it stands</small></button>` : '') +
            `<button class="ghost-btn bfont" data-op="skip">✕ CALL IT OFF<small>No points, back to picking</small></button>` +
            `<button class="ghost-btn bfont" data-op="again">↻ START IT OVER</button>` +
            (big ? `<button class="ghost-btn bfont" data-op="sheet-room">⚙ PLAYERS AND SETTINGS</button>` : '') +
            `</div><button class="veto-btn bfont cap-x" data-op="x">KEEP PLAYING</button></div>`;
        return;
    }
    _sheet.innerHTML = `<div class="cap-card tall"><div class="cap-head"><span class="bfont">⚙ THE ROOM ${esc(Room.code() || '')}</span></div><div class="cap-body">` +
        `<div class="panel-h bfont">Players</div><div class="cap-people">` +
        seats.map((s, i) => `<div class="cap-person${s.away ? ' away' : ''}"><i style="background:${_x.color(i)}"></i><b>${esc(s.name)}${i === cap ? ' 👑' : ''}${s.away ? ' <small>away</small>' : ''}</b>` +
            (s.me ? '<span class="cap-you">this phone</span>' : `${big ? `<button class="mix-chip" data-op="captain" data-i="${i}">MAKE CAPTAIN</button>` : ''}<button class="mix-chip" data-op="remove" data-i="${i}" aria-label="Remove ${esc(s.name)}">REMOVE</button>`) + `</div>`).join('') + `</div>` +
        (c.mix ? `<div class="panel-h bfont">Which games come up</div><div id="cap-mix"></div>` : '') +
        (c.sound === true || c.sound === false ? _switch('sound', c.sound, '🔊 Sound on the big screen') : '') +
        (c.drink === true || c.drink === false ? _switch('drink', c.drink, '🍺 Drinking mode', 'Losers drink. Know your limits.') : '') +
        (c.pts && big && _choosing(c.at) && c.at !== 'final' ? `<button class="ghost-btn bfont" data-op="final">🏁 SHOW THE FINAL SCORES</button>` : '') +
        (c.pts ? `<button class="ghost-btn bfont" data-op="fresh">🌙 START A NEW NIGHT<small>Everyone back to 0 points</small></button>` : '') +
        `<button class="ghost-btn bfont cap-close" data-op="close">🚪 CLOSE THE ROOM</button>` +
        `</div><button class="veto-btn bfont cap-x" data-op="x">DONE</button></div>`;
    if (c.mix) _paintMix(c);
    _sheet.querySelector('.cap-body').scrollTop = y;
}
// The same picker a party uses, with the taps sent to the big screen, which keeps the mix.
function _paintMix(c) {
    const proxy = { state: { ...c.mix }, setPreset: id => op('mix', { preset: id }), toggle: (kind, id) => op('mix', { kind, id }) };
    Mix.paint($('cap-mix'), proxy, (c.games || []).map(g => g[0]), () => {});
}

async function _tap(ev) {
    if (ev.target === _sheet) return closeSheet();
    const b = ev.target.closest('[data-op]');
    if (!b) return;
    const o = b.dataset.op, i = +b.dataset.i, c = ctl();
    if (o === 'x') return closeSheet();
    if (o === 'sheet-room') return openSheet('room');
    if (o === 'sound') return op('sound', !c?.sound);
    if (o === 'drink') return op('drink', !c?.drink);
    if (o === 'captain') { op('captain', i); return closeSheet(); }
    if (o === 'remove') {
        const mates = Room.phoneOf(i).map(k => Room.seats()[k].name).filter(n => n !== Room.seats()[i].name);
        const who = Room.seats()[i].name;
        // Seats can move while the question is up: find them again by name.
        if (await Confirm.ask(`Remove ${who}${mates.length ? ` (and ${mates.join(', ')} on the same phone)` : ''} from the room?`, 'REMOVE')) { const at = Room.seats().findIndex(s => s.name === who && !s.me); if (at >= 0) op('remove', at); }
        return;
    }
    if (o === 'close') { if (await Confirm.ask('Close the room for everyone?', 'CLOSE IT')) { closeSheet(); op('close'); } return; }
    if (o === 'fresh') { if (await Confirm.ask('Put everyone back to 0 points?', 'NEW NIGHT')) { closeSheet(); op('fresh'); } return; }
    closeSheet();
    op(o);
}

export function init(lend) {
    _x = { ..._x, ...lend };
    _build();
    for (const e of ['ctl', 'captain', 'roster', 'hat']) Room.on(e, () => paint());
    Room.on('closed', () => { closeSheet(); _at = 'lobby'; _last = ''; paint(); });
    // A room with no big screen: this phone keeps track itself.
    const go = at => { _at = at; if (at !== 'intro' && at !== 'play') _wait = []; setTimeout(paint, 0); };
    Room.on('round', r => { _wait = []; if (Room.isHost()) _last = r.type; go('intro'); });
    Room.on('go', () => { _wait = []; go('play'); });
    Room.on('readyCount', (k, n, missing = []) => { _wait = missing; paint(); });
    Room.on('scoreCount', (k, n, missing = []) => { _wait = missing; paint(); });
    Room.on('result', () => go('result'));
    Room.on('cancelled', () => go('lobby'));
    Room.on('dropped', () => go('lobby'));
    Room.on('resumed', () => go('lobby'));
}
/** Another screen came up (main.js's router, and Together's): the panel goes with it. */
export const moved = () => setTimeout(paint, 0);
/** The room screen from the results: choosing again (no big screen). */
export const choosing = () => { if (_at === 'result') _at = 'lobby'; paint(); };
/** Who the round is waiting for (no big screen). */
export const waiting = () => _wait.slice();
