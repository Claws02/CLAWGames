// ============================================================
// TV HOST — the arcade on the big screen. Open the site in Chrome on a
// laptop, cast the tab to the TV, and tap 📺 HOST ON A TV: this tab hosts a
// Play Together room with no seat of its own. Phones join with the code and
// are the controllers.
//
//   tvroom (code + who's in) → wheel → tvround (ready / playing) →
//   tvresult (scores, drinks, rules) → wheel … → final scores
//
// The laptop's mouse drives these screens, and so does the captain (the
// first phone in), whose one button means "do the next thing": spin, play
// the landed game, or spin the next round.
// ============================================================
import * as Room from '../net/Room.js';
import * as Wheel from './Wheel.js';
import * as Vetoes from './Vetoes.js';
import * as Toast from './Toast.js';
import { MG_INFO, MG_NET_INFO, MG_PARALLEL } from '../claw-core/config/MinigameRegistry.js';
import { rulesHTML, drinkLine, NET_COLORS, showDrinks, paintDrinkToggle } from './Together.js';
import * as DrinkCard from './DrinkCard.js';
import * as Confirm from './Confirm.js';
// Namespace, not named: a phone with an older cached Together.js still boots.
import * as Together from './Together.js';
import * as Characters from './Characters.js';
import * as TvLive from './TvLive.js';
import * as Mix from './Mix.js';
import * as Biz from './Biz.js';
import * as Share from './Share.js';

const $ = id => document.getElementById(id);
const MEDALS = ['🥇', '🥈', '🥉', '4️⃣'];
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const descOf = type => (MG_NET_INFO[type] || MG_INFO[type].desc).replace(/^\S+ PAYDAY — [^.]*\.\s*/, '');

let _show = null, _current = () => '';
// Mini Golf's four-minute rounds (twice over on a passed phone) stall a
// party's pace; it keeps its own clubhouse mode.
const GAMES = MG_PARALLEL.filter(t => t !== 'minigolf');
let _played = [];          // this room's games so far: nothing repeats until all have been
let _round = null;

export const active = () => Room.isHost() && Room.isTv();

export function init(show, current) {
    _show = show; _current = current;
    $('btn-net-tv').addEventListener('click', start);
    $('btn-tv-spin').addEventListener('click', spin);
    $('btn-tvx-next').addEventListener('click', spin);
    $('btn-tv-end').addEventListener('click', final);
    $('btn-tvx-end').addEventListener('click', final);
    $('btn-tv-drink').addEventListener('click', () => Room.setDrinking(Room.mode() !== 'drinking'));

    Room.on('roster', () => { if (active()) _paint(); });
    Room.on('round', r => { if (active()) { _round = r; _force(null); _paintRound('Phones: tap I\'M READY'); } });
    Room.on('readyCount', (k, n, missing = []) => { if (active() && k) $('tvr-status').textContent = `${k} of ${n} phones ready${missing.length ? ` · waiting for ${missing.join(', ')}` : ''}…`; });
    Room.on('go', () => { if (active()) { _force(null); $('tvr-status').textContent = '🎮 PLAYING… look at your phones!'; _raceBoard(true); } });
    Room.on('scoreCount', (k, n, missing = []) => { if (active()) $('tvr-status').textContent = `🎮 PLAYING… ${k} of ${n} scores in${missing.length ? ` · waiting for ${missing.join(', ')}` : ''}`; });
    Room.on('stall', (kind, missing) => { if (active()) _force(kind, missing); });
    Room.on('result', r => { if (active()) { _force(null); _paintResult(r); } });
    Room.on('cmd', () => { if (active()) _captain(); });
    Room.on('react', (seat, e) => { if (active()) _float(seat, e); });
    // A reloaded TV tab reopened its room (Together's REOPEN button).
    Room.on('resumed', () => { if (!active()) return; _played = []; _round = null; Vetoes.reset(); document.body.classList.add('tv'); _show('tvroom'); _paint(); });
    $('btn-tvr-force')?.addEventListener('click', () => { if (_forceKind === 'ready') Room.startNow(); else Room.finishNow(); _force(null); });
}

// START / FINISH WITHOUT THEM, once the round has waited on somebody a while.
let _forceKind = null;
function _force(kind, missing = []) {
    _forceKind = kind;
    const b = $('btn-tvr-force');
    if (!b) return;
    b.hidden = !kind;
    const who = (missing.length ? missing.join(', ') : 'them').toUpperCase();
    b.textContent = kind === 'ready' ? `▶ START WITHOUT ${who}` : `⏹ FINISH WITHOUT ${who}`;
}

