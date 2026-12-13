// ============================================================
// DESK KEYS — playing on a computer: a keyboard, a mouse, one screen that
// everybody looks at from the front.
//
// The mouse already works everywhere (every game reads pointer events). What a
// computer lacks is a second thumb: two people at one laptop share one mouse.
// So the keyboard becomes each player's thumb. Exactly as TvLive relays a
// phone's touches, a seat's keys are replayed as pointer events inside that
// seat's zone, the same events a thumb on a shared phone would make. The games
// never know.
//
//   P1  W A S D  + SPACE        P2  ARROWS  + ENTER
//   (side-on games swap them, so each player's keys sit on their side)
//   Playing a bot, or a game passed round in turns: either set works.
//
// A direction key is a thumb pressed a little off centre in that direction and
// pushed on out, held while the key is: a stick, a drag, or (tapped) a flick.
// The keys point the way they point on the screen. SPACE / ENTER is a tap,
// held while the key is held.
//
// Around the game: SPACE / ENTER presses GOT IT, the hold page's button and
// the seat's READY. Escape backs out of a menu screen.
//
// Also sets body.desk (a mouse-and-keyboard device: hover + a fine pointer),
// which the CSS uses for the things that only make sense on a phone: the hold
// page's grip diagram, board games turning round to whoever's go it is.
// ============================================================
import * as MinigameManager from '../claw-core/minigames/MinigameManager.js';
import { orientationOf, MG_ORIENTATIONS } from '../claw-core/config/MinigameRegistry.js';
import * as Layout from '../claw-core/config/MinigameLayout.js';
import { state } from '../host/ArcadeState.js';

const $ = id => document.getElementById(id);

// The two key sets. dir: which way each key pushes (screen x, y).
const SETS = [
    { name: 'wasd',   keys: { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] }, act: ['Space'],
      label: ['W', 'A', 'S', 'D'], actLabel: 'SPACE' },
    { name: 'arrows', keys: { ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] }, act: ['Enter', 'NumpadEnter'],
      label: ['↑', '←', '↓', '→'], actLabel: 'ENTER' },
];
// Games that read the keyboard themselves: the relay keeps out of their way.
const OWN_KEYS = new Set(['holecity', 'sparksprint']);
// Holds where the game is passed round (or turns to whoever's up): one shared thumb.
const TURNS = o => !!(o && (o.upright || o.table || o.huddle));
const PID0 = 7300;                 // synthetic pointer ids: two per seat (move thumb, tap thumb)
const PUSH_MS = 90;                // how long a key takes to push the thumb out

let _desk = false;
const _held = [new Set(), new Set()];      // direction keys down, per key set
const _act  = [false, false];              // action key down, per key set
const _thumb = new Map();                  // pointerId → { el, x, y }
let _raf = 0;

export function isDesk() { return _desk; }

function _setDesk(on) {
    _desk = !!on;
    document.body.classList.toggle('desk', _desk);
}

// ---- where things are ------------------------------------------------------------
const _visible = el => !!el && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
const _layerUp = () => { const l = $('minigame-layer'); return !!l && l.style.display === 'flex'; };
const _introUp = () => { const o = $('mg-intro-overlay'); return !!o && o.style.display === 'flex'; };
const _playing = () => _layerUp() && !!state.mgActive && !_introUp();
const _hold = () => MG_ORIENTATIONS[orientationOf(state.mgType)] || {};

function _humans() {
    const n = MinigameManager.slotCount?.() || 2;
    const out = [];
    for (let s = 0; s < n; s++) if (!MinigameManager.isBotSlot?.(s)) out.push(s);
    return out;
}

/** Which seat a key set drives now, or -1. */
function _seatFor(set) {
    const humans = _humans();
    if (!humans.length) return -1;
    // One human (a bot opponent), or a game passed round: both sets are that thumb.
    if (humans.length === 1 || TURNS(_hold())) return humans[0];
    // Side-on: P1 sits on the right, so P1 takes the arrows (and Enter).
    const order = _hold().sideon ? [1, 0] : [0, 1];
    const seat = order[set];
    return humans.includes(seat) ? seat : -1;
}

/** The seat's area on screen: its zone (StageKit's), its half on the side-on hold, or the layer. */
function _area(seat) {
    const L = $('minigame-layer').getBoundingClientRect();
    const whole = { x: L.left, y: L.top, w: L.width, h: L.height };
    const n = MinigameManager.slotCount?.() || 2;
    if (TURNS(_hold())) return whole;
    if (_hold().sideon && n === 2) {
        const w = L.width / 2;
        return { x: L.left + (seat === 0 ? w : 0), y: L.top, w, h: L.height };
    }
    const z = Layout.zonesFor?.(n, L.width, L.height)?.[seat];
    return z ? { x: L.left + z.rect.x, y: L.top + z.rect.y, w: z.rect.w, h: z.rect.h } : whole;
}

