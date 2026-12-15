// ============================================================
// Crash net: an error that escapes the game shouldn't leave a frozen screen.
//
// - Any uncaught error or rejected promise from the app's own code (src/)
//   shows a small banner: "Something went wrong" with RESTART. Errors from
//   vendor code (relays, three.js), browser extensions, and the harmless
//   "play() was blocked" kind are logged but never shown.
// - iOS can take the 3D (WebGL) context away when the app is backgrounded or
//   short of memory. three.js asks for it back; if it isn't back in 2.5 s the
//   banner offers a restart instead of a black screen.
// - The last 10 errors stay on the phone (claw.crashlog) for debugging. Nothing
//   is sent anywhere.
// ============================================================
import * as Store from './Store.js';

const LOG_KEY = 'crashlog';
const LOG_MAX = 10;
const QUIET_MS = 60000;       // at most one banner a minute
const SHOW_MS = 9000;         // the banner hides itself
const GL_GRACE_MS = 2500;     // time three.js gets to restore a lost context
const BENIGN = /ResizeObserver loop|NotAllowedError|AbortError|NotSupportedError|play\(\) (request|failed)|The play\(\) request|wake ?lock/i;

let _lastShown = -Infinity;
let _hideTimer = 0;
let _glLost = 0;
let _glTimer = 0;
let _installed = false;

function _now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }

/** Is this error from the app's own code (and not a known harmless one)? */
export function isOurs(text, where) {
    const s = String(text || '');
    if (BENIGN.test(s)) return false;
    if (/^Script error\.?$/i.test(s.trim())) return false;          // cross-origin or an extension: no detail
    const w = String(where || '');
    if (/\/vendor\//.test(w)) return false;
    return /\/src\//.test(w);
}

function _record(kind, msg, where) {
    try {
        const log = Store.load(LOG_KEY, []);
        const list = Array.isArray(log) ? log : [];
        list.push({ t: new Date().toISOString(), kind, msg: String(msg || '').slice(0, 200), where: String(where || '').slice(0, 200),
            screen: (document.querySelector('.screen:not([hidden])') || {}).dataset?.screen || '' });
        Store.save(LOG_KEY, list.slice(-LOG_MAX));
    } catch (e) { /* logging must never throw */ }
}

/** The saved errors, newest last. */
export function log() { const l = Store.load(LOG_KEY, []); return Array.isArray(l) ? l : []; }

function _banner() {
    let el = document.getElementById('crash-banner');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'crash-banner';
    el.setAttribute('role', 'alert');
    el.hidden = true;
    el.innerHTML = '<span class="cb-msg"></span>' +
        '<button class="cb-go bfont" type="button">RESTART</button>' +
        '<button class="cb-x" type="button" aria-label="Dismiss">✕</button>';
    el.querySelector('.cb-go').addEventListener('click', () => { try { location.reload(); } catch (e) {} });
    el.querySelector('.cb-x').addEventListener('click', hide);
    document.body.appendChild(el);
    return el;
}

/** Show the banner (rate-limited unless force). Returns true if it showed. */
export function show(msg, force = false) {
    const t = _now();
    if (!force && t - _lastShown < QUIET_MS) return false;
    _lastShown = t;
    const el = _banner();
    el.querySelector('.cb-msg').textContent = msg;
    el.hidden = false;
    clearTimeout(_hideTimer);
    _hideTimer = setTimeout(hide, SHOW_MS);
    return true;
}
export function hide() { const el = document.getElementById('crash-banner'); if (el) el.hidden = true; clearTimeout(_hideTimer); }

function _onError(e) {
    const where = e.filename ? `${e.filename}:${e.lineno || 0}` : (e.error && e.error.stack) || '';
    const msg = e.message || (e.error && e.error.message) || 'error';
    _record('error', msg, where);
    if (isOurs(msg, where)) show('Something went wrong.');
}
function _onRejection(e) {
    const r = e.reason;
    const msg = (r && (r.name ? `${r.name}: ${r.message}` : r.message)) || String(r);
    const where = (r && r.stack) || '';
    _record('rejection', msg, where);
    if (isOurs(msg, where)) show('Something went wrong.');
}
function _onGlLost() {
    _glLost++;
    _record('webgl', 'context lost', '');
    clearTimeout(_glTimer);
    _glTimer = setTimeout(() => { if (_glLost > 0) show('Your phone reset the 3D view.', true); }, GL_GRACE_MS);
}
function _onGlRestored() { _glLost = Math.max(0, _glLost - 1); if (!_glLost) clearTimeout(_glTimer); }

/** Install once, as early as possible. */
export function init() {
    if (_installed) return;
    _installed = true;
    window.addEventListener('error', _onError);
    window.addEventListener('unhandledrejection', _onRejection);
    // The GL events don't bubble: listen in the capture phase to hear every canvas.
    window.addEventListener('webglcontextlost', _onGlLost, true);
    window.addEventListener('webglcontextrestored', _onGlRestored, true);
}

// main.js imports this first, so the net is up before any game module runs.
if (typeof window !== 'undefined' && window.addEventListener) init();
