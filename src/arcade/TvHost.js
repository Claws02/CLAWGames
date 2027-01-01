// ============================================================
// TV HOST — the big screen: an iPad, a TV, a laptop. It opens a room with no
// seat of its own and then only shows things: who's in, the film of the next
// game with how to play it, the game itself, the scores.
//
// It has no buttons to run the room. The CAPTAIN does that from their phone
// (Captain.js): Room hands each thing they tap to OPS below, which is the whole
// list of what can be done. After every change the captain's phone is sent what
// it may do next (_control). Room decides who the captain is, and finds another
// if that phone goes quiet.
//
//   lobby → (wheel) → intro (film, what it is, controls, who's ready)
//         → play → result → intro → … → final
// ============================================================
import * as Room from '../net/Room.js';
import * as Wheel from './Wheel.js';
import * as Vetoes from './Vetoes.js';
import * as Toast from './Toast.js';
import { MG_INFO, MG_NET_INFO, MG_PARALLEL } from '../claw-core/config/MinigameRegistry.js';
import { rulesHTML, drinkLine, NET_COLORS, showDrinks } from './Together.js';
import * as DrinkCard from './DrinkCard.js';
// Namespace, not named: a phone with an older cached Together.js still boots.
import * as Together from './Together.js';
import * as Characters from './Characters.js';
import * as TvLive from './TvLive.js';
import * as Mix from './Mix.js';
import * as Biz from './Biz.js';
import * as Drinks from './Drinks.js';
import * as Settings from './Settings.js';
import * as Intro from './Intro.js';

const $ = id => document.getElementById(id);
const MEDALS = ['🥇', '🥈', '🥉'];
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

let _show = null, _current = () => '', _close = () => {};
// Mini Golf's four-minute rounds (twice over on a passed phone) stall a
// party's pace; it keeps its own clubhouse mode.
const GAMES = MG_PARALLEL.filter(t => t !== 'minigolf');
let _played = [];          // this room's games so far: nothing repeats until all have been
let _round = null;         // the round on, as Room announced it: { type, n, tv, sat }
let _at = 'lobby';         // lobby | wheel | intro | play | result | final
let _last = '';            // the last game dealt, for PLAY IT AGAIN
let _wait = [];            // who the round is waiting for

export const active = () => Room.isHost() && Room.isTv();
/** Where the big screen is (probes). */
export const at = () => _at;

export function init(show, current, close) {
    _show = show; _current = current; _close = close || _close;
    $('btn-net-tv').addEventListener('click', start);

    Room.on('roster', () => { if (active()) { _paint(); _control(); } });
    Room.on('captain', (i, name) => { if (active()) { if (name) Toast.show(`👑 ${name} is the captain`); _paint(); _control(); } });
    Room.on('hat', () => { if (active()) _control(); });
    Room.on('round', r => { if (active()) { _round = r; _wait = []; _go('intro'); _paintIntro(); } });
    Room.on('readyCount', (k, n, missing = []) => { if (active() && _at === 'intro') { _wait = missing; _paintReady(k, n); _control(); } });
    Room.on('go', () => { if (active()) { _wait = []; _go('play'); _paintPhones(); _raceBoard(true); } });
    Room.on('tvgo', L => { if (active()) { _go('play'); Intro.stop(); TvLive.play(L.type, r => { if (!r) { Room.cancelRound(); Toast.show("That one didn't start. Pick another!"); _lobby(); } }, { on: L }); } });
    Room.on('scoreCount', (k, n, missing = []) => { if (active()) { _wait = missing; _paintPhones(k, n); _control(); } });
    Room.on('result', r => { if (active()) { _go('result'); _paintResult(r); } });
    Room.on('cmd', (op, arg) => { if (active()) run(op, arg); });
    Room.on('react', (seat, e) => { if (active()) _float(seat, e); });
    // A reloaded big screen reopened its room (Together's REOPEN button).
    Room.on('resumed', () => { if (!active()) return; _fresh(); document.body.classList.add('tv'); _lobby(); });
}

