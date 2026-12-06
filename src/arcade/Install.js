// ============================================================
// INSTALL — "put CLAW Games on your Home Screen", and the service worker.
//
// No browser lets a page add itself to the Home Screen; a QR scan can't do
// it either. The closest we get:
//   Android Chrome/Edge  the browser's own install prompt, one tap (held by the
//                        inline script in index.html until we ask for it)
//   iPhone/iPad          Share → Add to Home Screen, shown as three steps
//   other Android        the ⋮ menu → Add to Home screen / Install app
// Already installed, inside the Capacitor app, or on a desktop: nothing shown.
// ============================================================
import * as Store from './Store.js';

const ua = () => navigator.userAgent || '';
export const isIOS = () => /iPad|iPhone|iPod/.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = () => /Android/i.test(ua());
const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
export const isInstalled = () => isNative() || navigator.standalone === true
    || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

const SHARE_ICON = '<svg class="ic-share" viewBox="0 0 24 24" fill="none" stroke="#1a73e8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="Share"><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5"/><path d="M7 11H5v10h14V11h-2"/></svg>';

const DISMISS_KEY = 'installDismissed';
const DISMISS_MS = 3 * 24 * 3600 * 1000;
const dismissed = () => Date.now() - (Store.load(DISMISS_KEY, 0) || 0) < DISMISS_MS;

/** Paint every [data-install] card on the page. `inRoom`: the phone is in a room right now. */
export function paint(inRoom = false) {
    document.querySelectorAll('[data-install]').forEach(el => _paintOne(el, inRoom));
}

function _paintOne(el, inRoom) {
    const prompt = window.__installPrompt;
    if (isInstalled() || dismissed() || !(isIOS() || isAndroid() || prompt)) { el.hidden = true; el.innerHTML = ''; return; }
    // Installing doesn't move this page into the app: the room stays here.
    const note = inRoom ? '<div class="ic-note">Keep playing here. Next time, open CLAW Games from your Home Screen.</div>' : '';
    const head = '<div class="ic-h"><img src="assets/icons/icon-192.png" alt=""><span>Add CLAW Games to your Home Screen</span></div>';
    let body;
    if (prompt) {
        body = '<div class="ic-btns"><button class="go-btn bfont" data-ic="install">📲 INSTALL</button><button class="veto-btn bfont" data-ic="later">NOT NOW</button></div>';
    } else if (isIOS()) {
        const safari = !/CriOS|FxiOS|EdgiOS/.test(ua());
        const compact = safari && +((ua().match(/Version\/(\d+)/) || [])[1] || 0) >= 26 && !/iPad/.test(ua());
        body = `<ol>
            ${compact ? "<li>Tap <b>⋯</b> in Safari's bar</li>" : ''}
            <li>Tap ${SHARE_ICON} <b>Share</b> ${compact ? '' : safari ? '(bottom of the screen; top on iPad)' : '(next to the address bar)'}</li>
            <li>Scroll down, tap <b>Add to Home Screen</b></li>
            <li>Tap <b>Add</b></li></ol>
            <div class="ic-btns"><button class="veto-btn bfont" data-ic="later">GOT IT</button></div>`;
    } else {
        body = `<ol><li>Tap the <b>⋮</b> menu (top right)</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b></li></ol>
            <div class="ic-btns"><button class="veto-btn bfont" data-ic="later">GOT IT</button></div>`;
    }
    el.innerHTML = head + body + note;
    el.hidden = false;
    el.querySelector('[data-ic="later"]')?.addEventListener('click', () => { Store.save(DISMISS_KEY, Date.now()); hideArrow(); paint(inRoom); });
    el.querySelector('[data-ic="install"]')?.addEventListener('click', async () => {
        const p = window.__installPrompt;
        if (!p) return;
        window.__installPrompt = null;
        try { p.prompt(); await p.userChoice; } catch (e) {}
        paint(inRoom);
    });
}

// ---- the bouncing arrow (iPhone / iPad) --------------------------------------------
// A page can't press Share for anyone, but it can point at it. The page's
// viewport ends where Safari's toolbar begins, so an arrow fixed to the
// bottom edge sits right on top of the bar (and a top-edge one right under
// the address bar). Where Share lives:
//   Safari, iOS 18 and older (iPhone)   bottom bar, centre
//   Safari, iOS 26+ (iPhone)            default "Compact" bar hides it behind ⋯
//                                       (which side varies), so: point at the
//                                       bar, name the ⋯
//   Safari on iPad, Chrome on iPhone     top right, by the address bar
// Firefox/Edge on iOS: menus differ; the card's steps are left to do it.
function _target() {
    if (!isIOS() || isInstalled() || dismissed()) return null;
    const u = ua();
    const iPad = /iPad/.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (/CriOS/.test(u)) return { at: 'top', text: `Tap ${SHARE_ICON} <b>Share</b> up here, then <b>Add to Home Screen</b>` };
    if (/FxiOS|EdgiOS|OPiOS/.test(u)) return null;
    if (iPad) return { at: 'top', text: `Tap ${SHARE_ICON} <b>Share</b> up here, then <b>Add to Home Screen</b>` };
    // iOS 26 freezes the OS version in the UA; Safari's own Version/ is honest.
    const v = +((u.match(/Version\/(\d+)/) || [])[1] || 0);
    if (v >= 26) return { at: 'bottom', text: `Tap <b>⋯</b> in Safari's bar below, then ${SHARE_ICON} <b>Share</b>, then <b>Add to Home Screen</b>` };
    return { at: 'bottom', text: `Tap ${SHARE_ICON} <b>Share</b> below, then <b>Add to Home Screen</b>` };
}

const ARROW = '<svg viewBox="0 0 40 48" width="40" height="48"><path d="M20 46 4 26h10V2h12v24h10z" fill="#2b1240" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
let _arrowShown = false;
/** Point at Share, once per visit. Tapping it (or ✕) puts it away. */
export function showArrow() {
    const t = _target();
    if (!t || _arrowShown || document.getElementById('a2hs-arrow')) return;
    _arrowShown = true;
    const el = document.createElement('div');
    el.id = 'a2hs-arrow';
    el.className = `a2hs a2hs-${t.at}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `<div class="a2hs-bubble"><span class="a2hs-txt">📲 Save CLAW Games to your Home Screen<br>${t.text}</span>` +
        `<button class="a2hs-x" aria-label="Close">✕</button></div><div class="a2hs-arrow" aria-hidden="true">${ARROW}</div>`;
    el.querySelector('.a2hs-x').addEventListener('click', e => { e.stopPropagation(); Store.save(DISMISS_KEY, Date.now()); hideArrow(); paint(_inRoom); });
    el.addEventListener('click', hideArrow);
    document.body.appendChild(el);
}
export function hideArrow() { document.getElementById('a2hs-arrow')?.remove(); }

let _inRoom = false;
export function setInRoom(v) { _inRoom = v; }

export function init() {
    window.addEventListener('claw-installable', () => paint(_inRoom));
    window.addEventListener('appinstalled', () => { window.__installPrompt = null; paint(_inRoom); });
    _registerWorker();
}

// Offline play and installability. Not in the native app, and not on a dev
// server (http://localhost, 127.0.0.1) unless ?sw=1 asks for it, so local
// testing never runs against a cached copy.
function _registerWorker() {
    if (!('serviceWorker' in navigator) || isNative()) return;
    const q = new URLSearchParams(location.search);
    const dev = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || q.has('net');
    const want = q.get('sw') === '1' || (location.protocol === 'https:' && !dev);
    if (!want) return;
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('[sw]', e && e.message));
}
