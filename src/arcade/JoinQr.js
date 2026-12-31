// ============================================================
// JOIN QR — the room's join link as a QR code on a phone's Room screen, so
// friends scan it with their camera instead of typing the code (the TV has
// its own, in TvHost). The link opens Play Together and joins straight away
// (Together.followInvite).
//
// The link is this page's address when it's on https, and the public address
// (SITE.home) otherwise: the Capacitor apps (Android's is https://localhost), a
// dev server. So a scan always lands somewhere a phone can open.
// ============================================================
import { SITE } from '../site.js';
import { native } from '../biz/address.js';

export function joinUrl(code) {
    const q = new URLSearchParams(location.search);
    const keep = q.get('net') ? `&net=${q.get('net')}` : '';
    const base = location.protocol === 'https:' && !native() ? `${location.origin}${location.pathname}` : SITE.home;
    return `${base}?join=${code}${keep}`;
}

// vendor/qrcode.js (MIT) is a classic script that sets window.qrcode; loaded
// on first use. Without it the screen still has the code and the share button.
let _lib = null;
function _load() {
    return _lib ||= new Promise((ok, no) => {
        if (window.qrcode) return ok(window.qrcode);
        const s = document.createElement('script');
        s.src = 'vendor/qrcode.js';
        s.onload = () => (window.qrcode ? ok(window.qrcode) : no());
        s.onerror = no;
        document.head.appendChild(s);
    }).catch(e => { _lib = null; throw e; });
}

/** Draw the join QR for `code` into `el` (once per code). Empty code clears it. */
export function paint(el, code) {
    if (!el) return;
    if (!code) { el.innerHTML = ''; el.dataset.code = ''; el.hidden = true; return; }
    if (el.dataset.code === code) return;
    el.dataset.code = code;
    const href = joinUrl(code);
    _load().then(qrcode => {
        if (el.dataset.code !== code) return;
        const qr = qrcode(0, 'M');
        qr.addData(href);
        qr.make();
        el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
        el.dataset.url = href;
        el.hidden = false;
    }).catch(() => { el.dataset.code = ''; el.hidden = true; });
}