async function start() {
    $('net-hint').textContent = 'Opening a room…';
    try { await Room.host([], { tv: true }); Biz.mark('room'); }
    catch (e) { $('net-hint').textContent = "Couldn't open a room. Check your connection and try again."; return; }
    $('net-hint').textContent = '';
    _fresh();
    document.body.classList.add('tv');
    _lobby();
}
function _fresh() { _played = []; _round = null; _last = ''; _wait = []; Vetoes.reset(); }

/** Leaving the room (back, or the room closing). */
export function stop() { Intro.stop(); document.body.classList.remove('tv'); _at = 'lobby'; }

// ---- what the captain can do ---------------------------------------------------------
// Each op checks that it makes sense now, so a late or repeated tap does nothing.
const _busy = () => _at === 'intro' || _at === 'play';
const OPS = {
    /** Pick a game: straight to its film and how to play it. */
    game: t => { if (_list().some(g => g[0] === t)) _deal(t); },
    surprise: () => _deal(_surprise()),
    wheel: () => _spin(),
    /** Everyone's had long enough: start without whoever isn't ready. */
    start: () => { if (_at === 'intro') Room.startNow(); },
    /** Not this one: back to choosing, nothing scored. */
    skip: () => { if (TvLive.wrapping()) return; if (_busy() || _at === 'wheel') { _stopGame(); _lobby(); } },
    /** That's long enough: score it as it stands. (A game the big screen runs itself has no score until it's over.) */
    end: () => { if (_at === 'play' && _canEnd()) { if (Room.simRound?.()) import('../games/live/Host.js').then(H => H.finish()); else Room.finishNow(); } },
    /** The same game over, with no film this time. */
    again: () => { if (TvLive.wrapping()) return; const t = _busy() && _round ? _round.type : _last; if (t) _deal(t, true); },
    room: () => { if (!_busy()) _lobby(); },
    final: () => { if (!_busy()) _final(); },
    fresh: () => { if (_busy()) _stopGame(); Room.resetScores(); _played = []; _lobby(); },
    mix: a => { if (a?.preset) _mix.setPreset(a.preset); else if (a?.kind) _mix.toggle(a.kind, a.id); },
    drink: on => { if (Drinks.allowed()) Room.setDrinking(!!on); },
    cheers: () => DrinkCard.hide(),
    sound: on => Settings.sound?.(!!on),
    remove: i => Room.remove(i),
    captain: i => Room.makeCaptain(i),
    hat: yes => Room.answerHat(!!yes),
    close: () => _close(),
    /** An emptier message than we know: the next sensible thing. */
    next: () => { if (_at === 'intro') Room.startNow(); else if (!_busy()) _deal(_surprise()); },
};
export function run(op, arg) {
    if (!active() || !Object.hasOwn(OPS, op)) return false;
    try { OPS[op](arg); } catch (e) { console.error('[tv]', op, e); }
    _control();
    return true;
}
const _canEnd = () => !!_round && !_round.tv;
function _stopGame() {
    _raceBoard(false);
    TvLive.abort();
    Room.cancelRound();
    _round = null;
}

// What the captain's phone is told: where we are, and everything on offer. Small
// enough to send on every change (about 1.5 KB with every game in it).
function _control() {
    if (!active()) return;
    const names = Room.seats();
    Room.sendControl({
        at: _at, n: names.length, r: _round?.n || 0, cur: _busy() ? _round?.type || '' : '', tv: !!_round?.tv,
        last: _last, wait: _wait.slice(0, 12), end: _at === 'play' && _canEnd(),
        games: _list(), mix: { preset: _mix.state.preset, genres: _mix.state.genres, lengths: _mix.state.lengths },
        drink: Drinks.allowed() ? Room.mode() === 'drinking' : null, cheers: DrinkCard.isOpen(),
        sound: Settings.soundOn ? Settings.soundOn() : null, pts: Room.totals().some(Boolean), hat: Room.hat?.() || null,
    });
}

