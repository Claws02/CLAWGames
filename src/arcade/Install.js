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
        body = `<ol>
            <li>Tap ${SHARE_ICON} <b>Share</b> ${safari ? '(bottom of the screen; top on iPad)' : '(next to the address bar)'}</li>
            <li>Scroll down, tap <b>Add to Home Screen</b></li>
            <li>Tap <b>Add</b></li></ol>
            <div class="ic-btns"><button class="veto-btn bfont" data-ic="later">GOT IT</button></div>`;
    } else {
        body = `<ol><li>Tap the <b>⋮</b> menu (top right)</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b></li></ol>
            <div class="ic-btns"><button class="veto-btn bfont" data-ic="later">GOT IT</button></div>`;
    }
    el.innerHTML = head + body + note;
    el.hidden = false;
    el.querySelector('[data-ic="later"]')?.addEventListener('click', () => { Store.save(DISMISS_KEY, Date.now()); paint(inRoom); });
    el.querySelector('[data-ic="install"]')?.addEventListener('click', async () => {
        const p = window.__installPrompt;
        if (!p) return;
        window.__installPrompt = null;
        try { p.prompt(); await p.userChoice; } catch (e) {}
        paint(inRoom);
    });
}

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
