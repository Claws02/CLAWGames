// Small shared helpers for the live-room games: pure, no DOM, so every game's
// rules run in plain Node (qa/live-sims.mjs).

/** mulberry32: the host's random, seeded by the round. */
export function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const r2 = v => Math.round(v * 100) / 100;
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}
/** A stick reading from a phone, made safe: two numbers, at most one long. */
export function stick(m) {
    let x = Number(m.x) || 0, y = Number(m.y) || 0;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return [x, y];
}
/** The last second or so of happenings, for sounds and splashes on every screen. */
export class Events {
    constructor() { this.list = []; this.id = 0; }
    add(kind, x = 0, y = 0, a = -1, b = -1) { this.list.push([++this.id, kind, r2(x), r2(y), a, b]); if (this.list.length > 14) this.list.shift(); }
    view() { return this.list.slice(-8); }
}
export const TEAMS = [
    { name: 'CORAL', hex: '#ff6b4a', mark: 'circle' },
    { name: 'TIDE', hex: '#27c4b8', mark: 'square' },
    { name: 'SUN', hex: '#ffd23f', mark: 'tri' },
];