// ---- which games ---------------------------------------------------------------------
// The big screen's mix (Mix.js): which kind of games SURPRISE US and the wheel deal, kept on this device.
const _mix = Mix.create('tv');
// The big screen runs every game it can for this room; the phones play their own
// copy only of the games it can't seat the room for (every phone at once).
// A shared phone keeps the memorable games out of the draw (Together.fairPool).
const _onTv = (type, any = false) => TvLive.fits(type, Room.seats().length, any);
const _phoneGames = () => (Together.fairPool ? Together.fairPool(GAMES) : GAMES.slice()).filter(t => !_onTv(t));
const _base = () => [...TvLive.pool(), ..._phoneGames()];
/** Every game the captain can pick now: [type, how many play, 1 if on every phone, 1 if played], everybody-plays first. */
function _list() {
    const n = Room.seats().length;
    if (n < 2) return [];
    TvLive.pool();   // fills GAMES
    const tv = TvLive.GAMES.filter(t => _onTv(t, true)).map(t => [t, TvLive.seatsFor(t, n, true), 0]);
    const on = new Set(tv.map(g => g[0]));
    const all = [...tv, ..._phoneGames().filter(t => !on.has(t)).map(t => [t, n, MG_INFO[t].room ? 0 : 1])].map(g => [...g, _played.includes(g[0]) ? 1 : 0]);
    return [...all.filter(g => g[1] >= n), ...all.filter(g => g[1] < n).sort((a, b) => b[1] - a[1])];
}
function _pool() {
    const n = Room.seats().length;
    let games = _mix.filter(_base());
    if (!games.length) games = _base();
    // In a big room, deal games that everybody is in (while there are a few to choose from).
    const all = games.filter(t => !_onTv(t) || TvLive.seatsFor(t, n) >= n);
    if (n > 4 && all.length >= 3) games = all;
    const left = games.filter(t => !_played.includes(t));
    return Mix.balance(left.length ? left : games, _played[_played.length - 1]);
}
/** The games SURPRISE US and the wheel deal from now (probes). */
export const pool = () => _pool();
const _surprise = () => { const p = _pool().filter(t => t !== _last); const q = p.length ? p : _pool(); return q[Math.floor(Math.random() * q.length)]; };

// Put a game up. quick: straight in, without the film (PLAY IT AGAIN).
function _deal(type, quick = false) {
    DrinkCard.hide();
    if (!type) return Toast.show('No game fits this room yet.');
    if (Room.seats().length < 2) return Toast.show('Need at least 2 players.');
    if (_busy()) _stopGame();
    if (_played.length >= _base().length) _played = [];
    const tv = _onTv(type, true);
    if (!Room.startRound(type, tv ? { tv: true, sat: TvLive.turnOf(type) } : {})) { Toast.show(Room.roomNeeds(type) || "That one can't start right now."); return _lobby(); }
    if (!_played.includes(type)) _played.push(type);
    _last = type;
    if (quick) Room.startNow();
}

function _spin() {
    DrinkCard.hide();
    if (_busy()) _stopGame();
    if (Room.seats().length < 2) return Toast.show('Need at least 2 players.');
    _go('wheel');
    _show('wheel', false);
    Wheel.open(type => _deal(type), _pool, () => `ROUND ${(_round?.n || 0) + 1}`, { auto: true });
}

// ---- the screens ---------------------------------------------------------------------
function _go(at) { _at = at; if (at !== 'intro') _wait = []; setTimeout(_control, 0); }
function _lobby() { DrinkCard.hide(); Intro.stop(); _go('lobby'); _show('tvroom', false); _paint(); }