async function start() {
    $('net-hint').textContent = 'Opening a room for the TV…';
    try { await Room.host([], { tv: true }); Biz.mark('room'); }
    catch (e) { $('net-hint').textContent = "Couldn't open a room. Check your connection and try again."; return; }
    $('net-hint').textContent = '';
    _played = []; _round = null;
    Vetoes.reset();
    document.body.classList.add('tv');
    _show('tvroom');
    _paint();
}

/** Leaving the TV room (back, or the room closing). */
export function stop() { document.body.classList.remove('tv'); }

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

function _rows(host, names, extra, away = []) {
    host.innerHTML = names.map((name, i) =>
        `<div class="st-row${away[i] ? ' away' : ''}" data-seat="${i}"><span class="st-place">${extra ? extra.place[i] : ''}</span>` +
        `<span class="st-dot" style="background:${NET_COLORS[i % NET_COLORS.length]}">${_dot(i, away[i])}</span>` +
        `<span class="st-name">${esc(name)}${i === 0 ? ' <small>captain</small>' : ''}${away[i] ? ' <small>away</small>' : ''}</span>` +
        `<span class="st-pts bfont">${extra ? extra.pts[i] : (Room.totals()[i] || 0)}</span></div>`).join('')
        || '<p class="hint">Nobody yet…</p>';
}

function _paintRules() {
    const html = Room.mode() === 'drinking' ? rulesHTML(Room.rules()) : '';
    document.querySelectorAll('.tv-rules').forEach(el => { el.innerHTML = html; el.hidden = !html; });
    document.querySelectorAll('.tv-mode').forEach(el => { el.textContent = Room.mode() === 'drinking' ? '🍺 DRINKING MODE' : '🎉 PARTY MODE'; });
}

export function repaint() { _paint(); }

function _paint() {
    _paintRules();
    paintDrinkToggle($('btn-tv-drink'));
    if (_current() !== 'tvroom') return;
    const u = _joinUrl();
    $('tv-url').textContent = u.show;
    $('tv-url').title = u.href;
    $('tv-code').textContent = Room.code() || '····';
    _paintQr(u.href);
    const seats = Room.seats();
    _rows($('tv-seats'), seats.map(s => s.name), null, seats.map(s => s.away));
    // Click a player to take them out of the room (and everyone on their phone).
    $('tv-seats').querySelectorAll('.st-row').forEach((row, i) => {
        row.classList.add('tappable');
        row.title = 'Click to remove from the room';
        row.addEventListener('click', async () => {
            const s = Room.seats()[i];
            if (s && await Confirm.ask(`Remove ${s.name} from the room?`, 'REMOVE')) Room.remove(i);
        });
    });
    // What kind of games: a panel above SPIN (built here, so a cached page has it).
    let mixHost = $('tv-mix');
    if (!mixHost) {
        const panel = document.createElement('div');
        panel.className = 'panel mix-panel';
        panel.innerHTML = '<div class="panel-h bfont">What kind of games?</div><div id="tv-mix"></div>';
        $('btn-tv-spin').before(panel);
        mixHost = $('tv-mix');
    }
    Mix.paint(mixHost, _mix, _base(), _paint);
    const dealt = _mix.filter(_base()).length;
    $('btn-tv-spin').disabled = seats.length < 2 || !dealt;
    $('btn-tv-end').hidden = !Room.totals().some(Boolean);
    $('tv-hint').textContent = !dealt ? 'No game fits this mix: switch something on, or pick another mix.'
        : seats.length < 2 ? 'Waiting for at least 2 players…' : `${seats.length} players in · ${dealt} games in the mix. Spin when you're ready!`;
}

// ---- the wheel -------------------------------------------------------------------
// A shared phone in the room keeps the memorable games off the wheel (Together.fairPool).
// The TV's mix (Mix.js): which kind of games its wheel deals, kept on this device.
const _mix = Mix.create('tv');
// Every game the room could be dealt now: phone games, plus the games the TV runs itself when the room fits them (§13).
// TV first: a game the TV can run for this room is dealt on the TV, and the
// phones play their own copy only of the games the TV doesn't run (yet).
const _onTv = type => (TvLive.fits ? TvLive.fits(type) : false);
const _base = () => [...(TvLive.pool ? TvLive.pool() : []),
    ...(Together.fairPool ? Together.fairPool(GAMES) : GAMES.slice()).filter(t => !_onTv(t))];
