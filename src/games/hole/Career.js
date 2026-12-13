// ============================================================
// LITTLE BIG CITY — the career behind the SOLO card: why you play again.
//
// Pure logic, no DOM, so qa/hole-career.js can run it in Node.
//
//   coins       every thing you swallow is worth coins (golden things and
//               landmarks are worth a lot); missions pay a bonus
//   upgrades    four of them, five levels each, bought with coins:
//               Head Start (start bigger), Speed, Overtime (+4 s), Reach
//   missions    three at a time, each done in one round; a done one is
//               replaced by a harder one
//   ranks       missions done → Pothole … Black Hole; each rank unlocks a
//               hole skin
//   daily city  the same city and twist for everyone today, double coins the
//               first run of the day, and a streak
//
// The save is one object (HubGame keeps it under Store key 'holeCareer').
// fresh() makes a new one; fix(save) fills in anything an older one lacks.
// ============================================================

import * as City from './City.js';

export const VERSION = 1;

/** Coins for each kind of thing. Golden things are worth GOLD_BONUS more. */
export const VALUE = {
    hydrant: 2, lamp: 2, bin: 2, bench: 3, planter: 3, tree: 3,
    car: 8, van: 12, kiosk: 15, gazebo: 20, bus: 25, shop: 40, building: 120,
    bigtop: 900, tower: 1300, hall: 1600, stadium: 2200,
};
export const GOLD_BONUS = 100;
export const RIVAL_BONUS = 300;

export function coinsFor(ev) {
    if (ev.type === 'rivalEaten') return RIVAL_BONUS;
    if (ev.type !== 'gulp') return 0;
    return (VALUE[ev.kind] || 2) + (ev.gold ? GOLD_BONUS : 0);
}

// ── Upgrades ─────────────────────────────────────────────────────────────────
export const PRICES = [1200, 4000, 10000, 20000, 40000];   // a career sim maxes everything in ~20 rounds; coins grow as you do
export const MAX_LEVEL = PRICES.length;
export const UPGRADES = [
    { id: 'start', name: 'Head Start', icon: '🌱', line: l => `Start at ${(1 + 0.1 * l).toFixed(1)}×` },
    { id: 'speed', name: 'Speed', icon: '💨', line: l => `${4 * l}% faster` },
    { id: 'time', name: 'Overtime', icon: '⏱️', line: l => `${60 + 4 * l} s rounds` },
    { id: 'reach', name: 'Reach', icon: '🧲', line: l => `Swallow from ${3 * l}% further` },
];
export const level = (save, id) => save.up[id] || 0;
export const price = (save, id) => (level(save, id) >= MAX_LEVEL ? null : PRICES[level(save, id)]);

/** Buy the next level of an upgrade. True when it was bought. */
export function buy(save, id) {
    const p = price(save, id);
    if (p == null || save.coins < p) return false;
    save.coins -= p;
    save.up[id] = level(save, id) + 1;
    return true;
}

/** What the upgrades do to a round. */
export function effects(save) {
    return {
        startSize: 1 + 0.1 * level(save, 'start'),
        speed: 1 + 0.04 * level(save, 'speed'),
        seconds: 60 + 4 * level(save, 'time'),
        reach: 1 + 0.03 * level(save, 'reach'),
    };
}

// ── Ranks and skins ──────────────────────────────────────────────────────────
export const RANKS = [
    { name: 'Pothole', at: 0, skin: 'classic' },
    { name: 'Manhole', at: 3, skin: 'ocean' },
    { name: 'Sinkhole', at: 7, skin: 'sunset' },
    { name: 'Crater', at: 12, skin: 'candy' },
    { name: 'Canyon', at: 18, skin: 'galaxy' },
    { name: 'Abyss', at: 26, skin: 'magma' },
    { name: 'Black Hole', at: 36, skin: 'blackhole' },
];