// ---- reactions ---------------------------------------------------------------
// An emoji rises from the sender's row where one is on screen, and otherwise
// from their slot along the bottom (seat order, left to right).
function _float(seat, e) {
    let layer = $('tv-reacts');
    if (!layer) {
        layer = document.createElement('div');
        layer.id = 'tv-reacts';
        layer.className = 'tv-reacts';
        layer.setAttribute('aria-hidden', 'true');
        document.body.appendChild(layer);
    }
    const row = [...document.querySelectorAll(`.tv-screen:not([hidden]) .st-row[data-seat="${seat}"]`)][0];
    const el = document.createElement('span');
    el.className = 'tv-react';
    el.textContent = e;
    el.style.setProperty('--c', NET_COLORS[seat % NET_COLORS.length]);
    if (row) {
        const r = row.getBoundingClientRect();
        el.style.left = `${r.left + 30 + Math.random() * Math.min(160, r.width - 60)}px`;
        el.style.top = `${r.top + r.height / 2}px`;
        row.classList.remove('bump'); void row.offsetWidth; row.classList.add('bump');
    } else {
        const n = Math.max(1, Room.seats().length);
        el.style.left = `${((seat + 0.5) / n) * 100}%`;
        el.style.top = '92%';
    }
    layer.appendChild(el);
    setTimeout(() => el.remove(), 2600);
}

// The join link: this page, without the TV's own query, plus ?join=CODE.
function _joinUrl() {
    const q = new URLSearchParams(location.search);
    const keep = q.get('net') ? `&net=${q.get('net')}` : '';
    return { show: `${location.host}${location.pathname.replace(/index\.html$/, '')}`, href: `${location.origin}${location.pathname}?join=${Room.code()}${keep}` };
}

// The join link as a QR code. The encoder (vendor/qrcode.js, MIT) loads on
// first use; without it the TV still shows the address and the code.
let _qrLib = null, _qrFor = '';
function _loadQr() {
    return _qrLib ||= new Promise((ok, no) => {
        if (window.qrcode) return ok(window.qrcode);
        const s = document.createElement('script');
        s.src = 'vendor/qrcode.js';
        s.onload = () => (window.qrcode ? ok(window.qrcode) : no());
        s.onerror = no;
        document.head.appendChild(s);
    });
}
function _paintQr(href) {
    if (!Room.code() || _qrFor === href) return;
    _qrFor = href;
    _loadQr().then(qrcode => {
        if (_qrFor !== href) return;
        const qr = qrcode(0, 'M');
        qr.addData(href);
        qr.make();
        $('tv-qr').innerHTML = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
        $('tv-qr').hidden = false;
    }).catch(() => { _qrLib = null; _qrFor = ''; });
}

// A player's face in their seat colour, or the phone emoji for a build or a
// player that sent no character (and 💤 while away).
function _dot(i, away) {
    const char = Room.seats()[i]?.char, hex = NET_COLORS[i % NET_COLORS.length];
    if (away || !char || !Characters.faceHTML) return away ? '💤' : '📱';
    try { return Characters.faceHTML(char, parseInt(hex.slice(1), 16)); } catch (e) { return '📱'; }
}

// The line that says who's running things, on every screen here.
function _captainLine(doing) {
    const i = Room.captainSeat(), s = Room.seats()[i];
    return s ? `<span class="tv-crown">👑</span> <b>${esc(s.name)}</b> ${doing}` : '';
}
function _rows(host, names, extra, away = []) {
    const cap = Room.captainSeat();
    host.classList.toggle('many', names.length > 6);
    host.innerHTML = names.map((name, i) => i).sort((a, b) => (extra?.order ? extra.order[a] - extra.order[b] : a - b)).map(i =>
        `<div class="st-row${away[i] ? ' away' : ''}" data-seat="${i}"><span class="st-place">${extra ? extra.place[i] : ''}</span>` +
        `<span class="st-dot" style="background:${NET_COLORS[i % NET_COLORS.length]}">${_dot(i, away[i])}</span>` +
        `<span class="st-name">${esc(names[i])}${i === cap ? ' 👑' : ''}${away[i] ? ' <small>away</small>' : ''}</span>` +
        `<span class="st-pts bfont">${extra ? extra.pts[i] : Room.totals()[i] || ''}</span></div>`).join('');
}

