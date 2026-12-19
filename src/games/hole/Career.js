// ============================================================
// LITTLE BIG CITY — the career behind the SOLO card: why you play again.
//
// Pure logic, no DOM, so qa/hole-career.js can run it in Node.
//
//   coins       every thing you swallow is worth coins (golden things and
//               landmarks are worth a lot); missions pay a bonus
//   upgrades    four of them, bought with coins: Head Start (start bigger),
//               Speed, Overtime (+4 s), Reach. Five levels at list price,
//               then they keep going: each level past 5 costs 1.5× the last
//               and does half as much, until the upgrade reaches its cap
//   missions    three at a time, each done in one round; a done one is
//               replaced by a harder one
//   ranks       missions done → Pothole … Black Hole; each rank unlocks a
//               hole skin
//   daily city  the same city and twist for everyone today, double coins the
//               first run of the day, and a streak
//   new cities  at Black Hole rank you can move on: Downtown → Beach Town →
//               Snowy Peaks → Neon Night → Moon Base → Downtown 2 …. Moving
//               starts upgrades, coins, rank and missions over, keeps every
//               hole you own, pays +50% coins for each city since the first,
//               and makes your hole grow faster (growthFor: +40%, +57%, +69% …).
//               Later cities have more landmarks and megastructures, a
//               tougher Rival, and missions that start harder
//
// The save is one object (HubGame keeps it under Store key 'holeCareer').
// fresh() makes a new one; fix(save) fills in anything an older one lacks.
// ============================================================

import * as City from './City.js';

export const VERSION = 2;

/** Coins for each kind of thing. Golden things are worth GOLD_BONUS more. */
export const VALUE = {
    hydrant: 2, lamp: 2, bin: 2, bench: 3, planter: 3, tree: 3,
    car: 8, van: 12, kiosk: 15, gazebo: 20, bus: 25, shop: 40, building: 120,
    bigtop: 900, tower: 1300, hall: 1600, stadium: 2200,
    mall: 3200, arena: 4200, airport: 5600,
};
export const GOLD_BONUS = 100;
export const RIVAL_BONUS = 300;

export function coinsFor(ev, mul = 1) {
    if (ev.type === 'rivalEaten') return Math.round(RIVAL_BONUS * mul);
    if (ev.type !== 'gulp') return 0;
    return Math.round(((VALUE[ev.kind] || 2) + (ev.gold ? GOLD_BONUS : 0)) * mul);
}

// ── Upgrades ─────────────────────────────────────────────────────────────────
export const PRICES = [1200, 4000, 10000, 20000, 40000];   // the first five levels; a career sim maxes these in ~20 rounds
export const MAX_LEVEL = PRICES.length;                     // the pips on the Upgrades screen; levels go on past it
export const PRICE_STEP = 1.5;                              // each level past MAX_LEVEL costs this × the last
/** How strong `l` levels are: full steps up to MAX_LEVEL, half steps after. */
export const power = l => (l <= MAX_LEVEL ? l : MAX_LEVEL + (l - MAX_LEVEL) * 0.5);
const pct = v => `${Math.round(v * 100)}%`;
export const UPGRADES = [
    { id: 'start', name: 'Head Start', icon: '🌱', val: l => Math.min(4, 1 + 0.1 * power(l)), line: v => `Start at ${v.toFixed(Math.abs(v * 10 - Math.round(v * 10)) > 1e-6 ? 2 : 1)}×` },
    { id: 'speed', name: 'Speed', icon: '💨', val: l => Math.min(1.6, 1 + 0.04 * power(l)), line: v => `${pct(v - 1)} faster` },
    { id: 'time', name: 'Overtime', icon: '⏱️', val: l => Math.min(120, 60 + 4 * power(l)), line: v => `${Math.round(v)} s rounds` },
    { id: 'reach', name: 'Reach', icon: '🧲', val: l => Math.min(1.5, 1 + 0.03 * power(l)), line: v => `Swallow from ${pct(v - 1)} further` },
];
const _up = id => UPGRADES.find(u => u.id === id);
export const level = (save, id) => save.up[id] || 0;
/** What an upgrade does at level `l`, in words. */
export const lineAt = (id, l) => _up(id).line(_up(id).val(l));
/** True once another level would do nothing more (the upgrade's cap). */
export const capped = (save, id) => { const u = _up(id), l = level(save, id); return u.val(l + 1) <= u.val(l) + 1e-9; };
export const priceAt = l => (l < MAX_LEVEL ? PRICES[l] : Math.round(PRICES[MAX_LEVEL - 1] * Math.pow(PRICE_STEP, l - MAX_LEVEL + 1) / 100) * 100);
export const price = (save, id) => (capped(save, id) ? null : priceAt(level(save, id)));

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
    const v = id => _up(id).val(level(save, id));
    return { startSize: v('start'), speed: v('speed'), seconds: v('time'), reach: v('reach') };
}

