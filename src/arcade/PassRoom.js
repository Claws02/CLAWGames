// ============================================================
// PASS ROOM: the Host Pass in a room. The host's panel, and the room dressed in
// what they chose on every phone and on the TV. Loaded only when the pass is
// switched on (SITE.on.pass) and this isn't an app; looks only (src/biz/pass.js).
// ============================================================
import * as Room from '../net/Room.js';
import * as Pass from '../biz/pass.js';
import * as P from '../biz/passroom.js';

const SCREENS = ['room', 'netcard', 'netresult', 'tvroom', 'tvround', 'tvresult'];
let _look = null, _panelFor = '', _turn = 0;
export const look = () => _look;

/** What the host sent, checked on this very device before anything shows. */
async function _seen(sent) {
    const mine = ++_turn, l = await P.seen(sent, Room.code()); if (mine !== _turn) return;
    _look = l; paint();
}
export function paint() {
    for (const n of SCREENS) {
        const el = document.getElementById(`scr-${n}`); if (!el) continue;
        P.dress(el, _look);
        let t = el.querySelector('.room-name'); if (!t && _look?.name) { t = document.createElement('p'); t.className = 'room-name bfont'; (el.querySelector('.bar') || el.firstElementChild).after(t); }
        P.greet(t, _look);
        el.querySelectorAll('.st-dot').forEach(d => { d.querySelector('.biz-wear')?.remove(); const w = _look && Pass.wearing(_look.wear); if (w) { d.style.position = 'relative'; d.style.overflow = 'visible'; d.append(w); } });
    }
}
/** The host's panel, once a room is open: on the phone's room screen, or beside the TV's. */
export function host() {
    const code = Room.isHost() ? Room.code() : ''; if (code === _panelFor) return;
    document.querySelectorAll('.biz-pass').forEach(e => e.remove()); _panelFor = code || '';
    if (!code) return;
    const at = document.querySelector(Room.isTv() ? '#scr-tvroom .tv-side' : '#room-host-panel'); if (!at) return;
    const p = P.panel({ room: code, changed: Room.setPass, cls: { head: 'panel-h bfont', go: 'go-btn bfont', quiet: 'ghost-btn bfont' } });
    if (p) at.append(p);
}
export function init() {
    Room.on('pass', _seen);
    Room.on('roster', () => { host(); setTimeout(paint, 0); });
    for (const k of ['result', 'round']) Room.on(k, () => setTimeout(paint, 0));
    host();
}
