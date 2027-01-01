// ELEMENTAL: a fight with every move a swipe. The thumb does a list of strokes; the others fight back.   elemental-fight:ffa
import { arena } from './elemental-great.mjs';
const S = { tap: [[0, 0]], up: [[0, 0], [0, -60], [0, -130], [0, -200]], down: [[0, 0], [0, 60], [0, 130], [0, 190]], side: [[0, 0], [70, 4], [150, 0], [230, -6]], left: [[0, 0], [-70, 4], [-150, 0], [-230, -6]], circle: Array.from({ length: 13 }, (_, i) => [Math.sin(i / 12 * 6.28) * 70, -70 + Math.cos(i / 12 * 6.28) * 70]) };
const LIST = ['up', 'tap', 'side', 'circle', 'tap', 'up', 'circle', 'side', 'up', 'down', 'tap', 'circle', 'left', 'up', 'tap', 'side'];
export default {
    url: '?scene=training', secs: 20,
    setup: c => arena(c, { opponent: c.args[0] || 'ffa', skill: 'hard', hurt: 'off' }),
    async ready(c) { await c.ff(1.2); c.q = []; c.n = 0; c.rest = 0; },
    async frame(c, t, n) {
        if (c.q.length) { const [k, x, y] = c.q.shift(); if (k === 'd') await c.down(x, y); else if (k === 'm') await c.move(x, y); else await c.up(); return; }
        const ready = await c.ev(() => { const L = __EL.lab; if (!L.target) L.next(); return L.hero.ready; });
        if (ready && (c.rest -= 1) <= 0) { const P = S[LIST[c.n++ % LIST.length]], x0 = 300, y0 = 640; c.q.push(['d', x0 + P[0][0], y0 + P[0][1]], ...P.slice(1).map(([x, y]) => ['m', x0 + x, y0 + y]), ['u']); c.rest = Math.round(c.FPS * 0.12); }
    },
    note: c => c.ev(() => ({ over: !!__EL.lab.over, hp: __EL.lab.fighters.filter(f => !f.hero).map(f => Math.round(f.c?.hp ?? -1)) })),
};