// ---- the virtual thumbs ----------------------------------------------------------
function _fire(el, type, id, p) {
    try {
        el.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch',
            isPrimary: (id - PID0) % 2 === 0, clientX: p.x, clientY: p.y, buttons: type === 'pointerup' ? 0 : 1,
        }));
    } catch (e) { /* the game came down under us */ }
}

function _down(id, p) {
    _up(id);
    const el = document.elementFromPoint(p.x, p.y);
    if (!el) return;
    _thumb.set(id, { el, x: p.x, y: p.y });
    _fire(el, 'pointerdown', id, p);
}
function _move(id, p) {
    const t = _thumb.get(id);
    if (!t) return;
    t.x = p.x; t.y = p.y;
    _fire(t.el, 'pointermove', id, p);
}
function _up(id) {
    const t = _thumb.get(id);
    if (!t) return;
    _thumb.delete(id);
    _fire(t.el, 'pointerup', id, t);
}
function _releaseAll() {
    [..._thumb.keys()].forEach(_up);
    _held.forEach(s => s.clear());
    _act[0] = _act[1] = false;
    cancelAnimationFrame(_raf); _raf = 0;
}

/** Where a set's move thumb should be now: the centre, pushed toward the held keys. */
function _vec(set) {
    let x = 0, y = 0;
    _held[set].forEach(code => { const d = SETS[set].keys[code]; x += d[0]; y += d[1]; });
    const m = Math.hypot(x, y);
    return m ? [x / m, y / m] : null;
}

// One set's move thumb: down a little off centre, then pushed out over PUSH_MS.
const _push = [null, null];   // per set: { seat, t0, from, dir }
function _steer(set) {
    const seat = _seatFor(set);
    const id = PID0 + Math.max(0, seat) * 2;
    const dir = _vec(set);
    if (seat < 0 || !dir) { _push[set] = null; _up(id); return; }
    const a = _area(seat);
    const R = Math.max(60, Math.min(160, Math.min(a.w, a.h) * 0.28));
    const c = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    if (!_thumb.has(id)) _down(id, { x: c.x + dir[0] * R * 0.3, y: c.y + dir[1] * R * 0.3 });
    _push[set] = { id, t0: performance.now(), from: { ..._thumb.get(id) || c }, to: { x: c.x + dir[0] * R, y: c.y + dir[1] * R } };
    if (!_raf) _raf = requestAnimationFrame(_tick);
}
function _tick(now) {
    _raf = 0;
    let more = false;
    _push.forEach(p => {
        if (!p || !_thumb.has(p.id)) return;
        const k = Math.min(1, (now - p.t0) / PUSH_MS);
        _move(p.id, { x: p.from.x + (p.to.x - p.from.x) * k, y: p.from.y + (p.to.y - p.from.y) * k });
        if (k < 1) more = true;
    });
    if (more) _raf = requestAnimationFrame(_tick);
}

function _tap(set, down) {
    const seat = _seatFor(set);
    if (seat < 0) return;
    const id = PID0 + seat * 2 + 1;
    if (!down) return _up(id);
    const a = _area(seat);
    _down(id, { x: a.x + a.w / 2, y: a.y + a.h / 2 });
}

// ---- around the game: GOT IT, the hold page, READY ----------------------------------
function _press(el) {
    if (!_visible(el)) return false;
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    return true;
}
function _beat(set) {
    if (_introUp()) {
        // The rules card, then the hold page (and on a practice the hold page alone).
        if (_press($('btn-mg-intro-next'))) return true;
        if (_press($('btn-mg-launch'))) return true;
        return false;
    }
    if (_layerUp() && !state.mgActive) {
        const seat = _seatFor(set);
        if (seat >= 0 && Array.isArray(state.mgReady) && !state.mgReady[seat]) {
            try { MinigameManager.setReady(seat); } catch (e) {}
            return true;
        }
    }
    return false;
}

