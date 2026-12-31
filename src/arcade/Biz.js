// ============================================================
// BIZ: where the arcade meets the shared code in src/biz (counting, sharing,
// moving saves, the Host Pass). None of it is needed to play, so it is loaded
// once the arcade is on screen, and if it can't be, nothing is missing but it.
//
//   boot(search)      once, at the end of main.js
//   mark(what)        a number for the private player counts: 'first' 'finish' 'room' 'join' 'share'
//   shareLib()        the share code once it's here, or null
//   passHere()        the Host Pass exists in this build and is switched on
// ============================================================
import { SITE } from '../site.js';
import { native } from '../biz/address.js';
import * as Toast from './Toast.js';

let _count = null, _share = null; const _early = [];
export const mark = what => { if (_count) _count.mark(what); else if (_early.length < 40) _early.push(what); };
export const shareLib = () => _share;
export const passHere = () => !!(SITE.on.pass && SITE.pass.url && SITE.pass.key);

export async function loadShare() {
    if (!SITE.on.share) return null;
    if (!_share) { const S = await import('../biz/share.js'); S.setup({ say: t => Toast.show(t), look: { back: '#3a1a5e', ink: '#ffffff', bright: '#ffd23f', font: "Nunito, system-ui, sans-serif", head: "'Bebas Neue', Nunito, sans-serif" }, onShared: () => mark('share') }); _share = S; }
    return _share;
}
const _idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 1200));

export function boot(search) {
    _idle(async () => {
        try { await loadShare(); } catch (e) { /* the share buttons try again themselves */ }
        try { if (SITE.on.counts && SITE.counts) { const C = await import('../biz/count.js'); C.start(search); _count = C; _early.splice(0).forEach(C.mark); } else { _count = { mark() {} }; _early.length = 0; } } catch (e) { /* not counted */ }
        try { if (passHere() && !native()) (await import('./PassRoom.js')).init(); } catch (e) { /* rooms work without it */ }
        try { if (SITE.on.move) { const H = await import('../biz/handoff.js'); H.leave(); } } catch (e) { /* the old address stays the game */ }
    });
}
