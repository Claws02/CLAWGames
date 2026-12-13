// ============================================================
// HOME SCREEN TIP — "put CLAW Games on your Home Screen".
//
// No browser lets a page (or a QR scan) install itself. The closest we get:
//   Android Chrome/Edge  the browser's own install prompt behind a one-tap
//                        INSTALL button (index.html holds the prompt until then)
//   iPhone/iPad Safari   Share → Add to Home Screen; on iOS 26+ the default
//                        "Compact" bar hides Share behind ⋯, so that's a step
//   Chrome on iPhone     Share sits by the address bar
// Shown on the home and Play Together screens (where an invite lands); never
// once running from the Home Screen, in the Capacitor app, inside a frame, or
// after it's been dismissed. On iPhone/iPad a bouncing arrow also points at
// the Share button once a room is open (showArrow), while there's time to spare.
// ============================================================
import * as Store from './Store.js';

const ua = () => navigator.userAgent || '';
const isIOS = () => /iPhone|iPad|iPod/.test(ua())
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);   // iPadOS asks for the desktop site
const isIPad = () => /iPad/.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
// iOS 26 freezes the OS version in the user agent; Safari's own Version/ is honest.
const safariMajor = () => +((ua().match(/Version\/(\d+)/) || [])[1] || 0);
const compactSafari = () => isIOS() && !isIPad() && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua()) && safariMajor() >= 26;

const SHARE = '<span class="a2hs-share"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';

const allowed = () => !standalone() && !window.Capacitor?.isNativePlatform?.() && window.top === window && !Store.load('a2hsDismissed', false);
const prompt = () => window.__installPrompt || null;

function _text() {
    if (prompt()) return '<b>Play it like an app.</b> Install CLAW Games on your Home Screen.';
    if (compactSafari()) return `<b>Play it like an app.</b> Tap <b>⋯</b> in Safari's bar, then ${SHARE} <b>Share</b>, then <b>Add to Home Screen</b>.`;
    return `<b>Play it like an app.</b> Tap ${SHARE} <b>Share</b>, then <b>Add to Home Screen</b>.`;
}

function _paint() {
    const want = allowed() && (isIOS() || !!prompt());
    document.querySelectorAll('.a2hs').forEach(t => {
        t.hidden = !want;
        if (!want) return;
        t.querySelector('.a2hs-txt').innerHTML = _text();
        let b = t.querySelector('.a2hs-install');
        if (prompt() && !b) {
            b = document.createElement('button');
            b.className = 'go-btn bfont a2hs-install';
            b.textContent = '📲 INSTALL';
            b.addEventListener('click', _install);
            t.insertBefore(b, t.querySelector('.a2hs-x'));
        } else if (!prompt() && b) b.remove();
    });
}

async function _install() {
    const p = prompt();
    if (!p) return;
    window.__installPrompt = null;
    try { p.prompt(); await p.userChoice; } catch (e) {}
    _paint();
}

function _dismiss() {
    Store.save('a2hsDismissed', true);
    hideArrow();
    _paint();
}

export function init() {
    document.querySelectorAll('.a2hs .a2hs-x').forEach(x => x.addEventListener('click', _dismiss));
    window.addEventListener('claw-installable', _paint);
    window.addEventListener('appinstalled', () => { window.__installPrompt = null; _paint(); });
    _paint();
}

// ---- the bouncing arrow (iPhone / iPad) --------------------------------------------
// A page can't press Share for anyone, but it can point at it. The page's
// viewport ends where Safari's toolbar begins, so an arrow fixed to the bottom
// edge sits right on the bar (and one at the top right under the address bar).
//   Safari, iOS 18 and older (iPhone)  bottom bar, centre: Share itself
//   Safari, iOS 26+ (iPhone)           the Compact bar hides Share behind ⋯ (which
//                                      side varies), so: point at the bar, name ⋯
//   Safari on iPad, Chrome on iPhone   top right, by the address bar
//   Firefox/Edge on iOS                menus differ: no arrow, the tip is enough
function _target() {
    if (!isIOS() || !allowed()) return null;
    if (/FxiOS|EdgiOS|OPiOS/.test(ua())) return null;
    const up = `Tap ${SHARE} <b>Share</b> up here, then <b>Add to Home Screen</b>`;
    if (/CriOS/.test(ua()) || isIPad()) return { at: 'top', text: up };
    if (compactSafari()) return { at: 'bottom', text: `Tap <b>⋯</b> in Safari's bar below, then ${SHARE} <b>Share</b>, then <b>Add to Home Screen</b>` };
    return { at: 'bottom', text: `Tap ${SHARE} <b>Share</b> below, then <b>Add to Home Screen</b>` };
}

const ARROW = '<svg viewBox="0 0 40 48" width="40" height="48" aria-hidden="true"><path d="M20 46 4 26h10V2h12v24h10z" fill="#2b1240" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
let _shown = false;

/** Point at Share, once per visit. Tapping the bubble puts it away; ✕ dismisses the tip for good. */
export function showArrow() {
    const t = _target();
    if (!t || _shown || document.getElementById('a2hs-pointer')) return;
    _shown = true;
    const el = document.createElement('div');
    el.id = 'a2hs-pointer';
    el.className = `a2p a2p-${t.at}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `<div class="a2p-bubble"><span class="a2p-txt">📲 Save CLAW Games to your Home Screen<br>${t.text}</span>` +
        `<button class="a2p-x" aria-label="Don't show again">✕</button></div><div class="a2p-arrow">${ARROW}</div>`;
    el.querySelector('.a2p-x').addEventListener('click', e => { e.stopPropagation(); _dismiss(); });
    el.addEventListener('click', hideArrow);
    document.body.appendChild(el);
}
export function hideArrow() { document.getElementById('a2hs-pointer')?.remove(); }