/** Where `done` missions put you: the rank, the next one, and how far along. */
export function rankOf(done) {
    let i = 0;
    while (i + 1 < RANKS.length && done >= RANKS[i + 1].at) i++;
    const cur = RANKS[i], next = RANKS[i + 1] || null;
    return { i, name: cur.name, next, into: done - cur.at, need: next ? next.at - cur.at : 0 };
}
export const skinUnlocked = (save, skin) => RANKS.some(r => r.skin === skin && save.done >= r.at);

// ── Missions ─────────────────────────────────────────────────────────────────
const KINDS = {   // what a first mission asks for, and the most it ever asks
    car: [8, 36, 'car', 'cars'], van: [4, 18, 'van', 'vans'], bus: [3, 11, 'bus', 'buses'],
    tree: [12, 48, 'tree', 'trees'], bench: [5, 22, 'bench', 'benches'], hydrant: [5, 24, 'hydrant', 'hydrants'],
    kiosk: [2, 8, 'kiosk', 'kiosks'], shop: [4, 28, 'shop', 'shops'], building: [2, 22, 'building', 'buildings'],
};
export const TYPES = ['kind', 'kind', 'size', 'total', 'rival', 'early', 'gold', 'clean', 'landmark', 'haul'];

/** How hard missions are now: one step up every two missions done. */
export const tierOf = done => Math.min(14, Math.floor(done / 2));

/** A new mission of `type` (or a random one) at tier `t`. `rng` is () → 0..1. */
export function makeMission(t, rng = Math.random, avoid = [], type = null) {
    const free = TYPES.filter(x => (x === 'kind' || !avoid.includes(x)) && (x !== 'landmark' || t >= 2));
    type ||= free[Math.floor(rng() * free.length)];
    const grow = 1 + 0.32 * t;
    const reward = 300 + 150 * t;
    switch (type) {
        case 'kind': {
            const ks = Object.keys(KINDS).filter(k => !avoid.includes('kind:' + k) && (k !== 'building' || t >= 1));
            const k = ks[Math.floor(rng() * ks.length)], [base, cap] = KINDS[k];
            return { type, kind: k, n: Math.min(cap, Math.round(base * grow)), reward };
        }
        case 'size': return { type, n: Math.min(9.5, +(3 + 0.5 * t).toFixed(1)), reward };
        case 'total': return { type, n: Math.min(420, 90 + 25 * t), reward };
        case 'rival': return { type, n: t >= 5 ? 2 : 1, reward: reward + 100 };
        case 'early': return { type, n: Math.max(22, 44 - 2 * t), reward };
        case 'gold': return { type, n: Math.min(5, 1 + Math.floor(t / 3)), reward };
        case 'clean': return { type, n: Math.min(7, +(2.5 + 0.35 * t).toFixed(1)), reward };
        case 'landmark': return { type, n: t >= 8 ? 2 : 1, reward: reward + 400 };
        case 'haul': return { type, n: Math.min(9000, 1000 + 500 * t), reward };
        default: return makeMission(t, rng, avoid, 'kind');
    }
}

const _avoid = list => list.map(m => (m.type === 'kind' ? 'kind:' + m.kind : m.type));

/** The words for a mission. */
export function label(m) {
    const n = m.n;
    switch (m.type) {
        case 'kind': return `Swallow ${n} ${n === 1 ? KINDS[m.kind][2] : KINDS[m.kind][3]}`;
        case 'size': return `Grow to ${n}×`;
        case 'total': return `Swallow ${n} things`;
        case 'rival': return n === 1 ? 'Eat the Crimson Rival' : `Eat the Rival ${n} times`;
        case 'early': return `Swallow a building in the first ${n} s`;
        case 'gold': return n === 1 ? 'Swallow a golden thing' : `Swallow ${n} golden things`;
        case 'clean': return `Reach ${n}× without being swallowed`;
        case 'landmark': return n === 1 ? 'Swallow a landmark' : `Swallow ${n} landmarks`;
        case 'haul': return `Earn ${n.toLocaleString('en-US')} coins in one round`;
        default: return '?';
    }
}
export const icon = m => ({ kind: '🎯', size: '📏', total: '🍽️', rival: '😈', early: '⚡', gold: '✨', clean: '🛡️', landmark: '🏟️', haul: '🪙' }[m.type] || '🎯');

