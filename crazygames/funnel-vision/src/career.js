// ============================================================
// FUNNEL VISION: the career. The save, what a finished chase pays out,
// missions, rank, the garage and the daily storm. No DOM.
// ============================================================
import { DAILY_TWISTS, REGIONS, TRUCKS, UPGRADES, mission, missionPay, rankOf, upgradeCost } from './data.js';

export const SAVE_V = 1;
const int = (v, a, b) => { v = Math.floor(+v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a; };
const num = v => Number.isFinite(+v) && +v > 0 ? +v : 0;

// Any save, however broken or edited, comes back as a playable one.
export function clean(s) {
    s = s && typeof s === 'object' ? s : {};
    const lv = {}; for (const u of UPGRADES) lv[u.id] = int(s.lv && s.lv[u.id], 0, u.max);
    const own = ['hatch', ...(Array.isArray(s.own) ? s.own : []).filter(id => id !== 'hatch' && TRUCKS.some(t => t.id === id))];
    const seen = new Set();
    let open = (Array.isArray(s.open) ? s.open : []).filter(m => m && Number.isInteger(m.i) && m.i >= 0 && m.i < 5000 && !seen.has(m.i) && seen.add(m.i)).slice(0, 3).map(m => ({ i: m.i, have: num(m.have) }));
    let next = int(s.next, 0, 5000);
    for (const m of open) next = Math.max(next, m.i + 1);
    while (open.length < 3) open.push({ i: next++, have: 0 });
    const done = int(s.done, 0, 5000), best = {}, tot = {};
    for (const r of REGIONS) best[r.id] = Math.round(num(s.best && s.best[r.id]));
    for (const k of ['runs', 'earned', 'uploads', 'probes', 'cows', 'survived', 'farthest']) tot[k] = Math.round(num(s.tot && s.tot[k]));
    const d = s.daily && typeof s.daily === 'object' ? s.daily : {};
    const o = s.set && typeof s.set === 'object' ? s.set : {};
    const vol = (v, dflt) => v === undefined || !Number.isFinite(+v) ? dflt : Math.max(0, Math.min(1, +v));
    const out = {
        v: SAVE_V, cash: Math.round(num(s.cash)), lv, own: [...new Set(own)], truck: own.includes(s.truck) ? s.truck : 'hatch',
        open, next, done, best, tot, region: REGIONS.some(r => r.id === s.region) ? s.region : 'prairie', seenRank: int(s.seenRank, 1, 9999),
        daily: { day: typeof d.day === 'string' ? d.day.slice(0, 10) : '', best: Math.round(num(d.best)), streak: int(d.streak, 0, 9999), last: typeof d.last === 'string' ? d.last.slice(0, 10) : '' },
        set: { sfx: vol(o.sfx, 1), music: vol(o.music, 0.7), haptics: o.haptics !== false, calm: !!o.calm, low: !!o.low },
    };
    if (REGIONS.find(r => r.id === out.region).rank > rankOf(out.done)) out.region = 'prairie';
    return out;
}

export const isOpen = (sv, region) => rankOf(sv.done) >= region.rank;
export const missionsOf = sv => sv.open.map(m => ({ ...mission(m.i), i: m.i, have: m.have, pay: missionPay(m.i) }));

export function buy(sv, id) {
    const c = upgradeCost(id, sv.lv[id]);
    if (!(sv.cash >= c)) return false;
    sv.cash -= c; sv.lv[id]++; return true;
}
export function buyTruck(sv, id) {
    const t = TRUCKS.find(x => x.id === id);
    if (!t) return false;
    if (sv.own.includes(id)) { sv.truck = id; return true; }
    if (sv.cash < t.cost) return false;
    sv.cash -= t.cost; sv.own.push(id); sv.truck = id; return true;
}

// Stuck on one? Pay its own reward to swap it for the next (it doesn't count as a star).
export function swapMission(sv, i) {
    const k = sv.open.findIndex(m => m.i === i), c = missionPay(i);
    if (k < 0 || sv.cash < c) return false;
    sv.cash -= c; sv.open[k] = { i: sv.next++, have: 0 }; return true;
}

// How far along a mission is, given the chase so far.
export const progress = (m, stats) => m.best ? Math.max(0, stats[m.stat] || 0) : m.have + (stats[m.stat] || 0);

// Pays out a finished chase. Returns what to show.
export function settle(sv, run, day) {
    const S = run.stats, earned = Math.round(S.banked), out = { earned, missions: [], best: false, rankUp: null, opened: [], daily: null };
    const before = rankOf(sv.done);
    sv.cash += earned;
    const t = sv.tot; t.runs++; t.earned += earned; t.uploads += S.banks; t.probes += S.probes; t.cows += S.cows; t.survived += S.survived; t.farthest = Math.max(t.farthest, Math.round(S.air));
    if (day) {
        const d = sv.daily;
        if (d.day !== day) { d.day = day; d.best = 0; }
        if (d.last !== day) {
            d.streak = d.last === dayBefore(day) ? d.streak + 1 : 1; d.last = day;
            const bonus = Math.round(Math.max(100, earned * 0.5) * Math.min(7, d.streak) / 10) * 10;
            sv.cash += bonus; out.daily = { streak: d.streak, bonus };
        }
        if (earned > d.best) { d.best = earned; out.best = true; }
    } else if (earned > (sv.best[run.region.id] || 0)) { out.best = sv.best[run.region.id] > 0; sv.best[run.region.id] = earned; }
    sv.open = sv.open.map(o => {
        const m = mission(o.i), have = progress({ ...m, have: o.have }, S);
        if (have >= m.n) { const pay = missionPay(o.i); sv.cash += pay; sv.done++; out.missions.push({ text: m.text, pay }); return { i: sv.next++, have: 0 }; }
        return { i: o.i, have: m.best ? 0 : have };
    });
    const after = rankOf(sv.done);
    if (after > before) { out.rankUp = after; out.opened = REGIONS.filter(r => r.rank > before && r.rank <= after); }
    return out;
}

// ---- the daily storm: one a day, set by the date, in a region you have open -----
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayBefore = k => { const [y, m, d] = k.split('-').map(Number); return dayKey(new Date(y, m - 1, d - 1)); };
export function daily(day, sv) {
    let h = 2166136261; for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    const open = REGIONS.filter(r => isOpen(sv, r));
    return { seed: h, region: open[h % open.length], twist: DAILY_TWISTS[(h >>> 8) % DAILY_TWISTS.length] };
}
