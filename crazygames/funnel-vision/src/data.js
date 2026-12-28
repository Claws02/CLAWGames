// ============================================================
// FUNNEL VISION: the numbers. Regions, trucks, upgrades, missions.
// No DOM and no three.js, so the test drivers in qa/ can use it.
// ============================================================

// Money zones, measured from the edge of the funnel (metres).
export const BANDS = [
    { r: 95, m: 1 },
    { r: 62, m: 2 },
    { r: 38, m: 4 },
    { r: 20, m: 8 },
];

export const UPGRADES = [
    { id: 'engine', name: 'Engine', icon: 'engine', what: 'Faster, and quicker off the line', max: 10, base: 140, k: 1.95 },
    { id: 'tires', name: 'Tires', icon: 'tires', what: 'Hold on against the wind', max: 10, base: 120, k: 1.95 },
    { id: 'armor', name: 'Armor', icon: 'armor', what: 'Survive more flying junk', max: 10, base: 130, k: 1.92 },
    { id: 'camera', name: 'Camera', icon: 'camera', what: 'Every second of footage pays more', max: 10, base: 190, k: 1.98 },
    { id: 'uplink', name: 'Uplink', icon: 'uplink', what: 'Upload sooner and closer to the storm', max: 10, base: 160, k: 1.9 },
    { id: 'probe', name: 'Probes', icon: 'probe', what: 'Carry more, and each hit pays more', max: 10, base: 170, k: 1.92 },
];
export const upgradeCost = (id, level) => {
    const u = UPGRADES.find(x => x.id === id);
    return level >= u.max ? Infinity : Math.round(u.base * Math.pow(u.k, level) / 5) * 5;
};

// Bought once. mul: how the truck changes what the upgrades add up to.
export const TRUCKS = [
    { id: 'hatch', name: 'Old Dent', cost: 0, note: 'It was free. You can tell.', mul: {} },
    { id: 'pickup', name: 'Haybale', cost: 4000, note: 'Quicker, and it shrugs off junk.', mul: { speed: 1.08, hp: 1.15 } },
    { id: 'van', name: 'Channel 0', cost: 25000, note: 'A news van. Footage pays 30% more.', mul: { cam: 1.3, hp: 1.1 } },
    { id: 'buggy', name: 'Dust Mite', cost: 110000, note: 'Tiny, fast and very hard to hit.', mul: { speed: 1.2, turn: 1.25, hp: 0.9, cam: 1.15 } },
    { id: 'rig', name: 'The Anvil', cost: 400000, note: 'Too heavy to argue with.', mul: { grip: 1.35, hp: 1.6, speed: 1.02, cam: 1.25 } },
    { id: 'tank', name: 'Doorstop', cost: 1200000, note: 'Drives where trucks should not go.', mul: { grip: 1.6, hp: 1.8, speed: 1.14, cam: 1.5 } },
];

// s0..s1: storm strength from start to end. pay: money multiplier.
// vortices: how many funnels. slip: 1 is dry ground, lower slides more.
export const REGIONS = [
    { id: 'prairie', name: 'Gold Prairie', rank: 1, pay: 1, s0: 0.85, s1: 1.45, vortices: 1, slip: 1, speed: 7.5, life: 80, blurb: 'One storm, wide open wheat.' },
    { id: 'mesa', name: 'Red Mesa', rank: 4, pay: 1.8, s0: 1.05, s1: 1.8, vortices: 1, devils: 3, slip: 0.95, speed: 9, life: 85, blurb: 'Dust devils spin off and hunt around.' },
    { id: 'pines', name: 'Twin Pines', rank: 8, pay: 2.6, s0: 1.0, s1: 1.75, vortices: 2, slip: 0.9, speed: 9, life: 90, blurb: 'Two funnels. Watch both.' },
    { id: 'midnight', name: 'Midnight Plains', rank: 12, pay: 4.5, s0: 1.3, s1: 2.25, vortices: 1, slip: 0.9, speed: 11, life: 90, blurb: 'Fast, and the lights are out.' },
    { id: 'frost', name: 'Frostbite Flats', rank: 15, pay: 8, s0: 1.35, s1: 2.35, vortices: 1, devils: 2, slip: 0.55, speed: 10, life: 95, blurb: 'Ice under the tires.' },
    { id: 'ember', name: 'Ember Valley', rank: 19, pay: 13, s0: 1.5, s1: 2.7, vortices: 2, slip: 0.95, speed: 11, life: 100, blurb: 'The storm is on fire.' },
];

export const DAILY_TWISTS = [
    { id: 'none', name: 'Calm before', what: 'No twist today. Pure driving.' },
    { id: 'cows', name: 'Cattle drive', what: 'Cows everywhere. Flying ones pay triple.' },
    { id: 'junk', name: 'Yard sale', what: 'Twice the flying junk, and uploads pay 50% more.' },
    { id: 'rush', name: 'Fast mover', what: 'The storm moves 40% faster.' },
    { id: 'giant', name: 'Big one', what: 'It starts at full strength. Footage pays 50% more.' },
    { id: 'probes', name: 'Science day', what: 'Six extra probes. Hits pay double.' },
];

// What the truck and upgrade levels add up to.
export function stats(levels = {}, truckId = 'hatch') {
    const L = id => Math.max(0, Math.min(10, levels[id] | 0));
    const m = (TRUCKS.find(t => t.id === truckId) || TRUCKS[0]).mul;
    return {
        speed: (25 + 1.7 * L('engine')) * (m.speed || 1),
        accel: 21 + 1.6 * L('engine'),
        grip: (1 + 0.13 * L('tires')) * (m.grip || 1),
        turn: 3.5 * (m.turn || 1),
        hp: Math.round((100 + 16 * L('armor')) * (m.hp || 1)),
        cam: (1 + 0.24 * L('camera')) * (m.cam || 1),
        upRadius: 90 - 2.5 * L('uplink'),
        upTime: 1.1 - 0.07 * L('uplink'),
        probes: 2 + Math.floor((L('probe') + 1) / 2),
        probePay: 60 * (1 + 0.4 * L('probe')),
    };
}

