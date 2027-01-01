// ============================================================
// LOOK PICKER — "pick your player": the first thing an online player sees in a
// room. Their character, big, in their colour, with their name on it; the
// twelve characters and twelve colours under it, and who has the taken ones.
//
// Everybody already has a free character and colour when it opens, so one tap
// (THAT'S ME) is enough. A shared phone asks each of its players in turn. It's
// back any time from the room screen (CHANGE), and steps aside for a game.
//
// Built here in JS, not in index.html, so a phone with a cached page has it.
// ============================================================
import * as Room from '../net/Room.js';
import * as Looks from './Looks.js';
import * as Toast from './Toast.js';
import { CHARS, charOf, portraits } from './Characters.js';
import * as T from '../claw-core/net/NetTransport.js';
import { inkOn } from '../claw-core/engine/Ink.js';

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let _el = null, _todo = [], _asked = null, _drawn = '', _timer = 0;
// Asked once per room and tab: a phone that reloads and comes back keeps its look.
const SEEN = 'claw.looked';
const _seen = () => { try { return sessionStorage.getItem(SEEN); } catch (e) { return null; } };
const _see = () => { try { sessionStorage.setItem(SEEN, Room.code() || ''); } catch (e) {} };

export const isOpen = () => !!_el;
// The probes' own rooms (?net=local, one computer) ask only when they say so: most of them are about something else.
const _quiet = () => T.forcedStrategy() === 'local' && !/[?&]looks\b/.test(location.search);
/** New in this room? Then ask every player on this phone. */
export function welcome() {
    if (_quiet()) return false;
    if (_el || !Room.code() || _seen() === Room.code() || !Room.mySeats().length || Room.isWatching?.()) return false;
    _see();
    open(Room.mySeats());
    return true;
}
/** Ask these seats (this phone's), one after the other. */
export function open(seats = Room.mySeats()) {
    const mine = Room.mySeats();
    // An older host hands out no colours, and would ignore the ask.
    _todo = seats.filter(i => mine.includes(i) && Number.isInteger(Room.seats()[i]?.hue)).map(i => ({ i, name: Room.seats()[i].name }));
    if (!_todo.length) return;
    if (!_el) _build();
    _asked = null; _drawn = '';
    _paint();
    _el.querySelector('.look-done').focus({ preventScroll: true });
}
export function close() {
    clearTimeout(_timer);
    if (_el) { _el.remove(); _el = null; }
    _todo = []; _asked = null;
}

function _build() {
    _el = document.createElement('div');
    _el.className = 'look-sheet'; _el.id = 'look-sheet';
    _el.setAttribute('role', 'dialog'); _el.setAttribute('aria-modal', 'true'); _el.setAttribute('aria-labelledby', 'look-h');
    _el.innerHTML = `<div class="look-in">
        <h2 class="look-h bfont" id="look-h"></h2>
        <div class="look-me"><div class="look-big"></div><div class="look-say"><b class="look-name bfont"></b><span class="look-what" role="status"></span></div></div>
        <div class="look-hues" role="group" aria-label="Your colour">${Looks.HUES.map((h, k) =>
            `<button class="look-hue" data-h="${k}" style="--c:${h.hex};--on:${inkOn(h.hex)}"><i></i></button>`).join('')}</div>
        <div class="look-chars" role="group" aria-label="Your character">${CHARS.map(c =>
            `<button class="look-char" data-c="${c.id}"><span class="look-pic"><span class="emoji">${c.icon}</span></span><small></small></button>`).join('')}</div>
        <button class="go-btn bfont look-done">THAT'S ME</button></div>`;
    _el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
        if (b.dataset.h !== undefined) _ask({ hue: +b.dataset.h });
        else if (b.dataset.c) _ask({ char: b.dataset.c });
        else if (b.classList.contains('look-done')) _next();
    });
    document.body.appendChild(_el);
}

