// ============================================================
// SHARE — a result, for a group chat: a picture made on this phone, the words,
// and a link that opens the same game.
//
// The phone's own share sheet when it has one (iPhone, Android), the
// clipboard otherwise. Nothing is sent anywhere by the game itself, and no
// player's name goes on a picture: whoever shares it adds that if they want.
//
//   result(host, r, before)                   a game just ended: counts it, and puts SHARE in its result panel.
//                                             r: { id, big, title?, line?, solo?, daily? } (daily: the text's first words)
//   strip(host, r)                            the same as a line at the top of a list (after a Quick Play game)
//   dailyText('Ice Floe', '7 slides · ★★★')  → the text
//   share(text)                               → 'shared' | 'copied' | 'cancelled' | 'failed'
//   button(text)                              → a SHARE button that does it
// The address is SITE.home (src/site.js). The switch is SITE.on.share: off, only
// the daily puzzles have their button, with words alone, as they always had.
// ============================================================
import { SITE } from '../site.js';
import { homeLink, playLink } from '../biz/address.js';
import * as Biz from './Biz.js';
import * as Solo from './SoloStats.js';
import * as Toast from './Toast.js';

export const URL = SITE.home;
const LABEL = '📤 SHARE', CLS = 'ghost-btn bfont share-btn';

export function dailyText(game, result, day = Solo.today(), id = '') {
    const streak = Solo.streak();
    return `🦀 CLAW Games daily · ${day}\n${game}: ${result}\n${streak ? `🔥 ${streak}-day streak\n` : ''}${id && SITE.on.links ? playLink(id, 'daily') : homeLink('daily')}`;
}

export async function share(text) {
    try {
        if (navigator.share) { await navigator.share({ text }); Biz.mark('share'); return 'shared'; }
    } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelled';
    }
    try {
        await navigator.clipboard.writeText(text);
        Toast.show('📋 Copied: paste it in your group chat'); Biz.mark('share');
        return 'copied';
    } catch (e) {
        Toast.show("Couldn't share from here");
        return 'failed';
    }
}

/** A ready-made SHARE button for a text. */
export function button(text) {
    const b = document.createElement('button');
    b.className = CLS;
    b.textContent = LABEL;
    b.addEventListener('click', () => share(text));
    return b;
}

/** What src/biz/share.js wants to know, from what a game says about its own result. */
export function told({ id, title, big, line, solo, daily }) {
    const link = SITE.on.links && id ? playLink(id, daily ? 'daily' : 'share') + (solo ? '&solo=1' : '') : homeLink('share');
    return { title: daily ? `${title} · daily` : title, big, line, link, art: id ? `assets/share/${id}.jpg` : SITE.art, text: daily ? dailyText(daily, big, undefined, id) : undefined };
}
// Shared as something plainer: this name belongs to a film's bikes, and no picture or preview of ours may borrow it.
const SAY_AS = { 'LIGHT CYCLES': 'Neon Trails', 'CLAW PINBALL': 'CLAW Pinball' };
/** SUMO SPHERES → Sumo Spheres. */
export const titleOf = t => SAY_AS[t] || String(t).toLowerCase().replace(/(^|[\s(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Of|To|In|The|And|A|Is|Or)\b/g, w => w.toLowerCase()).replace(/^./, c => c.toUpperCase());

export function result(host, r, before = null) {
    if (!r.recount) Biz.mark('finish');
    if (!host) return null;
    host.querySelectorAll('.share-btn').forEach(b => b.remove());
    if (!SITE.on.share) { if (!r.daily) return null; const b = button(dailyText(r.daily, r.big, undefined, r.id)); host.insertBefore(b, before); return b; }
    const put = S => { const b = S.button(told(r), { label: LABEL, cls: CLS }); host.insertBefore(b, before && before.parentNode === host ? before : null); return b; };
    if (Biz.shareLib()) return put(Biz.shareLib());
    Biz.loadShare().then(S => { if (S && host.isConnected && !host.querySelector('.share-btn')) put(S); }).catch(() => {});
    return null;
}
export function strip(host, r, text) {
    if (!host) return null;
    host.querySelectorAll('.result-strip').forEach(e => e.remove());
    if (!SITE.on.share) { Biz.mark('finish'); return null; }
    const el = document.createElement('div'); el.className = 'result-strip'; el.setAttribute('role', 'status');
    const b = document.createElement('b'); b.textContent = text; el.append(b);
    const bar = host.querySelector('.bar'); if (bar) bar.after(el); else host.prepend(el);
    result(el, r); return el;
}