// Things in the world. r: how wide (m). lift: how hard to pull loose (lower goes first).
// solid: stops the truck. pay: what filming it fly is worth.
export const KINDS = {
    hay: { r: 1.1, lift: 0.4, pay: 4 },
    fence: { r: 1.6, lift: 0.35, pay: 2 },
    sign: { r: 0.6, lift: 0.5, pay: 4 },
    cow: { r: 1.0, lift: 0.55, pay: 25, name: 'FLYING COW' },
    bush: { r: 0.9, lift: 0.4, pay: 1 },
    tree: { r: 0.8, lift: 1.0, pay: 2, solid: true },
    rock: { r: 1.9, lift: 99, pay: 0, solid: true },
    car: { r: 2.0, lift: 0.85, pay: 25, solid: true, name: 'FLYING CAR' },
    pole: { r: 0.4, lift: 0.9, pay: 5, solid: true },
    pump: { r: 1.2, lift: 0.95, pay: 40, solid: true, name: 'WINDMILL GONE' },
    barn: { r: 6.0, lift: 1.1, pay: 80, solid: true, name: 'BARN GONE' },
    house: { r: 4.8, lift: 1.2, pay: 90, solid: true, name: 'HOUSE GONE' },
    silo: { r: 2.4, lift: 1.15, pay: 55, solid: true, name: 'SILO GONE' },
};

// ---- missions ------------------------------------------------------------------
// Three are open at a time. Each one done is a star; stars raise the rank.
// stat: a field of run.stats. best: judged in one run. Otherwise it adds up over runs.
const M = (stat, n, text, best) => ({ stat, n, text, best: !!best });
export const MISSIONS = [
    M('banks', 1, 'Upload footage once'),
    M('probes', 1, 'Get a probe into the storm'),
    M('cows', 2, 'Film 2 flying cows'),
    M('banked', 150, 'Upload $150 in one chase', true),
    M('t4', 6, 'Spend 6 s in the x4 zone', true),
    M('barns', 1, 'Film a barn getting wrecked'),
    M('banks', 3, 'Upload 3 times in one chase', true),
    M('smashes', 15, 'Smash 15 fences, signs or hay bales'),
    M('maxBank', 200, 'Upload $200 at once', true),
    M('survived', 2, 'Outlast 2 storms'),
    M('dodges', 12, 'Dodge 12 pieces of flying junk'),
    M('t8', 4, 'Spend 4 s in the x8 zone', true),
    M('probes', 2, 'Land 2 probes in one chase', true),
    M('banked', 800, 'Upload $800 in one chase', true),
    M('air', 150, 'Get thrown 150 m', true),
    M('surges', 3, 'Film 3 surges from the x4 zone or closer'),
    M('streak', 2.5, 'Build a x2.5 streak', true),
    M('cars', 5, 'Film 5 flying cars'),
    M('banks', 6, 'Upload 6 times in one chase', true),
    M('noHit', 1, 'Outlast a storm without one hit', true),
    M('maxBank', 1200, 'Upload $1,200 at once', true),
    M('t8', 12, 'Spend 12 s in the x8 zone', true),
    M('houses', 6, 'Film 6 houses getting wrecked'),
    M('probes', 12, 'Land 12 probes'),
    M('survived', 5, 'Outlast 5 storms'),
    M('banked', 5000, 'Upload $5,000 in one chase', true),
    M('dodges', 25, 'Dodge 25 pieces of junk in one chase', true),
    M('streak', 3, 'Build a x3 streak', true),
    M('cows', 25, 'Film 25 flying cows'),
    M('air', 260, 'Get thrown 260 m', true),
    M('surges', 4, 'Film 4 surges in one chase', true),
    M('t8', 25, 'Spend 25 s in the x8 zone', true),
    M('maxBank', 8000, 'Upload $8,000 at once', true),
    M('probes', 4, 'Land 4 probes in one chase', true),
    M('smashes', 200, 'Smash 200 things'),
    M('banked', 25000, 'Upload $25,000 in one chase', true),
    M('noHit', 2, 'Outlast 2 storms without a hit'),
    M('t8', 40, 'Spend 40 s in the x8 zone', true),
    M('banks', 10, 'Upload 10 times in one chase', true),
    M('maxBank', 30000, 'Upload $30,000 at once', true),
    M('survived', 20, 'Outlast 20 storms'),
    M('banked', 100000, 'Upload $100,000 in one chase', true),
];
// After the list runs out it keeps making harder ones.
export function mission(i) {
    if (i < MISSIONS.length) return MISSIONS[i];
    const k = i - MISSIONS.length, g = 1 + Math.floor(k / 4) * 0.35;
    const n4 = [
        M('banked', Math.round(120000 * g / 1000) * 1000, '', true),
        M('t8', Math.round(Math.min(70, 40 + 4 * k / 4)), '', true),
        M('probes', 10 + 5 * Math.floor(k / 4), ''),
        M('cows', 30 + 10 * Math.floor(k / 4), ''),
    ][k % 4];
    n4.text = [`Upload $${n4.n.toLocaleString('en-US')} in one chase`, `Spend ${n4.n} s in the x8 zone`, `Land ${n4.n} probes`, `Film ${n4.n} flying cows`][k % 4];
    return n4;
}
export const rankOf = done => 1 + Math.floor(done / 1.5);
export const missionPay = i => Math.round(60 * Math.pow(1.17, Math.min(i, 40)) / 10) * 10;