function _pool() {
    const games = _mix.filter(_base());
    const left = games.filter(t => !_played.includes(t));
    return Mix.balance(left.length ? left : games, _played[_played.length - 1]);
}
/** The games the wheel would deal from now (probes). */
export const pool = () => _pool();

// auto: start the wheel turning as soon as it's up (the captain's button).
function spin(auto = false) {
    DrinkCard.hide();
    if (Room.seats().length < 2) return Toast.show('Need at least 2 players to spin.');
    _show('wheel', false);
    Wheel.open(type => {
        if (_played.length >= _base().length) _played = [];
        // A game the TV runs: on the big screen, the phones are touchpads. Room's RESULT paints the result.
        if (_onTv(type)) {
            _played.push(type);
            return TvLive.play(type, r => { if (!r) { Toast.show('Couldn\'t start that one. Spin again!'); _show('tvroom', false); _paint(); } });
        }
        if (!Room.startRound(type)) { Toast.show('Need at least 2 players.'); _show('tvroom', false); return _paint(); }
        _played.push(type);
    }, _pool, () => `📺 ROUND ${_round ? _round.n + 1 : 1}`);
    if (auto === true) requestAnimationFrame(() => $('btn-spin').click());
}

// The captain's one button.
function _captain() {
    const at = _current();
    if (at === 'tvroom' || at === 'tvresult') return spin(true);
    if (at !== 'wheel') return;
    const play = $('btn-wheel-play');
    if (!$('wheel-result').hidden && play && !play.disabled) play.click();
    else if (!$('btn-spin').disabled) $('btn-spin').click();
}

// ---- round & result --------------------------------------------------------------
function _paintRound(status) {
    const r = _round;
    _show('tvround', false);
    _paintRules();
    $('tvr-round').textContent = `ROUND ${r.n}`;
    $('tvr-icon').textContent = MG_INFO[r.type].icon;
    $('tvr-title').textContent = MG_INFO[r.type].title;
    $('tvr-desc').textContent = descOf(r.type);
    $('tvr-status').textContent = status;
}

function _places(scores) {
    const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
    const place = [];
    order.forEach((seat, k) => { place[seat] = k && scores[seat] === scores[order[k - 1]] ? place[order[k - 1]] : k; });
    return place;
}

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
    _show('tvresult', false);
    _paintRules();
    $('tvx-game').innerHTML = `${MG_INFO[r.type].icon} ${MG_INFO[r.type].title} · round ${r.n}`;
    $('tvx-title').textContent = r.title ? r.title : r.winner < 0 ? 'A TIE!' : `${r.names[r.winner]} WINS!`;
    const d = r.drinks;
    _rows($('tvx-rows'), r.names, {
        place: _places(r.scores).map((p, i) => (r.sat && !r.sat.includes(i) ? '👀' : MEDALS[p] || p + 1)),
        pts: r.totals.map((t, i) => `${t}<small>${r.live ? '' : `${r.scores[i]} pts · `}+${r.pay[i]}${d ? ` · 🍺 ${d.sips[i]}` : ''}</small>`),
    });
    const box = $('tvx-drinks');
    box.hidden = !d;
    // The whole room sees the call, big, until the next spin.
    if (d) showDrinks(r);
    if (d) {
        const drinkers = r.names.map((n, i) => (d.sips[i] ? `<div class="sip-row"><b>${esc(n)}</b> drinks <span class="bfont">${d.sips[i]}</span> ${d.sips[i] === 1 ? 'sip' : 'sips'}</div>` : '')).join('');
        box.innerHTML = `<div class="panel-h bfont">🍺 Drinks</div>${drinkers}<p>${drinkLine(r)}</p>`;
    }
}

function final() {
    DrinkCard.hide();
    const names = Room.seats().map(s => s.name), totals = Room.totals();
    _show('tvresult', false);
    _paintRules();
    const best = Math.max(0, ...totals);
    const top = names.filter((_, i) => totals[i] === best);
    $('tvx-game').textContent = 'FINAL SCORES';
    $('tvx-title').textContent = top.length === 1 ? `🏆 ${top[0]} IS THE CHAMP!` : '🏆 A SHARED CROWN!';
    _rows($('tvx-rows'), names, { place: _places(totals).map(p => MEDALS[p] || p + 1), pts: totals.map(t => `${t}`) });
    $('tvx-drinks').hidden = true;
    Share.result(document.querySelector('#scr-tvresult .tv-side'), { title: 'CLAW Games on the TV', big: `${names.length} players, one champion`, recount: true });
}