// The seat being asked. Seats can move while the sheet is up (somebody left): go by the name on this phone.
function _seat() {
    const t = _todo[0]; if (!t) return -1;
    const mine = Room.mySeats(), seats = Room.seats();
    if (mine.includes(t.i) && seats[t.i]?.name === t.name) return t.i;
    return mine.find(k => seats[k].name === t.name) ?? -1;
}
function _ask(change) {
    const i = _seat(); if (i < 0) return;
    const s = Room.seats()[i];
    _asked = { char: s.char, hue: Looks.hueOf(i), ...(_asked || {}), ...change, at: Date.now() };
    Room.setLook?.(i, { char: _asked.char, hue: _asked.hue });
    try { navigator.vibrate?.(10); } catch (e) {}
    _paint();
}
function _next() {
    const i = _seat(), s = Room.seats()[i];
    if (s) Looks.remember(s.name, { char: _asked?.char || s.char, hue: _asked?.hue ?? Looks.hueOf(i) });
    _todo.shift(); _asked = null; _drawn = '';
    if (_todo.length) { _paint(); _el.querySelector('.look-in').scrollTop = 0; } else close();
}

/** The room changed (Room 'roster'). */
export function repaint() {
    if (!_el) return;
    if (_seat() < 0) { _todo = _todo.slice(1); _asked = null; if (!_todo.length) return close(); }
    const i = _seat(), s = Room.seats()[i];
    // What was asked for has come back, or hasn't: somebody else got there first.
    if (_asked && s) {
        const got = s.char === _asked.char && Looks.hueOf(i) === _asked.hue;
        const by = Room.seats().find((o, k) => k !== i && (o.char === _asked.char || Looks.hueOf(k) === _asked.hue));
        if (got) _asked = null;
        else if (by) { _asked = null; Toast.show(`${by.name} just took that one.`); }
        else if (Date.now() - _asked.at > 4000) _asked = null;
    }
    _paint();
}

function _paint() {
    const i = _seat(), seats = Room.seats(), s = seats[i];
    if (!_el || !s) return;
    const char = _asked?.char || s.char, hue = _asked?.hue ?? Looks.hueOf(i), h = Looks.HUES[hue], $ = q => _el.querySelector(q);
    _el.style.setProperty('--c', h.hex); _el.style.setProperty('--on', inkOn(h.hex));
    $('.look-h').textContent = Room.mySeats().length > 1 ? `${s.name.toUpperCase()}, PICK YOUR PLAYER` : 'PICK YOUR PLAYER';
    $('.look-name').textContent = s.name;
    $('.look-what').textContent = `You're the ${h.name.toLowerCase()} ${charOf(char).name}`;
    $('.look-done').textContent = _todo.length > 1 ? `THAT'S ME. NEXT: ${_todo[1].name.toUpperCase()}` : "THAT'S ME";
    const charBy = new Map(), hueBy = new Map();
    seats.forEach((o, k) => { if (k !== i) { if (o.char) charBy.set(o.char, k); hueBy.set(Looks.hueOf(k), k); } });
    _el.querySelectorAll('.look-hue').forEach((b, k) => {
        const by = hueBy.get(k), on = k === hue;
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-disabled', String(by !== undefined && !on));
        b.setAttribute('aria-label', `${Looks.HUES[k].name}${by !== undefined && !on ? `, taken by ${seats[by].name}` : ''}`);
        b.firstChild.textContent = on ? '✓' : by !== undefined ? seats[by].name[0].toUpperCase() : '';
    });
    _el.querySelectorAll('.look-char').forEach(b => {
        const by = charBy.get(b.dataset.c), on = b.dataset.c === char;
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-disabled', String(by !== undefined && !on));
        // A taken one says whose it is, in their colour.
        const t = b.querySelector('small'), taken = by !== undefined && !on;
        t.textContent = taken ? seats[by].name : charOf(b.dataset.c).name;
        t.style.cssText = taken ? `background:${Looks.colorOf(by, seats)};color:${inkOn(Looks.colorOf(by, seats))}` : '';
    });
    _faces(char, h.hex);
}

// The big one first, then the rest a beat later: a colour change redraws all twelve.
function _faces(char, hex) {
    const col = Looks.num(hex), who = charOf(char), url = portraits([char], col)[char];
    const big = _el.querySelector('.look-big'), html = url ? `<img src="${url}" alt="">` : `<span class="emoji">${esc(who.icon)}</span>`;
    if (big.dataset.for !== char + hex) { big.dataset.for = char + hex; big.innerHTML = html; }
    if (_drawn === hex) return;
    clearTimeout(_timer);
    _timer = setTimeout(() => {
        if (!_el) return;
        _drawn = hex;
        const all = portraits(CHARS.map(c => c.id), col);
        _el.querySelectorAll('.look-char').forEach(b => { const u = all[b.dataset.c]; if (u) b.querySelector('.look-pic').innerHTML = `<img src="${u}" alt="">`; });
    }, 60);
}