function _paintRules() {
    const html = Room.mode() === 'drinking' ? rulesHTML(Room.rules()) : '';
    document.querySelectorAll('.tv-rules').forEach(el => { el.innerHTML = html; el.hidden = !html; });
    document.querySelectorAll('.tv-mode').forEach(el => { el.textContent = '🍺 DRINKING MODE'; el.hidden = Room.mode() !== 'drinking'; });
}

export function repaint() { _paint(); }

function _paint() {
    _paintRules();
    if (_at === 'intro') _paintFaces();
    if (_at === 'result' || _at === 'final') $('tvx-cap').innerHTML = _captainLine('is picking the next game');
    if (_current() !== 'tvroom') return;
    const u = _joinUrl(), seats = Room.seats(), n = seats.length;
    $('tv-url').textContent = u.show;
    $('tv-url').title = u.href;
    $('tv-code').textContent = Room.code() || '····';
    _paintQr(u.href);
    _rows($('tv-seats'), seats.map(s => s.name), null, seats.map(s => s.away));
    // Twelve places, so it's plain there's room for more.
    $('tv-seats').classList.add('many');
    $('tv-seats').insertAdjacentHTML('beforeend', '<div class="st-empty" aria-hidden="true"></div>'.repeat(Math.max(0, Room.MAX_SEATS - n)));
    $('tv-n').textContent = n ? `${n} IN` : 'WHO\'S IN?';
    $('tv-cap').innerHTML = !n ? 'The first phone in is the <b>captain</b> and runs everything from there.'
        : n < 2 ? _captainLine('is the captain. One more player and you can start!')
        : _captainLine('is picking a game on their phone');
}

// ---- the intro: the film, what it is, what your thumb does, who's ready ---------------
const _room = type => !!MG_INFO[type]?.room;
function _paintIntro() {
    const r = _round;
    _show('tvround', false);
    _paintRules();
    _raceBoard(false);
    $('scr-tvround').classList.remove('playing');
    Intro.paint($('tvr-intro'), r.type, { phones: !r.tv && !_room(r.type), big: true,
        who: r.sat ? `${r.sat.map(i => Room.seats()[i]?.name).join(', ')} play this one. Everyone else watches.` : '' });
    _paintFaces();
    _paintReady(0, 0);
}
function _paintReady(k, n) {
    if (_current() !== 'tvround') return;
    _paintFaces();
    $('tvr-status').innerHTML = n && k >= n ? 'HERE WE GO!' : 'TAP <b>I\'M READY</b> ON YOUR PHONE';
}
function _paintFaces() {
    const ready = Room.readySeats?.() || [], sat = _round?.sat, seats = Room.seats();
    $('tvr-faces').innerHTML = seats.map((s, i) => `<div class="ti-face${ready[i] ? ' on' : ''}${s.away ? ' away' : ''}${sat && !sat.includes(i) ? ' out' : ''}">` +
        `<span class="st-dot" style="background:${NET_COLORS[i % NET_COLORS.length]}">${_dot(i, s.away)}</span><b>${esc(s.name)}</b></div>`).join('');
}
// Every phone is playing its own copy: the big screen says so, and who's finished.
function _paintPhones(k = 0, n = 0) {
    if (_current() !== 'tvround') return;
    if (!$('scr-tvround').classList.contains('playing')) { $('scr-tvround').classList.add('playing'); Intro.fit(); }
    $('tvr-status').innerHTML = `🎮 LOOK AT YOUR PHONE!${n && k ? ` <small>${k} of ${n} finished</small>` : ''}`;
    const late = new Set(_wait.map(w => w.replace(/ 💤$/, '')));
    document.querySelectorAll('#tvr-faces .ti-face').forEach((f, i) => f.classList.toggle('on', !!n && !late.has(Room.seats()[i]?.name)));
}

function _places(scores) {
    const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
    const place = [];
    order.forEach((seat, k) => { place[seat] = k && scores[seat] === scores[order[k - 1]] ? place[order[k - 1]] : k; });
    return place;
}
const _orderOf = scores => { const o = []; scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b).forEach((seat, k) => { o[seat] = k; }); return o; };