// ── Cities ───────────────────────────────────────────────────────────────────
/**
 * How much faster a hole grows in city `n`: +40% in Beach Town, then less
 * each city after (+57%, +69%, +80% …), so later cities don't hit the 30× cap
 * in a round. Caleb, Dec 19: after an hour he still couldn't swallow a block.
 */
export const growthFor = n => +(1 + 0.4 * Math.sqrt(Math.max(0, n | 0))).toFixed(2);
/** Which city a save is in (0 = Downtown), its name, what it pays, and how fast you grow there. */
export function cityOf(save) {
    const n = Math.max(0, save.city | 0), th = City.cityTheme(n), lap = Math.floor(n / City.CITIES.length);
    return { n, id: th.id, icon: th.icon, name: lap ? `${th.name} ${lap + 1}` : th.name, mul: 1 + 0.5 * n, growth: growthFor(n) };
}
export const nextCity = save => cityOf({ city: (save.city | 0) + 1 });
/** You can move on once you reach the top rank in this city. */
export const canMove = save => save.done >= RANKS[RANKS.length - 1].at;

/** Move to the next city: a fresh start with every hole kept. False when you can't yet. */
export function moveCity(save, rng = Math.random) {
    if (!canMove(save)) return false;
    const keepSkins = [...new Set([...(save.skins || []), ...RANKS.filter(r => save.done >= r.at).map(r => r.skin)])];
    save.city = (save.city | 0) + 1;
    save.skins = keepSkins;
    save.coins = 0; save.up = {}; save.done = 0;
    save.missions = firstMissions(save.city, rng);
    return true;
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
export const skinUnlocked = (save, skin) => (save.skins || []).includes(skin) || RANKS.some(r => r.skin === skin && save.done >= r.at);

// ── Missions ─────────────────────────────────────────────────────────────────
const KINDS = {   // what a first mission asks for, and the most it ever asks
    car: [8, 36, 'car', 'cars'], van: [4, 18, 'van', 'vans'], bus: [3, 11, 'bus', 'buses'],
    tree: [12, 48, 'tree', 'trees'], bench: [5, 22, 'bench', 'benches'], hydrant: [5, 24, 'hydrant', 'hydrants'],
    kiosk: [2, 8, 'kiosk', 'kiosks'], shop: [4, 28, 'shop', 'shops'], building: [2, 22, 'building', 'buildings'],
};
export const TYPES = ['kind', 'kind', 'size', 'total', 'rival', 'early', 'gold', 'clean', 'landmark', 'haul'];

/** How hard missions are now: one step up every two missions done, and two more for each city since the first. */
export const TOP_TIER = 22;
export const tierOf = (done, city = 0) => Math.min(TOP_TIER, Math.floor(done / 2) + 2 * Math.max(0, city | 0));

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
        case 'size': return { type, n: Math.min(t > 13 ? 16 : 9.5, +(3 + 0.5 * t).toFixed(1)), reward };   // past tier 13 only in later cities, where holes grow past 11×
        case 'total': return { type, n: Math.min(t > 14 ? 600 : 420, 90 + 25 * t), reward };
        case 'rival': return { type, n: t >= 5 ? 2 : 1, reward: reward + 100 };
        case 'early': return { type, n: Math.max(22, 44 - 2 * t), reward };
        case 'gold': return { type, n: Math.min(5, 1 + Math.floor(t / 3)), reward };
        case 'clean': return { type, n: Math.min(t > 13 ? 9 : 7, +(2.5 + 0.35 * t).toFixed(1)), reward };
        case 'landmark': return { type, n: t >= 8 ? 2 : 1, reward: reward + 400 };
        case 'haul': return { type, n: Math.min(t > 14 ? 24000 : 9000, 1000 + 500 * t + (t > 14 ? 1000 * (t - 14) * (t - 14) : 0)), reward };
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
 * `mul` is the city's coin multiplier: tr.coins already includes it.
 */
export function tracker(missions, playerId = 0, mul = 1) {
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
            st.coins += coinsFor(ev, mul);
            if (ev.type === 'gulp') {
                st.eaten += 1;
                if (ev.gold) st.gold += 1;
                if (ev.landmark) st.landmarks += 1;
                st.coinsByKind[ev.kind] = (st.coinsByKind[ev.kind] || 0) + coinsFor(ev, mul);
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
/** The first three missions in a city: a count, a size, and gold (gentle in the first city). */
export function firstMissions(city = 0, rng = Math.random) {
    const t = tierOf(0, city);
    return [makeMission(t, rng, [], 'kind'), makeMission(t, rng, ['kind:car'], 'size'), makeMission(t, rng, [], 'gold')];
}

export function fresh(rng = Math.random) {
    const s = { v: VERSION, coins: 0, up: {}, done: 0, missions: [], skin: 'classic', rounds: 0,
        bestCoins: 0, landmarks: {}, golds: 0, daily: { day: '', best: 0, runs: 0 }, dailyLast: '', dailyStreak: 0,
        city: 0, skins: [], allDone: 0, bestSize: 0 };
    s.missions = firstMissions(0, rng);
    return s;
}

/** Fill in anything a save from an older version lacks; a broken one starts over. */
export function fix(save, rng = Math.random) {
    if (!save || typeof save !== 'object' || typeof save.coins !== 'number') return fresh(rng);
    const base = fresh(rng);
    const s = { ...base, ...save, up: { ...(save.up || {}) }, daily: { ...base.daily, ...(save.daily || {}) }, landmarks: { ...(save.landmarks || {}) } };
    if (!Array.isArray(s.missions) || s.missions.length !== 3 || s.missions.some(m => !m || !TYPES.includes(m.type))) s.missions = base.missions;
    s.coins = Math.max(0, Math.floor(s.coins) || 0);
    s.city = Math.max(0, Math.floor(s.city) || 0);
    s.skins = Array.isArray(save.skins) ? save.skins.filter(k => typeof k === 'string') : [];
    if (typeof save.allDone !== 'number') s.allDone = s.done || 0;   // a version-1 save: every mission so far was in Downtown
    s.v = VERSION;
    return s;
}

/**
 * A round is over: bank the coins (doubled for the first daily run of the
 * day), swap done missions for harder ones, keep the stats. Returns what
 * happened, for the results card.
 */
export function bank(save, tr, { daily = null, size = 1, peak = size, rng = Math.random } = {}) {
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
    const mul = cityOf(save).mul;
    const missionCoins = Math.round(doneMissions.reduce((a, m) => a + m.reward, 0) * mul);
    save.coins += roundCoins + missionCoins;
    save.rounds += 1;
    const newBest = roundCoins > save.bestCoins;
    save.bestCoins = Math.max(save.bestCoins, roundCoins);
    save.golds += tr.state.gold;
    // Replace each done mission with a harder one of another kind.
    doneMissions.forEach(m => {
        save.done += 1; save.allDone = (save.allDone || 0) + 1;
        const i = save.missions.indexOf(m);
        const others = save.missions.filter(x => x !== m);
        const repl = makeMission(tierOf(save.done, save.city), rng, [..._avoid(others), m.type === 'kind' ? 'kind:' + m.kind : m.type]);
        if (i >= 0) save.missions[i] = repl;
    });
    const after = rankOf(save.done);
    const newBestSize = peak > (save.bestSize || 0) + 1e-9;
    save.bestSize = Math.max(save.bestSize || 0, peak);
    return { roundCoins, missionCoins, doneMissions, newBest, newBestSize, dailyFirst, streakUp, streak: save.dailyStreak,
             rankUp: after.i > before.i ? RANKS[after.i] : null, canMove: after.i > before.i && canMove(save), size };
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