// ---- the hold page, for a computer -------------------------------------------------
const _kbd = (labels, act) => labels.map(k => `<kbd>${k}</kbd>`).join('') + ` + <kbd>${act}</kbd>`;
function _paintHold() {
    const box = $('desk-hold');
    if (!box || !_desk) return;
    const o = _hold();
    const humans = _humans();
    const seatName = s => (state.players?.[MinigameManager.seatFor ? MinigameManager.seatFor(s) : s]?.name || `P${s + 1}`).toUpperCase();
    const col = s => (s === 0 ? '#ff6b6b' : s === 1 ? '#6aa8ff' : '#ffd23f');
    let html = '<div class="orient-name bfont" style="display:block">AT THE COMPUTER</div>';
    if (OWN_KEYS.has(state.mgType)) {
        html += '<p>This game shows its own keys on screen. The mouse works too.</p>';
    } else if (humans.length <= 1 || TURNS(o)) {
        const who = TURNS(o) && humans.length > 1 ? 'Whoever is up' : seatName(humans[0] ?? 0);
        html += `<div class="dk-seats"><div class="dk-seat" style="color:${col(humans[0] ?? 0)}"><b>${who}</b>` +
            `${_kbd(SETS[0].label, SETS[0].actLabel)}<br>or ${_kbd(SETS[1].label, SETS[1].actLabel)}</div></div>` +
            '<p>Or just use the mouse: click is a tap, drag is a drag.</p>';
    } else {
        const where = s => o.sideon ? (s === 0 ? 'right half' : 'left half')
            : (s === 0 ? 'bottom half' : s === 1 ? 'top half' : 'its corner');
        html += '<div class="dk-seats">' + humans.slice(0, 2).map(s => {
            const set = SETS.findIndex((_, i) => _seatFor(i) === s);
            const k = set >= 0 ? _kbd(SETS[set].label, SETS[set].actLabel) : 'the mouse';
            return `<div class="dk-seat" style="color:${col(s)}"><b>${seatName(s)} · ${where(s)}</b>${k}</div>`;
        }).join('') + '</div>' +
            '<p>Your keys push the way they point on the screen. SPACE / ENTER is a tap. The mouse works in either half.</p>' +
            (humans.length > 2 ? '<p>Three or four at one computer: the others play with the mouse.</p>' : '');
    }
    box.innerHTML = html;
}

// ---- keys --------------------------------------------------------------------------
function _setOf(code) {
    for (let i = 0; i < SETS.length; i++) {
        if (SETS[i].keys[code]) return { set: i, dir: true };
        if (SETS[i].act.includes(code)) return { set: i, dir: false };
    }
    return null;
}
const _typing = e => { const t = e.target; return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); };

function _onKey(e) {
    if (_typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const down = e.type === 'keydown';
    // Escape: back out of a menu screen (the game card handles its own Escape).
    // A yes/no card open: Escape is its "no".
    const confirmNo = down && e.key === 'Escape' && document.querySelector('.confirm-wrap .confirm-no');
    if (confirmNo) { confirmNo.click(); e.preventDefault(); return; }
    if (down && e.key === 'Escape' && !$('arcade').hidden && !document.querySelector('.pv-back.open')) {
        const back = [...document.querySelectorAll('.screen:not([hidden]) [data-back]')].find(_visible);
        if (back) { back.click(); e.preventDefault(); }
        return;
    }
    const k = _setOf(e.code);
    if (!k) return;
    if (!_layerUp() && !_introUp()) return;              // not in a game: leave the keys alone
    if (OWN_KEYS.has(state.mgType) && _playing()) return;  // the game reads them itself
    e.preventDefault();                                   // no page scroll, no button re-press
    if (!_playing()) {
        if (down && !e.repeat && !k.dir) _beat(k.set);
        return;
    }
    if (e.repeat) return;
    if (k.dir) {
        if (down) _held[k.set].add(e.code); else _held[k.set].delete(e.code);
        _steer(k.set);
    } else {
        _act[k.set] = down;
        _tap(k.set, down);
    }
}

export function init() {
    const mq = matchMedia('(hover: hover) and (pointer: fine)');
    _setDesk(mq.matches);
    mq.addEventListener?.('change', e => _setDesk(e.matches));
    window.addEventListener('keydown', _onKey);
    window.addEventListener('keyup', _onKey);
    // A thumb must never outlive its key: leaving the window lets go of everything.
    window.addEventListener('blur', _releaseAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) _releaseAll(); });
    // Paint the hold page's keys whenever it shows, and let go when a game ends.
    const hold = $('mg-page-hold');
    if (hold) new MutationObserver(() => { if (hold.style.display !== 'none') _paintHold(); })
        .observe(hold, { attributes: true, attributeFilter: ['style'] });
    const layer = $('minigame-layer');
    if (layer) new MutationObserver(() => { if (!_layerUp()) _releaseAll(); })
        .observe(layer, { attributes: true, attributeFilter: ['style'] });
}
