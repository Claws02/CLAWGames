// One frame of a live-room screen: the game, then what lies over it (the call
// of what just happened, the wait for phones, 3-2-1, the result). Pure canvas.
import { INK, CREAM, GOLD } from './paint.js';
import { VIEWS } from './views.js';

export function frame(g, s) {
    const V = VIEWS[s.type], u = g.u, c = g.ctx, W = g.W, mid = (g.top + g.bottom) / 2;
    if (!s.v) { c.fillStyle = '#160a26'; c.fillRect(0, 0, W, g.H); g.text(s.big ? 'STARTING…' : 'JOINING THE GAME…', W / 2, mid, 34); return; }
    V.paint(g, s);
    if (s.banner && s.st === 'play') {
        const wide = Math.min(W - 24 * u, (s.big ? 760 : 370) * u), y = s.big ? g.bottom - 74 * u : V.low ? g.bottom - 142 * u : mid - 6 * u, h = (s.big ? 48 : 40) * u;   // low: clear of your own crab, over the thumb
        c.globalAlpha = Math.min(1, s.banner.left / 0.35);
        const keep = c.globalAlpha; g.box(W / 2 - wide / 2, y - h / 2, wide, h, 16 * u, '#3a1d5c', CREAM, 3);
        g.text(s.banner.text, W / 2, y + 1, s.big ? 32 : 24, { max: wide - 20 * u, alpha: keep });
        c.globalAlpha = 1;
    }
    if (s.st === 'wait' || s.st === 'count') {
        c.fillStyle = 'rgba(20,8,38,.84)'; c.fillRect(0, 0, W, g.H);
        g.text(s.title, W / 2, g.top + (g.bottom - g.top) * 0.13, s.big ? 78 : 44, { color: GOLD, max: W - 30 * u });
        const w = Math.min(W - 40 * u, 760 * u); let y = g.top + (g.bottom - g.top) * 0.13 + (s.big ? 74 : 50) * u;
        V.how.forEach((h, i) => { y += g.para(`${i + 1}. ${h}`, W / 2, y, w, s.big ? 25 : 18) + 9 * u; });
        const at = g.top + (g.bottom - g.top) * 0.74;
        if (s.st === 'wait') { g.text('STARTING TOGETHER', W / 2, at - 22 * u, s.big ? 48 : 36); g.text(s.missing?.length ? `Waiting for ${s.missing.slice(0, 4).join(', ')}${s.missing.length > 4 ? ` and ${s.missing.length - 4} more` : ''}` : 'Everyone is in', W / 2, at + 18 * u, s.big ? 24 : 17, { body: true, max: W - 30 * u }); }
        else if (s.count > 3) g.text('GET READY', W / 2, at, s.big ? 100 : 70);
        else g.text(Math.max(1, Math.ceil(s.count)), W / 2, at, s.big ? 190 : 150, { color: GOLD });
    } else if (s.goFor > 0) g.text('GO!', W / 2, mid, s.big ? 190 : 130, { color: GOLD, alpha: Math.min(1, s.goFor / 0.4) });
    if (s.st === 'end') {
        const h = (s.big ? 200 : 170) * u, w = Math.min(W - 20 * u, 860 * u);
        g.box(W / 2 - w / 2, mid - h / 2, w, h, 24 * u, '#3a1d5c', GOLD, 6);
        g.text(s.end || '', W / 2, mid - 26 * u, s.big ? 70 : 40, { color: GOLD, max: w - 30 * u });
        const won = s.won || [];
        g.text(s.me >= 0 && !s.big ? (won.includes(s.me) ? 'THAT’S YOU!' : 'GOOD GAME!') : won.length && won.length < s.names.length ? won.map(i => s.names[i]).join(', ') : 'GOOD GAME!', W / 2, mid + 38 * u, s.big ? 34 : 28, { max: w - 40 * u });
    }
    if (s.stale || s.paused) { g.box(12 * u, mid - 34 * u, W - 24 * u, 68 * u, 18 * u, '#3a1d5c', CREAM, 4); g.text(s.stale ? 'Lost the host for a moment. Hang on…' : "Paused: the host's screen is off", W / 2, mid, 19, { body: true, max: W - 50 * u }); }
}
/** Between two updates: positions (and headings) slide, everything else is the newer one. */
export function blend(a, b, k, keys, angle) {
    if (!a || k >= 1) return b;
    const out = { ...b };
    for (const key of keys) {
        const A = a[key], B = b[key];
        if (!A || !B || A.length !== B.length) continue;
        out[key] = B.map((q, i) => {
            const p = A[i]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 2.5) return q;
            const r = q.slice(); r[0] = p[0] + (q[0] - p[0]) * k; r[1] = p[1] + (q[1] - p[1]) * k;
            if (angle) { const d = Math.atan2(Math.sin(q[2] - p[2]), Math.cos(q[2] - p[2])); r[2] = p[2] + d * k; }
            return r;
        });
    }
    return out;
}
