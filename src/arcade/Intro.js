// ============================================================
// INTRO — the card before a Play Together round: a film of the game with a
// full room in it, what it is, how you win, and what your thumb does.
//
// The big screen shows it large; in a room with no big screen each phone shows
// its own. The film is real play (scripts/film-together.js), silent, on a loop,
// and only ever the one film is loaded. A phone or iPad that won't autoplay, is
// saving data, or asks for less motion gets the still from the same film.
// ============================================================
import { MG_INFO } from '../claw-core/config/MinigameRegistry.js';
import * as HowTo from './HowTo.js';
import * as Films from './Films.js';
import * as Settings from './Settings.js';

const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let _vid = null;

/** Would a film play here, or should it be the still? */
export const moving = () => !Settings.calm() && !navigator.connection?.saveData;

/**
 * Paint `type`'s intro into `host`.
 *   phones  every phone plays its own copy (the words and the film differ for some games)
 *   big     the big screen's layout
 *   film    false: words only (a phone in a room with a big screen: the film is up there)
 *   who     a line on who's playing
 */
export function paint(host, type, { phones = false, big = false, film = true, who = '' } = {}) {
    stop();
    const info = MG_INFO[type], g = HowTo.how(type, { phones }), f = film ? Films.film(type, phones) : null;
    host.className = `intro${big ? ' big' : ''}${f ? '' : ' nofilm'}`;
    host.dataset.type = type;
    host.innerHTML =
        (f ? `<div class="in-film${f.phones && !big ? ' wall' : ''}"><img class="in-still" src="${f.poster}" alt=""><span class="in-tag bfont">${f.players > 2 ? `${f.players} PLAYERS` : f.players === 2 ? 'TWO AT A TIME' : 'HOW IT LOOKS'}</span></div>` : '') +
        `<div class="in-title bfont"><span class="in-ico">${info.icon}</span> ${esc(info.title)}</div><div class="in-words">` +
        `<p class="in-what">${esc(g.what)}</p>` +
        `<p class="in-win"><b class="bfont">🏆 WIN</b> <span>${esc(g.win)}</span></p>` +
        `<div class="in-ctl"><b class="bfont in-k">${big ? 'ON YOUR PHONE' : 'CONTROLS'}</b>${HowTo.rows(g.do)}</div>` +
        `${who ? `<p class="in-who">${esc(who)}</p>` : ''}</div>`;
    _big = big ? host : null; if (big) _room?.observe(host); _fit();
    if (f && moving()) _play(host.querySelector('.in-film'), f);
}

// The big screen never scrolls: three controls and a long line shrink together until they fit, whatever the screen.
let _big = null;
export function fit() { _fit(); }
function _fit() {
    const w = _big?.querySelector('.in-words');
    if (!w || !w.clientHeight) return;
    for (let k = 1; k >= 0.55; k -= 0.05) { w.style.setProperty('--k', k.toFixed(2)); if (w.scrollHeight <= w.clientHeight + 1) break; }
}
// Its room changes as names and the READY line come in under it, and when the screen turns.
const _room = typeof ResizeObserver === 'function' ? new ResizeObserver(() => _fit()) : null;
document.fonts?.ready?.then(_fit);

function _play(box, f) {
    const v = document.createElement('video');
    // All of these before src: iPhone and iPad Safari only autoplay a muted, inline film.
    v.muted = true; v.defaultMuted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
    ['muted', 'playsinline', 'webkit-playsinline', 'disablepictureinpicture'].forEach(a => v.setAttribute(a, ''));
    v.preload = 'auto'; v.controls = false; v.tabIndex = -1;
    v.setAttribute('aria-hidden', 'true');
    v.addEventListener('playing', () => box.classList.add('on'));
    v.addEventListener('error', () => { v.remove(); box.classList.remove('on'); });
    v.src = f.video;
    box.appendChild(v);
    _vid = v;
    v.play()?.catch?.(() => { /* Low Power Mode, or not allowed: the still stays up */ });
}

/** Let the film go (a game is about to start, or the card is gone). */
export function stop() {
    if (!_vid) return;
    try { _vid.pause(); _vid.removeAttribute('src'); _vid.load(); } catch (e) {}
    _vid.parentElement?.classList.remove('on');
    _vid.remove();
    _vid = null;
}
// Coming back to the tab: Safari pauses a film while it's hidden.
document.addEventListener('visibilitychange', () => { if (!document.hidden && _vid) _vid.play()?.catch?.(() => {}); });