/**
 * One round's mission tracker. Feed it every engine event (with the world)
 * and call tick(world) each frame; it reports missions as they're done.
 *   const tr = tracker(save.missions)
 *   tr.event(ev, w) → [mission just done…]     tr.tick(w) → [mission just done…]
 *   tr.rows() → [{ m, text, have, need, done, failed }]   tr.coins   tr.completed
 */
export function tracker(missions, playerId = 0) {
    const rows = missions.map(m => ({ m, have: 0, done: false, failed: false }));
    const st = { coins: 0, swallowed: false, gold: 0, landmarks: 0, eaten: 0, maxSize: 1, coinsByKind: {} };
    const finish = r => { if (r.done || r.failed) return null; r.done = true; return r.m; };
    const progress = (r, w) => {
        const m = r.m;
        if (r.done || r.failed) return null;
        switch (m.type) {
            case 'size': r.have = Math.min(m.n, +st.maxSize.toFixed(1)); return st.maxSize >= m.n ? finish(r) : null;
            case 'total': r.have = Math.min(m.n, st.eaten); return st.eaten >= m.n ? finish(r) : null;
            case 'gold': r.have = Math.min(m.n, st.gold); return st.gold >= m.n ? finish(r) : null;
            case 'landmark': r.have = Math.min(m.n, st.landmarks); return st.landmarks >= m.n ? finish(r) : null;
            case 'haul': r.have = Math.min(m.n, st.coins); return st.coins >= m.n ? finish(r) : null;
            case 'clean': r.have = Math.min(m.n, +st.maxSize.toFixed(1)); return st.maxSize >= m.n ? finish(r) : null;
            case 'early': if (w && w.t > m.n && !r.done) { r.failed = true; } return null;
            default: return r.have >= m.n ? finish(r) : null;
        }
    };
    const api = {
        state: st,
        get coins() { return st.coins; },
        get completed() { return rows.filter(r => r.done).map(r => r.m); },
        event(ev, w) {
            const out = [];
            if (ev.p !== playerId) return out;
            st.coins += coinsFor(ev);
            if (ev.type === 'gulp') {
                st.eaten += 1;
                if (ev.gold) st.gold += 1;
                if (ev.landmark) st.landmarks += 1;
                st.coinsByKind[ev.kind] = (st.coinsByKind[ev.kind] || 0) + coinsFor(ev);
                rows.forEach(r => {
                    if (r.done) return;
                    if (r.m.type === 'kind' && r.m.kind === ev.kind) r.have += 1;
                    if (r.m.type === 'early' && !r.failed && (ev.kind === 'building' || ev.landmark) && w && w.t <= r.m.n) { r.have = 1; out.push(finish(r)); }
                });
            } else if (ev.type === 'rivalEaten') {
                rows.forEach(r => { if (r.m.type === 'rival' && !r.done) r.have += 1; });
            } else if (ev.type === 'swallowed') {
                st.swallowed = true;
                rows.forEach(r => { if (r.m.type === 'clean' && !r.done) r.failed = true; });
            }
            rows.forEach(r => { const d = progress(r, w); if (d) out.push(d); });
            return out.filter(Boolean);
        },
        tick(w) {
            const p = w.players[playerId];
            st.maxSize = Math.max(st.maxSize, City.sizeOf(p));
            const out = [];
            rows.forEach(r => { const d = progress(r, w); if (d) out.push(d); });
            return out;
        },
        rows() {
            return rows.map(r => ({ m: r.m, text: label(r.m), have: r.have, need: r.m.n, done: r.done, failed: r.failed }));
        },
    };
    return api;
}

