// The strip every live-room screen carries: the clock, the crews' scores, and a
// chip for every player with their score and what they're doing right now.
import { CREAM, GOLD, INK } from './paint.js';
import { inkOn } from '../../claw-core/engine/Ink.js';
const TAG = { nav: 'NAV', wheel: 'WHEEL', engine: 'ENGINE', pilot: 'PILOT', hook: 'HOOK', voted: 'VOTED', out: 'OUT', away: 'AWAY', bubble: 'TAGGED', pearl: 'PEARL!' };

/** Paint it; returns the y below it. s: { b, names, colors, me, big }. left/mid: short strings. */
export function hud(g, s, { left = '', mid = '', warn = false } = {}) {
    const u = g.u, W = g.W, b = s.b || { seats: [] }, y0 = g.top + (g.big ? 10 : 6) * u, teams = b.teams;
    const rowH = (g.big ? 46 : 34) * u;
    let y = y0;
    g.box(-10, -10, W + 20, 10 + y0 + rowH + 4 * u, 0, 'rgba(20,8,38,.72)', null);
    const midW = (g.big ? 130 : 78) * u;
    if (teams) {
        const w = Math.min((W - midW - 20 * u) / teams.length, (g.big ? 300 : 150) * u);
        const xs = teams.length === 2 ? [W / 2 - midW / 2 - w, W / 2 + midW / 2] : null;
        const tw = teams.length === 3 ? (W - 16 * u - midW) / 3 : w;
        teams.forEach((t, k) => {
            const x = xs ? xs[k] : 8 * u + midW + k * tw;
            g.box(x + 3 * u, y + 2 * u, tw - 6 * u, rowH - 4 * u, 12 * u, t.hex, k === s.crew ? CREAM : INK, k === s.crew ? 3.5 : 2.5);
            g.mark(t.mark, x + 20 * u, y + rowH / 2, 7 * u, CREAM);
            g.text(t.name, x + 33 * u, y + rowH / 2 + 1, g.big ? 24 : teams.length === 3 ? 15 : 18, { align: 'left', max: tw - (g.big ? 96 : 66) * u });
            g.text(t.of ? `${t.score}/${t.of}` : t.score, x + tw - 14 * u, y + rowH / 2 + 1, g.big ? 34 : 22, { align: 'right' });
        });
        g.text(mid, teams.length === 3 ? 8 * u + midW / 2 : W / 2, y + rowH / 2 + 1, g.big ? 40 : 27, { color: warn ? GOLD : CREAM });
    } else {
        g.text(left, 12 * u, y + rowH / 2 + 1, g.big ? 32 : 20, { align: 'left', max: W * 0.36 });
        g.text(mid, W / 2, y + rowH / 2 + 1, g.big ? 40 : 27, { color: warn ? GOLD : CREAM });
        if (s.me >= 0 && b.seats[s.me]) g.text(`${b.seats[s.me][0]} PTS`, W - 12 * u, y + rowH / 2 + 1, 22, { align: 'right', color: GOLD });
    }
    y += rowH + 4 * u;
    // Everybody, best first in a free-for-all, by crew otherwise. Your chip is ringed.
    const n = Math.min(s.names.length, b.seats.length);
    const list = [...Array(n).keys()].sort((p, q) => (teams ? (b.seats[p][2] ?? 0) - (b.seats[q][2] ?? 0) : b.seats[q][0] - b.seats[p][0]) || p - q);
    const per = g.big ? (n <= 6 ? n : Math.ceil(n / 2)) : n <= 4 ? n : teams ? 6 : 4, rows = Math.ceil(n / Math.max(1, per)), h = (g.big ? 34 : 24) * u, gap = 4 * u;
    const w = Math.min((W - 12 * u - gap * (per - 1)) / Math.max(1, per), (g.big ? 210 : 150) * u);
    g.box(-10, y - 2, W + 20, rows * (h + gap) + 6 * u, 0, 'rgba(20,8,38,.72)', null);
    list.forEach((i, k) => {
        const [sc, note, tm] = b.seats[i], r = Math.floor(k / per), inRow = Math.min(per, n - r * per);
        const x = W / 2 - (inRow * (w + gap) - gap) / 2 + (k % per) * (w + gap), cy = y + r * (h + gap), out = note === 'out' || note === 'away';
        const c = g.ctx; c.save(); if (out) c.globalAlpha = 0.55;
        g.box(x, cy, w, h, 9 * u, teams && teams[tm] ? teams[tm].hex : s.colors[i], i === s.me ? CREAM : INK, i === s.me ? 3 : 1.5);
        g.face(s.face?.(i), x + h * 0.5, cy + h / 2, h * 0.42, s.colors[i], (s.names[i] || '?')[0].toUpperCase(), s.colors[i]);
        c.restore();
        const ink = teams && teams[tm] ? {} : { flat: true, color: inkOn(s.colors[i]) };
        const tag = TAG[note] || '', sz = g.big ? 20 : 13, narrow = w < 74 * u, wide = g.big;
        g.text(s.names[i] || '', x + h * 1.02, cy + h * (tag && !wide ? 0.34 : 0.52), sz, { body: true, align: 'left', ...ink, max: (wide ? w * (tag ? 0.42 : 0.66) : w - h * 1.05 - (teams ? 4 : 24) * u) });
        if (tag) g.text(tag, wide ? x + w - (teams && s.sameCrewScore ? 8 : 42) * u : x + h * 1.02, cy + h * (wide ? 0.54 : 0.75), wide ? 15 : 9.5, { body: true, align: wide ? 'right' : 'left', color: note === 'pearl' ? GOLD : CREAM, ...ink, max: w - h });
        if (!(teams && s.sameCrewScore) && !(narrow && teams && tag)) g.text(sc, x + w - 5 * u, cy + h * 0.52, g.big ? 22 : 14, { align: 'right', color: GOLD, ...ink });
    });
    return y + rows * (h + gap) + 4 * u;
}
export const clock = s => { const t = Math.max(0, Math.ceil(s)); return t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : String(t); };
