// ============================================================
// PAUSE — one place that knows when the app is out of sight.
//
// A phone that locks, or a player who switches apps, stops requestAnimationFrame
// but NOT the wall clock or setTimeout. So a game that times you with
// performance.now() counts the minutes you were away, and a timer can close a
// result card or move a bot while nobody is looking. This module gives games:
//
//   now()               ms, like performance.now(), but it stands still while hidden
//   after(fn, ms)       a setTimeout that waits while hidden; returns an id
//   cancel(id)          clear one (cancelAll(ids) for a list)
//   onHide(fn)          fn() each time the app goes out of sight; returns off()
//   guard({ onPause, onResume })
//                       a real-time game: onPause() when hidden; on return a
//                       "⏸ PAUSED · CARRY ON" card, onResume() when tapped.
//                       Returns release(): call it when the game ends.
//
// Online rounds (SoloArena: Stop the Clock, Higher or Lower, Trivia) keep the
// real clock on purpose: pausing them would let a player look an answer up.
// ============================================================

let _hiddenAt = 0;            // performance.now() when we went out of sight, 0 while visible
let _hiddenTotal = 0;         // ms spent hidden so far
let _seq = 0;
const _timers = new Map();    // id -> { fn, due (game clock), h (setTimeout handle) }
const _hideSubs = new Set();
const _guards = new Set();
let _card = null;
let _wired = false;

const _real = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Is the app out of sight right now? */
export function hidden() { return _hiddenAt > 0; }

/** The game clock in ms: performance.now() less every moment spent hidden. */
export function now() {
    const t = _real();
    return t - _hiddenTotal - (_hiddenAt ? t - _hiddenAt : 0);
}

function _arm(id, rec) {
    const wait = Math.max(0, rec.due - now());
    rec.h = setTimeout(() => { _timers.delete(id); rec.fn(); }, wait);
}

/** setTimeout that holds still while the app is hidden. */
export function after(fn, ms) {
    const id = ++_seq;
    const rec = { fn, due: now() + Math.max(0, ms || 0), h: 0 };
    _timers.set(id, rec);
    if (!hidden()) _arm(id, rec);
    return id;
}
export function cancel(id) {
    const rec = _timers.get(id);
    if (!rec) return;
    clearTimeout(rec.h);
    _timers.delete(id);
}
export function cancelAll(ids) { for (const id of ids) cancel(id); }

/** fn() every time the app goes out of sight. Returns off(). */
export function onHide(fn) { _hideSubs.add(fn); return () => _hideSubs.delete(fn); }

/**
 * A real-time game that must not restart under the player's thumb. While it is
 * held: hide → onPause(); show → the PAUSED card; tap → onResume().
 */
export function guard({ onPause, onResume } = {}) {
    const g = { onPause, onResume, waiting: false };
    _guards.add(g);
    if (hidden()) { g.waiting = true; _try(onPause); }
    return () => {
        _guards.delete(g);
        if (![..._guards].some(x => x.waiting)) _closeCard();
    };
}

/** True while a guarded game waits on the PAUSED card (probes and loops read this). */
export function held() { return [..._guards].some(g => g.waiting); }

function _try(fn) { try { fn?.(); } catch (e) { setTimeout(() => { throw e; }); } }

function _hide() {
    if (_hiddenAt) return;
    _hiddenAt = _real();
    for (const rec of _timers.values()) clearTimeout(rec.h);
    _hideSubs.forEach(_try);
    for (const g of _guards) if (!g.waiting) { g.waiting = true; _try(g.onPause); }
}

function _show() {
    if (!_hiddenAt) return;
    _hiddenTotal += _real() - _hiddenAt;
    _hiddenAt = 0;
    for (const [id, rec] of _timers) _arm(id, rec);
    if (held()) _openCard();
}

function _resume() {
    _closeCard();
    for (const g of _guards) if (g.waiting) { g.waiting = false; _try(g.onResume); }
}

function _openCard() {
    if (_card || typeof document === 'undefined' || !document.body) return;
    _card = document.createElement('div');
    _card.id = 'pause-card';
    _card.setAttribute('role', 'dialog');
    _card.setAttribute('aria-modal', 'true');
    _card.setAttribute('aria-labelledby', 'pause-card-h');
    const box = document.createElement('div');
    box.className = 'pause-box';
    const h = document.createElement('div');
    h.id = 'pause-card-h'; h.className = 'bfont'; h.textContent = '⏸ PAUSED';
    const t = document.createElement('p');
    t.textContent = 'Tap to carry on.';
    const b = document.createElement('button');
    b.className = 'go-btn bfont'; b.type = 'button'; b.textContent = 'CARRY ON';
    box.append(h, t, b);
    _card.appendChild(box);
    // The whole card is the button: a tap anywhere carries on. pointerdown is
    // swallowed so the tap can't also land on the game underneath.
    _card.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); });
    _card.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); _resume(); });
    document.body.appendChild(_card);
    try { b.focus(); } catch (e) {}
}

function _closeCard() { if (_card) { _card.remove(); _card = null; } }

function _wire() {
    if (_wired || typeof document === 'undefined') return;
    _wired = true;
    document.addEventListener('visibilitychange', () => (document.hidden ? _hide() : _show()));
    window.addEventListener('pagehide', _hide);
    window.addEventListener('pageshow', () => { if (!document.hidden) _show(); });
    if (document.hidden) _hide();
}
_wire();

/** Probes and tests: forget everything (timers are cleared, nothing fires). */
export function _reset() {
    for (const rec of _timers.values()) clearTimeout(rec.h);
    _timers.clear(); _hideSubs.clear(); _guards.clear(); _closeCard();
    _hiddenAt = 0; _hiddenTotal = 0;
}