// ── The save ─────────────────────────────────────────────────────────────────
export function fresh(rng = Math.random) {
    const s = { v: VERSION, coins: 0, up: {}, done: 0, missions: [], skin: 'classic', rounds: 0,
        bestCoins: 0, landmarks: {}, golds: 0, daily: { day: '', best: 0, runs: 0 }, dailyLast: '', dailyStreak: 0 };
    // The first three are gentle on purpose: a car count, a size, and gold.
    s.missions = [makeMission(0, rng, [], 'kind'), makeMission(0, rng, ['kind:car'], 'size'), makeMission(0, rng, [], 'gold')];
    return s;
}

/** Fill in anything a save from an older version lacks; a broken one starts over. */
export function fix(save, rng = Math.random) {
    if (!save || typeof save !== 'object' || typeof save.coins !== 'number') return fresh(rng);
    const base = fresh(rng);
    const s = { ...base, ...save, up: { ...(save.up || {}) }, daily: { ...base.daily, ...(save.daily || {}) }, landmarks: { ...(save.landmarks || {}) } };
    if (!Array.isArray(s.missions) || s.missions.length !== 3 || s.missions.some(m => !m || !TYPES.includes(m.type))) s.missions = base.missions;
    s.coins = Math.max(0, Math.floor(s.coins) || 0);
    s.v = VERSION;
    return s;
}

/**
 * A round is over: bank the coins (doubled for the first daily run of the
 * day), swap done missions for harder ones, keep the stats. Returns what
 * happened, for the results card.
 */
export function bank(save, tr, { daily = null, size = 1, rng = Math.random } = {}) {
    const before = rankOf(save.done);
    const doneMissions = tr.completed;
    let roundCoins = tr.coins;
    let dailyFirst = false, streakUp = false;
    if (daily) {
        if (save.daily.day !== daily.day) save.daily = { day: daily.day, best: 0, runs: 0 };
        dailyFirst = save.daily.runs === 0;
        save.daily.runs += 1;
        if (dailyFirst) roundCoins *= 2;
        save.daily.best = Math.max(save.daily.best, roundCoins);
        if (save.dailyLast !== daily.day) {
            save.dailyStreak = save.dailyLast === daily.yesterday ? save.dailyStreak + 1 : 1;
            save.dailyLast = daily.day;
            streakUp = true;
        }
    }
    const missionCoins = doneMissions.reduce((a, m) => a + m.reward, 0);
    save.coins += roundCoins + missionCoins;
    save.rounds += 1;
    const newBest = roundCoins > save.bestCoins;
    save.bestCoins = Math.max(save.bestCoins, roundCoins);
    save.golds += tr.state.gold;
    // Replace each done mission with a harder one of another kind.
    doneMissions.forEach(m => {
        save.done += 1;
        const i = save.missions.indexOf(m);
        const others = save.missions.filter(x => x !== m);
        const repl = makeMission(tierOf(save.done), rng, [..._avoid(others), m.type === 'kind' ? 'kind:' + m.kind : m.type]);
        if (i >= 0) save.missions[i] = repl;
    });
    const after = rankOf(save.done);
    return { roundCoins, missionCoins, doneMissions, newBest, dailyFirst, streakUp, streak: save.dailyStreak,
             rankUp: after.i > before.i ? RANKS[after.i] : null, size };
}

// ── The twist of the day ─────────────────────────────────────────────────────
export const MOD_IDS = ['gold', 'rush', 'landmarks', 'hunt'];
/** Today's daily city: a seed and a twist from the date (the same on every phone). */
export function dailyOf(day, hash) {
    const h = hash(`${day}:holeCity`);
    return { day, seed: h % 1000000007, mod: MOD_IDS[h % MOD_IDS.length] };
}
/** An ordinary round: a twist one time in three, never in the first two rounds. */
export function rollMod(save, rng = Math.random) {
    if (save.rounds < 2 || rng() > 0.34) return null;
    return MOD_IDS[Math.floor(rng() * MOD_IDS.length)];
}