// A time trial's racers report where they are (Room ghosts): the TV shows the
// running order, finishers first by time, then by how far along.
let _raceTimer = 0;
function _raceBoard(on) {
    clearInterval(_raceTimer); _raceTimer = 0;
    const box = $('tvr-race');
    box.hidden = true; box.innerHTML = '';
    if (!on) return;
    _raceTimer = setInterval(() => {
        if (!active() || _current() !== 'tvround') return _raceBoard(false);
        const now = performance.now(), names = Room.seats().map(s => s.name);
        const rows = Room.ghosts().filter(g => now - g.at < 4000 && g.s && typeof g.s.p === 'number')
            .map(g => ({ seat: g.seat, done: +g.s.done || 0, p: +g.s.p || 0 }))
            .sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.p - a.p));
        box.hidden = !rows.length;
        box.innerHTML = rows.map(x => `<li><i style="background:${NET_COLORS[x.seat % NET_COLORS.length]}"></i>${esc(names[x.seat] || '')}` +
            `<b>${x.done ? `🏁 ${x.done.toFixed(1)}s` : `${Math.round(Math.min(1, x.p) * 100)}%`}</b></li>`).join('');
    }, 500);
}

function _paintResult(r) {
    Biz.mark('finish');
    _raceBoard(false);
    Intro.stop();
    _round = null;
    _show('tvresult', false);
    _paintRules();
    $('tvx-game').textContent = `${MG_INFO[r.type].icon} ${MG_INFO[r.type].title}`;
    $('tvx-title').textContent = r.title ? r.title : r.winner < 0 ? "IT'S A TIE!" : `${r.names[r.winner].toUpperCase()} WINS!`;
    $('tvx-sub').textContent = 'The night so far';
    const d = r.drinks, place = _places(r.totals);
    _rows($('tvx-rows'), r.names, {
        order: _orderOf(r.totals),
        place: place.map(p => MEDALS[p] || p + 1),
        // The night's points, and what this round was worth. 👀: watched this one.
        pts: r.totals.map((t, i) => `${t}<small>${r.sat && !r.sat.includes(i) ? '👀' : `+${r.pay[i]}`}${d ? ` · 🍺 ${d.sips[i]}` : ''}</small>`),
    });
    $('tvx-cap').innerHTML = _captainLine('is picking the next game');
    const box = $('tvx-drinks');
    box.hidden = !d;
    // The whole room sees the call, big, until the captain moves on.
    if (d) {
        showDrinks(r);
        const drinkers = r.names.map((n, i) => (d.sips[i] ? `<div class="sip-row"><b>${esc(n)}</b> drinks <span class="bfont">${d.sips[i]}</span> ${d.sips[i] === 1 ? 'sip' : 'sips'}</div>` : '')).join('');
        box.innerHTML = `<div class="panel-h bfont">🍺 Drinks</div>${drinkers}<p>${drinkLine(r)}</p>`;
    }
    _control();
}

function _final() {
    DrinkCard.hide();
    _go('final');
    const names = Room.seats().map(s => s.name), totals = Room.totals();
    _show('tvresult', false);
    _paintRules();
    const best = Math.max(0, ...totals);
    const top = names.filter((_, i) => totals[i] === best);
    $('tvx-game').textContent = 'FINAL SCORES';
    $('tvx-title').textContent = top.length === 1 ? `🏆 ${top[0].toUpperCase()} IS THE CHAMP!` : '🏆 A SHARED CROWN!';
    $('tvx-sub').textContent = `${names.length} players`;
    _rows($('tvx-rows'), names, { order: _orderOf(totals), place: _places(totals).map(p => MEDALS[p] || p + 1), pts: totals.map(t => `${t}`) });
    $('tvx-drinks').hidden = true;
    $('tvx-cap').innerHTML = _captainLine('can keep going, or start a new night');
}
