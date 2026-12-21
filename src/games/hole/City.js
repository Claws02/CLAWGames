// ============================================================
// LITTLE BIG CITY — the engine: an endless city made of tiles, holes that
// swallow whatever is smaller than them, and the Crimson Rival hole that hunts.
//
// From Caleb's "Little Big City — Endless Hole" (2-player split screen), made
// into a module for any number of holes:
//
//   const w = createCity({ seed, players: [{ name, color, glint }] })
//   step(w, dt, inputs)       inputs[i] = { dx, dy } (−1..1); pushes w.events
//   botInput(w, i)            a steering input for a bot hole
//   drawView(ctx, w, i, rect) one player's camera, clipped to rect
//   sizeOf(p)                 how big a hole is (1.0× at the start)
//
// Solo extras (all optional, so the arcade and online rounds are unchanged):
//   players[i]: startSize (×), speed (×), reach (×), skin (a SKINS id)
//   mods: { gold, rush, landmarks, hunt }  today's twist (see MODS)
//   city: which of the CITIES it looks like (0 = Downtown), with a tougher
//         Rival and more landmarks in later ones
//   growth: ×how fast the players' holes grow (1 by default; the career's
//         later cities pass more). The Rival never gets it.
//   arena: { half, shrinkAt, shrinkTo, shrinkOver } walls the city in: a
//         square 2·half px across round the start, that closes in to
//         shrinkTo of its size from shrinkAt s over shrinkOver s. Holes and
//         the Rival stay inside; respawns land inside. (Two-player PvP.)
//   pvp: swallowing the other hole pays more (a quarter of what it had grown,
//         up to +15%), and the one swallowed comes back at least 55% of
//         the size of the hole that ate it, so it stays in the fight.
//   maxR: how big a hole can grow (MAX_R by default). Past MAX_R the city
//         also builds MEGA structures (a mall, a castle, an airport), more
//         of them further from the start, so a hole can keep growing to 30×
// Rare tiles hold a LANDMARK (big-top, skyscraper, city hall, stadium) that
// only a 6–9× hole can swallow, and a few props are GOLDEN. Gulp events
// carry the kind, so the solo card can count missions.
//
// No DOM, no clocks: the shell (Play.js) owns the loop, the canvas and the
// sounds. The city is the same from the same seed, and the rival's choices
// come from the seeded generator, so every phone in an online round gets the
// same city and the same rival.
// ============================================================

export const TILE = 640;          // a city block with its roads
export const BASE_R = 22;         // a new hole
export const MAX_R = 240;          // the arcade's cap (10.9×)
export const BIG_R = 660;          // the solo career's cap (30×)
export const GRACE = 10;          // s at the start when holes can't swallow each other

const BUILDING_COLORS = ['#e8a87c', '#8eb8c9', '#e28b7d', '#ccb880', '#a79bc9', '#83b89d', '#d9c8a6', '#e3b06b'];
const SHOP_COLORS = ['#f09d82', '#7ec2b4', '#f2cc73', '#96b4e0', '#d898b7'];
const CAR_COLORS = ['#e07867', '#e8be56', '#67a9c2', '#9b8cc4', '#6bb88a', '#f09459'];

/**
 * The cities of the solo career, in order (after Moon Base it starts round
 * again). Each is a palette: the ground, the roads, the trees, and the
 * colours its buildings, shops and cars are painted from.
 */
export const CITIES = [
    { id: 'downtown', name: 'Downtown', icon: '🏙️', bg: '#dce9dc', road: '#9db0a6', line: 'rgba(255,255,255,.55)', zebra: 'rgba(255,255,255,.45)',
      block: '#f1efe0', lawn: '#d7e7d7', path: '#e8e7d8', tree: ['#418a60', '#65ad7a'], bus: ['#f0c44d', '#f7d87c'],
      buildings: BUILDING_COLORS, shops: SHOP_COLORS, cars: CAR_COLORS },
    { id: 'beach', name: 'Beach Town', icon: '🏖️', bg: '#f4e7c5', road: '#b3ab98', line: 'rgba(255,255,255,.7)', zebra: 'rgba(255,255,255,.55)',
      block: '#fbf4de', lawn: '#f1dfae', path: '#f7ecd0', tree: ['#2c977a', '#62c7a4'], bus: ['#36b5c9', '#8fe0ea'],
      buildings: ['#f7b2a8', '#9fd6d0', '#ffd58a', '#a9c7f0', '#f6c6e0', '#b7e4c7', '#ffe3a3'], shops: ['#ff9f87', '#5fc9c0', '#ffd166', '#8ab6ff', '#f49ac2'], cars: ['#ff6f61', '#ffc845', '#3fc1c9', '#b689e0', '#5ccf8f', '#ff9a4d'] },
    { id: 'snow', name: 'Snowy Peaks', icon: '🏔️', bg: '#e6edf2', road: '#93a1ad', line: 'rgba(255,255,255,.75)', zebra: 'rgba(255,255,255,.6)',
      block: '#ffffff', lawn: '#edf3f7', path: '#dfe7ee', tree: ['#2c6450', '#e9f3f2'], bus: ['#d9473b', '#f08a80'],
      buildings: ['#b5674d', '#8a6f5a', '#d9a066', '#6f8fa6', '#c9b8a0', '#a4553f'], shops: ['#d9534f', '#4f8fbf', '#e0a63c', '#7a9e7e', '#b07cc6'], cars: ['#c9403a', '#e2a43a', '#3f7fb5', '#6d6a9e', '#4c9a72', '#3a4652'] },
    { id: 'neon', name: 'Neon Night', icon: '🌃', bg: '#14122a', road: '#2b2849', line: 'rgba(255,92,220,.65)', zebra: 'rgba(120,230,255,.45)',
      block: '#221f3d', lawn: '#192c3c', path: '#2c2951', tree: ['#0f6b5c', '#2bd8b4'], bus: ['#ffd23f', '#fff09a'],
      buildings: ['#ff4fa3', '#3fd0ff', '#b06bff', '#ffd23f', '#2de2a0', '#ff7b3f'], shops: ['#ff5fb8', '#45e0ff', '#c38bff', '#ffe066', '#46f0b2'], cars: ['#ff3c8e', '#3fd0ff', '#ffd23f', '#a66bff', '#2de2a0', '#ff8a3d'] },
    { id: 'moon', name: 'Moon Base', icon: '🌙', bg: '#2a2c35', road: '#4a4d59', line: 'rgba(255,220,120,.55)', zebra: 'rgba(255,255,255,.35)',
      block: '#6b6e7a', lawn: '#848796', path: '#777a87', tree: ['#3f78a8', '#a9d8f7'], bus: ['#e8eaf0', '#ffffff'],
      buildings: ['#c9ccd6', '#9aa3b8', '#e0b55b', '#7f8bb0', '#d8dbe4'], shops: ['#f0f2f7', '#e0b55b', '#9fc6e8', '#c7a1e6', '#e88a6a'], cars: ['#e8eaf0', '#e0b55b', '#9fc6e8', '#ff7a5c', '#b6bccb', '#7fd1a8'] },
];
/** The look of city number `n` (it wraps round after the last). */
export const cityTheme = n => CITIES[(((n | 0) % CITIES.length) + CITIES.length) % CITIES.length];
let _th = CITIES[0];   // the palette being drawn (drawView sets it; drawing is synchronous)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
export const sizeOf = p => p.r / BASE_R;
/** Keep a point inside the arena's walls (a hole's centre may reach the wall). */
function _wall(w, o) {
    const A = w.arena;
    if (!A) return;
    const c = A.cur;
    if (o.x < -c) { o.x = -c; if (o.vx < 0) o.vx = 0; } else if (o.x > c) { o.x = c; if (o.vx > 0) o.vx = 0; }
    if (o.y < -c) { o.y = -c; if (o.vy < 0) o.vy = 0; } else if (o.y > c) { o.y = c; if (o.vy > 0) o.vy = 0; }
}
/** How big the arena is right now (half its width), or 0 with no walls. */
export const arenaHalf = w => (w.arena ? w.arena.cur : 0);

function _rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function _hash(w, x, y, n = 0) {
    let v = Math.imul((x | 0) ^ w.seed, 0x45d9f3b) ^ Math.imul(((y + n) | 0), 0x27d4eb2d);
    v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}

// ── The world ────────────────────────────────────────────────────────────────
export function createCity({ seed = 20261212, players = [{ name: 'P1', color: '#219a70' }], rival = true, mods = {}, city = 0, maxR = MAX_R, growth = 1, arena = null, pvp = false } = {}) {
    const n = players.length;
    const w = {
        seed: seed | 0, tiles: new Map(), t: 0, rng: _rng(seed ^ 0x9e3779b9), mods: { ...mods },
        city: Math.max(0, city | 0), theme: cityTheme(city), maxR: clamp(maxR, MAX_R, BIG_R), mega: maxR > MAX_R, growth: clamp(growth, 1, 4), pvp: !!pvp,
        arena: arena ? { half: arena.half, cur: arena.half, shrinkAt: arena.shrinkAt ?? Infinity, shrinkTo: arena.shrinkTo ?? 1, shrinkOver: arena.shrinkOver ?? 30, warned: false } : null,
        rival: null, rivalOn: rival, rivalTimer: mods.hunt ? 2.5 : 4.5, rivalsEaten: 0,
        popups: [], events: [], views: players.map(() => ({ w: 400, h: 400 })),
        players: players.map((p, i) => {
            const a = n === 1 ? 0 : (i / n) * Math.PI * 2, d = n === 1 ? 0 : 140;
            const x = Math.cos(a) * d, y = Math.sin(a) * d;
            return {
                id: i, name: p.name, rim: p.color, glint: p.glint || '#ffffffaa',
                x, y, vx: 0, vy: 0, r: BASE_R * clamp(p.startSize || 1, 1, 4), heading: 0, pulse: 0, score: 0, kos: 0,
                speedMul: p.speed || 1, reach: p.reach || 1, skin: SKINS[p.skin] || null,
                respawn: 0, invuln: 0, danger: 0, falling: [], best: clamp(p.startSize || 1, 1, 4),
                cam: { x, y, zoom: 0.92 },
            };
        }),
    };
    return w;
}

function _tile(w, tx, ty) {
    const id = tx + ',' + ty;
    let out = w.tiles.get(id);
    if (out) return out;
    out = [];
    const h = (x, y, k) => _hash(w, x, y, k);
    const ox = tx * TILE, oy = ty * TILE;
    // A landmark fills a whole block now and then (never right next to the start).
    // In the solo career (w.mega) there are more of them further out and in later
    // cities, and some are MEGA structures that only a 10×+ hole can swallow.
    const far = Math.abs(tx) + Math.abs(ty), th = w.theme;
    const lmChance = (w.mods.landmarks ? 0.22 : 0.08) + (w.mega ? clamp(0.03 * (far - 3), 0, 0.18) + 0.02 * Math.min(w.city, 5) : 0);
    const landmark = far >= 2 && h(tx, ty, 40) < lmChance;
    if (landmark) {
        const megaChance = w.mega ? clamp(0.12 * (far - 2) + 0.08 * w.city, 0, 0.75) : 0;
        const pool = h(tx * 7, ty * 3, 43) < megaChance ? MEGA : LANDMARKS;
        const L = pool[Math.floor(h(tx * 3, ty * 5, 41) * pool.length)];
        const cx = ox + TILE / 2, cy = oy + TILE / 2;
        out.push({ kind: L.kind, x: cx, y: cy, r: L.r, rot: 0, tier: 5, landmark: true, color: L.color });
        [[ox + 84, oy + 84], [ox + TILE - 84, oy + 84], [ox + 84, oy + TILE - 84], [ox + TILE - 84, oy + TILE - 84]].forEach(([x, y], idx) => {
            out.push({ kind: 'tree', x, y, r: 14, rot: idx, tier: 1 });
            out.push({ kind: idx % 2 ? 'lamp' : 'bench', x: x + (x < cx ? 26 : -26), y, r: idx % 2 ? 7 : 10, rot: Math.PI / 2, tier: 1 });
        });
    }
    // Four quadrants inside each tile: a park, shops and cottages, or one big building.
    if (!landmark) for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {
        const qLeft = ox + 60 + qx * 268, qTop = oy + 60 + qy * 268, qSize = 252;
        const qCx = qLeft + qSize / 2, qCy = qTop + qSize / 2;
        const roll = h(tx * 7 + qx * 3, ty * 11 + qy * 5, 1);
        if (roll < 0.24) {
            out.push({ kind: 'gazebo', x: qCx, y: qCy, r: 26, color: '#e5d4b3', rot: roll * Math.PI, tier: 2 });
            for (let k = 0; k < 9; k++) {
                const a = (k / 9) * Math.PI * 2 + h(tx + k, ty - k, 2) * 0.4;
                const dist = lerp(52, 102, h(tx * 5 + k, ty * 3 + qx, 3));
                const kinds = ['tree', 'tree', 'tree', 'bench', 'lamp', 'planter'];
                const kind = kinds[Math.floor(h(tx + k * 7, ty + qy * 13, 4) * kinds.length)];
                out.push({ kind, x: qCx + Math.cos(a) * dist, y: qCy + Math.sin(a) * dist, r: { tree: 14, bench: 10, lamp: 7, planter: 10 }[kind], rot: a + Math.PI / 2, tier: 1 });
            }
        } else if (roll < 0.56) {
            for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
                const cx = qLeft + 62 + sx * 128, cy = qTop + 62 + sy * 128;
                const hv = h(tx * 13 + qx + sx, ty * 17 + qy + sy, 5);
                if (hv < 0.35) out.push({ kind: 'kiosk', x: cx, y: cy, w: 44, h: 36, r: 22, color: th.shops[Math.floor(hv * 17) % th.shops.length], rot: (sx + sy) % 2 === 0 ? 0 : Math.PI / 2, tier: 2 });
                else {
                    const bw = lerp(66, 86, h(tx + sx, ty + sy, 6)), bh = lerp(60, 82, h(tx - sx, ty + sy, 7));
                    out.push({ kind: 'shop', x: cx, y: cy, w: bw, h: bh, r: Math.min(bw, bh) * 0.5, color: th.shops[Math.floor(h(tx + qx + sx, ty + qy + sy, 8) * th.shops.length)], rot: 0, tier: 3 });
                }
            }
            for (let k = 0; k < 4; k++) {
                out.push({ kind: k % 2 === 0 ? 'tree' : 'planter', x: qLeft + lerp(16, qSize - 16, h(tx * 9 + k, ty + qx, 9)), y: qTop + lerp(16, qSize - 16, h(tx + qy, ty * 9 + k, 10)), r: k % 2 === 0 ? 13 : 9, rot: k, tier: 1 });
            }
        } else {
            const inset = lerp(24, 48, h(tx * 3 + qx, ty * 5 + qy, 11)), bw = qSize - inset * 2;
            out.push({ kind: 'building', x: qCx, y: qCy, w: bw, h: bw, r: bw * 0.48, color: th.buildings[Math.floor(h(tx + qx * 3, ty + qy * 7, 12) * th.buildings.length)], rot: 0, tier: 4 });
            [[qLeft + 12, qTop + 12], [qLeft + qSize - 12, qTop + 12], [qLeft + 12, qTop + qSize - 12], [qLeft + qSize - 12, qTop + qSize - 12], [qCx, qTop + 10], [qCx, qTop + qSize - 10]].forEach(([x, y], idx) => {
                const kinds = ['tree', 'lamp', 'hydrant', 'bin', 'bench', 'planter'];
                const kind = kinds[Math.floor(h(tx + idx * 5 + qx, ty + idx * 3 + qy, 13) * kinds.length)];
                out.push({ kind, x, y, r: { tree: 13, lamp: 7, hydrant: 6, bin: 8, bench: 10, planter: 10 }[kind], rot: idx * 1.1, tier: 1 });
            });
        }
    }
    // Cars, vans and buses along the roads (most of them driving), hydrants and bins.
    const cars = w.mods.rush ? 22 : 14;
    for (let k = 0; k < cars; k++) {
        const horiz = h(tx * 29 + k, ty * 17 + k, 20) > 0.5;
        const along = lerp(80, TILE - 80, h(tx * 19 + k, ty * 23 + k, 21));
        const lane = h(tx + k * 11, ty - k * 7, 22) > 0.5 ? 22 : TILE - 22;
        const vRoll = h(tx * 7 + k, ty * 13 + k, 23);
        let kind = 'car', r = 16, tier = 2;
        if (vRoll < 0.22) { kind = 'van'; r = 21; }
        else if (vRoll < 0.34) { kind = 'bus'; r = 27; tier = 3; }
        else if (vRoll > 0.82) { kind = vRoll > 0.91 ? 'hydrant' : 'bin'; r = kind === 'hydrant' ? 6 : 8; tier = 1; }
        const dir = lane < TILE / 2 ? 1 : -1;
        const drives = (kind === 'car' || kind === 'van' || kind === 'bus') && h(tx + k, ty - k, 25) > 0.35;
        out.push({ kind, x: ox + (horiz ? along : lane), y: oy + (horiz ? lane : along), r, color: th.cars[Math.floor(h(tx + k, ty + k, 24) * th.cars.length)],
            rot: horiz ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2), drive: drives ? (kind === 'bus' ? 28 : 42) * (w.mods.rush ? 1.45 : 1) : 0, tier });
    }
    // Golden things: a few small props and cars shine, and are worth a lot more.
    const goldChance = w.mods.gold ? 0.11 : 0.022;
    out.forEach((o, k) => { if (o.tier <= 2 && h(tx * 31 + k, ty * 37 - k, 42) < goldChance) o.gold = true; });
    w.tiles.set(id, out);
    return out;
}

function _bounds(cam, vw, vh) {
    const hw = vw / 2 / cam.zoom, hh = vh / 2 / cam.zoom;
    return { x0: Math.floor((cam.x - hw) / TILE) - 1, x1: Math.floor((cam.x + hw) / TILE) + 1, y0: Math.floor((cam.y - hh) / TILE) - 1, y1: Math.floor((cam.y + hh) / TILE) + 1 };
}

/** Every object in a tile some camera can see (and a margin), each once. */
function _live(w) {
    const seen = new Set(), list = [];
    w.players.forEach((p, i) => {
        const b = _bounds(p.cam, w.views[i].w, w.views[i].h);
        for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
            const id = x + ',' + y;
            if (!seen.has(id)) { seen.add(id); list.push(..._tile(w, x, y)); }
        }
    });
    if (w.tiles.size > 60 + 40 * w.players.length) {   // forget tiles far from every camera
        for (const key of w.tiles.keys()) {
            const [tx, ty] = key.split(',').map(Number);
            if (w.players.every(p => Math.abs(tx - p.cam.x / TILE) > 6 || Math.abs(ty - p.cam.y / TILE) > 6)) w.tiles.delete(key);
        }
    }
    return list;
}

// ── Rules ────────────────────────────────────────────────────────────────────
export function edible(o, holeR) {
    return holeR > (o.kind === 'building' || o.landmark ? o.r * 1.06 : o.kind === 'shop' ? o.r * 1.12 : o.r * 1.18);
}

/** The four landmarks, smallest first: what size of hole each one needs is r × 1.06 / BASE_R. */
export const LANDMARKS = [
    { kind: 'bigtop', name: 'Big Top', icon: '🎪', r: 122, color: '#e4574f' },
    { kind: 'tower', name: 'Skyscraper', icon: '🏙️', r: 146, color: '#6f8fb8' },
    { kind: 'hall', name: 'City Hall', icon: '🏛️', r: 160, color: '#e9dcc0' },
    { kind: 'stadium', name: 'Stadium', icon: '🏟️', r: 178, color: '#8ea9b8' },
];
/** MEGA structures: only in the solo career (maxR past MAX_R), where holes grow past 11×. */
export const MEGA = [
    { kind: 'mall', name: 'Mega Mall', icon: '🛍️', r: 205, color: '#d9dde3' },
    { kind: 'castle', name: 'Castle', icon: '🏰', r: 232, color: '#a9a39a' },
    { kind: 'airport', name: 'Airport', icon: '✈️', r: 262, color: '#8f979c' },
];
export const landmarkInfo = kind => LANDMARKS.find(L => L.kind === kind) || MEGA.find(L => L.kind === kind) || null;

/** Today's twist: a round can carry one of these (the solo card picks; online rounds never do). */
export const MODS = {
    gold: { name: 'Gold Rush', icon: '✨', blurb: 'Five times the golden things.' },
    rush: { name: 'Rush Hour', icon: '🚗', blurb: 'More traffic, driving faster.' },
    landmarks: { name: 'Landmark Day', icon: '🏟️', blurb: 'Landmarks on every other block.' },
    hunt: { name: 'Rival Hunt', icon: '😈', blurb: 'The Rival comes sooner and grows faster.' },
};

/** Hole looks for the solo card. Each is a rim, a glint and the colours inside. */
export const SKINS = {
    classic: { name: 'Classic', rim: '#219a70', glint: '#73e2b7', core: ['#081014', '#132229', '#213842'] },
    ocean: { name: 'Ocean', rim: '#1f7fd1', glint: '#8fd3ff', core: ['#03121f', '#0b2a44', '#14456b'] },
    sunset: { name: 'Sunset', rim: '#f07a3a', glint: '#ffd08a', core: ['#1a0b10', '#3a1426', '#5c2240'] },
    candy: { name: 'Candy', rim: '#e0569b', glint: '#ffc2e2', core: ['#160a14', '#2e1230', '#4a1d4c'], stripes: '#ffffff' },
    galaxy: { name: 'Galaxy', rim: '#7b5cff', glint: '#d9ccff', core: ['#05030f', '#160f3a', '#2b1f6b'], stars: true },
    magma: { name: 'Magma', rim: '#ff5a1f', glint: '#ffe066', core: ['#1a0500', '#4a0f02', '#8a2a05'], glow: 'rgba(255,120,30,.35)' },
    blackhole: { name: 'Black Hole', rim: '#f5c242', glint: '#fff3c4', core: ['#000000', '#05050a', '#151020'], swirl: true },
};

const GROWTH = { hydrant: 0.16, lamp: 0.17, bin: 0.2, bench: 0.24, planter: 0.24, tree: 0.34, car: 0.68, van: 1.05, kiosk: 1.2, gazebo: 1.38, bus: 1.85, shop: 2.8, building: 5.4,
    bigtop: 14, tower: 17, hall: 19, stadium: 22, mall: 30, castle: 36, airport: 44 };
function _growth(o, holeR) {
    // Small things barely move a big hole: hunt bigger prey.
    return (GROWTH[o.kind] || 0.18) * clamp((o.r / holeR) * 2, 0.1, 1) / (1 + (holeR - BASE_R) * 0.018);
}

function _swallowed(w, victim, by, eater = null) {
    victim.r = Math.max(BASE_R, BASE_R + (victim.r - BASE_R) * (w.pvp ? 0.6 : 0.72));   // loses a quarter of what it grew (40% in PvP)
    if (w.pvp && eater) victim.r = Math.max(victim.r, Math.min(eater.r * 0.62, w.maxR));   // PvP: never knocked out of the fight
    victim.vx = victim.vy = 0;
    victim.respawn = 2.2; victim.invuln = 2.2 + 3; victim.danger = 0;   // 3 s of shield once it's back
    const others = w.players.filter(q => q !== victim && q.respawn <= 0);
    const near = others.length ? others[Math.floor(w.rng() * others.length)] : victim;
    // Come back well away from the Rival (and from whoever just ate you), never next to it.
    const foes = [w.rival, ...w.players.filter(q => q !== victim && q.r > victim.r * 1.12)].filter(Boolean);
    let bx = near.x, by2 = near.y, bestScore = -Infinity;
    for (let k = 0; k < 12; k++) {
        const a = w.rng() * Math.PI * 2, d = 320 + w.rng() * 260;
        const x = near.x + Math.cos(a) * d, y = near.y + Math.sin(a) * d;
        const score = foes.length ? Math.min(...foes.map(f => Math.hypot(x - f.x, y - f.y) - f.r)) : 0;
        if (score > bestScore) { bestScore = score; bx = x; by2 = y; }
    }
    if (w.arena) {   // walled in: anywhere inside, as far from every foe as the walls allow
        const c = w.arena.cur * 0.9;
        bestScore = -Infinity;
        for (let k = 0; k < 24; k++) {
            const x = (w.rng() * 2 - 1) * c, y = (w.rng() * 2 - 1) * c;
            const score = foes.length ? Math.min(...foes.map(f => Math.hypot(x - f.x, y - f.y) - f.r)) : 0;
            if (score > bestScore) { bestScore = score; bx = x; by2 = y; }
        }
    } else if (foes.length && bestScore < 900) {   // still too close: jump clear, away from the nearest foe
        const f = foes.reduce((m, q) => (Math.hypot(near.x - q.x, near.y - q.y) < Math.hypot(near.x - m.x, near.y - m.y) ? q : m));
        const a = Math.atan2(near.y - f.y, near.x - f.x) + (w.rng() - 0.5) * 0.8;
        bx = f.x + Math.cos(a) * (1100 + f.r); by2 = f.y + Math.sin(a) * (1100 + f.r);
    }
    victim.x = bx; victim.y = by2;
    w.events.push({ type: 'swallowed', p: victim.id, by });
    // A Rival that has just eaten wanders off to digest; a new one comes later.
    if (by === 'the Rival' && w.rival) {
        w.popups.push({ x: w.rival.x, y: w.rival.y, vy: -40, life: 1.6, color: '#d62839', text: 'BURP! The Rival wanders off' });
        w.rival = null; w.rivalTimer = 9;
        w.events.push({ type: 'rivalGone' });
    }
}

function _spawnRival(w) {
    const act = w.players.filter(p => p.respawn <= 0);
    const list = act.length ? act : w.players;
    const mx = list.reduce((a, p) => a + p.x, 0) / list.length, my = list.reduce((a, p) => a + p.y, 0) / list.length;
    const avg = list.reduce((a, p) => a + p.r, 0) / list.length;
    const first = w.rivalsEaten === 0, a = w.rng() * Math.PI * 2, d = first ? 760 : 880;
    const tough = 0.04 * Math.min(w.city, 6);   // later cities: a bigger Rival
    const r = clamp(avg * ((first ? 1.24 : 1.18 + Math.min(0.2, w.rivalsEaten * 0.04)) + tough), BASE_R * 1.22, w.maxR * 0.92);
    const far = Math.max(d, avg * 4.5);         // a big hole sees far: start the Rival off screen
    w.rival = { x: mx + Math.cos(a) * far, y: my + Math.sin(a) * far, vx: 0, vy: 0, r, heading: a + Math.PI, pulse: 0 };
    _wall(w, w.rival);
    w.events.push({ type: 'rival', size: r / BASE_R });
}

/** One step. inputs[i] = { dx, dy }; anything missing is "let go". */
export function step(w, dt, inputs = []) {
    w.t += dt;
    const P = w.players;
    const A = w.arena;
    if (A && w.t >= A.shrinkAt) {   // the walls close in
        if (!A.warned) { A.warned = true; w.events.push({ type: 'shrink' }); }
        const k = clamp((w.t - A.shrinkAt) / A.shrinkOver, 0, 1);
        A.cur = A.half * (1 - (1 - A.shrinkTo) * k);
    }
    for (const p of P) {
        if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
        if (p.pulse > 0) p.pulse = Math.max(0, p.pulse - dt * 5);
        const follow = k => { p.cam.x += (p.x - p.cam.x) * (1 - Math.exp(-dt * k)); p.cam.y += (p.y - p.cam.y) * (1 - Math.exp(-dt * k)); };
        if (p.respawn > 0) { p.respawn = Math.max(0, p.respawn - dt); _wall(w, p); follow(5); continue; }
        let { dx = 0, dy = 0 } = inputs[p.id] || {};
        const mag = Math.hypot(dx, dy);
        if (mag > 1) { dx /= mag; dy /= mag; }
        const speed = 260 * p.speedMul * Math.pow(p.r / BASE_R, 0.22), acc = 1 - Math.exp(-dt * 10);
        p.vx += (dx * speed - p.vx) * acc; p.vy += (dy * speed - p.vy) * acc;
        if (mag < 0.05) { const drag = Math.exp(-dt * 6); p.vx *= drag; p.vy *= drag; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        _wall(w, p);
        if (Math.hypot(p.vx, p.vy) > 10) p.heading = Math.atan2(p.vy, p.vx);
        const zoom = clamp(0.92 / Math.pow(p.r / BASE_R, 0.36), 0.24, 0.96);   // never below 0.34 under MAX_R
        p.cam.zoom += (zoom - p.cam.zoom) * (1 - Math.exp(-dt * 3.5));
        follow(7);
        for (let i = p.falling.length - 1; i >= 0; i--) {   // what it ate, spinning down
            const f = p.falling[i];
            f.t += dt * 4.2; f.x = lerp(f.x, p.x, 1 - Math.exp(-dt * 12)); f.y = lerp(f.y, p.y, 1 - Math.exp(-dt * 12)); f.rot += f.spin * dt;
            if (f.t >= 1) p.falling.splice(i, 1);
        }
    }

    // The city: traffic drives, holes eat (the rival first, then whoever is closest in the list).
    const rv = w.rival;
    for (const o of _live(w)) {
        if (o.eaten) continue;
        if (o.drive) { o.x += Math.cos(o.rot) * o.drive * dt; o.y += Math.sin(o.rot) * o.drive * dt; }
        if (rv && edible(o, rv.r) && Math.hypot(o.x - rv.x, o.y - rv.y) < Math.max(rv.r * 0.85, rv.r - o.r * 0.15)) {
            o.eaten = true; rv.r = Math.min(w.maxR, rv.r + _growth(o, rv.r) * 0.45); rv.pulse = 0.8; continue;
        }
        for (const p of P) {
            if (p.respawn > 0 || !edible(o, p.r)) continue;
            if (Math.hypot(o.x - p.x, o.y - p.y) < Math.max(p.r * 0.88, p.r - o.r * 0.15) * p.reach) {
                o.eaten = true;
                p.falling.push({ obj: o, x: o.x, y: o.y, rot: o.rot || 0, spin: (w.rng() > 0.5 ? 1 : -1) * (3 + w.rng() * 3), t: 0 });
                p.score += 1;
                p.r = Math.min(w.maxR, p.r + _growth(o, p.r) * w.growth);   // w.growth: the career's later cities grow you faster (never the Rival)
                p.best = Math.max(p.best, sizeOf(p));
                p.pulse = 1;
                const lm = o.landmark ? landmarkInfo(o.kind) : null;
                w.popups.push({ x: o.x, y: o.y, vy: -38, life: lm ? 2 : 1, color: o.gold ? '#c28a00' : p.rim,
                    text: lm ? `${lm.icon} ${lm.name.toUpperCase()}!` : o.gold ? 'GOLD!' : o.tier >= 4 ? 'HUGE!' : o.tier === 3 ? 'YUM!' : '+1' });
                w.events.push({ type: 'gulp', p: p.id, tier: o.tier, kind: o.kind, gold: !!o.gold, landmark: !!o.landmark });
                break;
            }
        }
    }

    // Hole eats hole: one at least 12% bigger swallows the other (not in the first GRACE seconds).
    if (w.t >= GRACE) for (const a of P) for (const b of P) {
        if (a === b || a.respawn > 0 || b.respawn > 0 || a.invuln > 0 || b.invuln > 0) continue;
        if (a.r > b.r * 1.12 && Math.hypot(a.x - b.x, a.y - b.y) < a.r * 0.8) {
            const gain = w.pvp ? clamp((b.r - BASE_R) * 0.25 + 4, 4, a.r * 0.1) : clamp(b.r * 0.12, 2.5, 10);   // PvP: eating the other hole is the big prize (up to +15%)
            a.r = Math.min(w.maxR, a.r + gain); a.score += 5; a.kos += 1; a.pulse = 1.3;
            a.best = Math.max(a.best, sizeOf(a));
            w.popups.push({ x: b.x, y: b.y, vy: -45, life: 1.4, color: a.rim, text: `${a.name} KO! 💥` });
            w.events.push({ type: 'ko', p: a.id, victim: b.id });
            _swallowed(w, b, a.name, a);
        }
    }

    // The Crimson Rival: hunts the nearest hole it can eat, runs from one that can eat it.
    if (w.rivalOn && !w.rival) {
        P.forEach(p => { p.danger = 0; });
        w.rivalTimer -= dt;
        if (w.rivalTimer <= 0) _spawnRival(w);
    } else if (w.rival) {
        const r = w.rival;
        r.r = Math.min(w.maxR, r.r + (0.1 + w.rivalsEaten * 0.025) * (w.mods.hunt ? 2 : 1) * (1 + 0.3 * Math.min(w.city, 6)) * dt);
        if (r.pulse > 0) r.pulse = Math.max(0, r.pulse - dt * 4);
        let target = null, best = Infinity, flee = null;
        for (const p of P) {
            if (p.respawn > 0) { p.danger = 0; continue; }
            const d = Math.hypot(p.x - r.x, p.y - r.y);
            const threat = r.r > p.r * 1.03 && p.invuln <= 0;
            p.danger = threat ? clamp(1 - (d - r.r) / (340 + r.r * 2.2), 0, 1) * (0.78 + 0.22 * Math.sin(w.t * 9)) : 0;
            if (p.r > r.r * 1.08 && d < 520) flee = p;
            else if (d < best) { best = d; target = p; }
        }
        const focus = flee || target || P[0];
        const tx = focus.x - r.x, ty = focus.y - r.y, dist = Math.hypot(tx, ty) || 1;
        const base = 260 * Math.pow(r.r / BASE_R, 0.22);
        const sp = flee ? base * 0.76 : base * (dist > 750 ? 0.94 : 0.82);
        const ang = Math.atan2((ty / dist) * (flee ? -1 : 1), (tx / dist) * (flee ? -1 : 1)) + (flee ? Math.sin(w.t * 2.5) * 0.35 : 0);
        const acc = 1 - Math.exp(-dt * 4.5);
        r.vx += (Math.cos(ang) * sp - r.vx) * acc; r.vy += (Math.sin(ang) * sp - r.vy) * acc;
        r.x += r.vx * dt; r.y += r.vy * dt; r.heading = Math.atan2(r.vy, r.vx);
        _wall(w, r);
        for (const p of P) {
            if (!w.rival || p.respawn > 0) continue;
            const d = Math.hypot(p.x - r.x, p.y - r.y);
            if (r.r > p.r * 1.03 && p.invuln <= 0 && d < r.r * 0.78) _swallowed(w, p, 'the Rival');
            else if (p.r > r.r * 1.08 && d < p.r * 0.84) {
                p.r = Math.min(w.maxR, p.r + clamp(r.r * 0.14, 3.5, 13)); p.pulse = 1.4; p.score += 10;
                p.best = Math.max(p.best, sizeOf(p));
                w.rivalsEaten += 1;
                w.popups.push({ x: r.x, y: r.y, vy: -44, life: 1.5, color: p.rim, text: `${p.name} ATE THE RIVAL! 🔥` });
                w.events.push({ type: 'rivalEaten', p: p.id, n: w.rivalsEaten });
                w.rival = null; w.rivalTimer = 6;
                P.forEach(q => { q.danger = 0; });
            }
        }
    }

    for (let i = w.popups.length - 1; i >= 0; i--) { const u = w.popups[i]; u.y += u.vy * dt; u.life -= dt * 1.7; if (u.life <= 0) w.popups.splice(i, 1); }
}

/**
 * A bot hole: run from anything that can eat it, chase a hole or the rival it
 * can eat, else head for the best bite nearby. `skill` 0..1 sharpens it.
 */
export function botInput(w, i, skill = 0.55) {
    const p = w.players[i];
    if (p.respawn > 0) return { dx: 0, dy: 0 };
    const threats = [...w.players.filter(q => q !== p && q.respawn <= 0 && q.r > p.r * 1.12), ...(w.rival && w.rival.r > p.r * 1.03 ? [w.rival] : [])];
    for (const t of threats) {
        const d = Math.hypot(t.x - p.x, t.y - p.y);
        if (d < t.r + 140 + 120 * skill) return { dx: (p.x - t.x) / d, dy: (p.y - t.y) / d };
    }
    // Holes are hunted only after the grace, and only when one is near: a bot that
    // chased a kid across the city from the start would be no fun.
    const prey = [...w.players.filter(q => q !== p && w.t > GRACE + 5 && q.respawn <= 0 && q.invuln <= 0 && p.r > q.r * 1.2), ...(w.rival && p.r > w.rival.r * 1.1 ? [w.rival] : [])];
    for (const q of prey) {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < 180 + 180 * skill || (w.pvp && w.arena && d < w.arena.cur * 1.2)) return { dx: (q.x - p.x) / d, dy: (q.y - p.y) / d };
    }
    if (!p.aim || p.aim.o.eaten || w.t > p.aim.until || !edible(p.aim.o, p.r)) {
        let best = null, bestV = -1;
        const b = _bounds(p.cam, 500, 500);
        for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) for (const o of _tile(w, x, y)) {
            if (o.eaten || !edible(o, p.r)) continue;
            if (w.arena && (Math.abs(o.x) > w.arena.cur || Math.abs(o.y) > w.arena.cur)) continue;   // behind the wall
            const d = Math.hypot(o.x - p.x, o.y - p.y);
            const v = (GROWTH[o.kind] || 0.2) / (60 + d) * (0.6 + 0.4 * w.rng());
            if (v > bestV) { bestV = v; best = o; }
        }
        p.aim = best ? { o: best, until: w.t + 2.5 } : null;
    }
    if (!p.aim) return { dx: Math.cos(w.t * 0.3 + i), dy: Math.sin(w.t * 0.3 + i) };
    const dx = p.aim.o.x - p.x, dy = p.aim.o.y - p.y, d = Math.hypot(dx, dy) || 1;
    const wob = (1 - skill) * 0.6 * Math.sin(w.t * 3 + i);
    return { dx: dx / d - wob * dy / d, dy: dy / d + wob * dx / d };
}

// ── Drawing ──────────────────────────────────────────────────────────────────
function _rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, rad);
    else { ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + h, rad); ctx.arcTo(x + w, y + h, x, y + h, rad); ctx.arcTo(x, y + h, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath(); }
}
function _box(ctx, x, y, w, h, r, fill) { ctx.fillStyle = fill; _rr(ctx, x, y, w, h, r); ctx.fill(); }
function _dot(ctx, x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function _ground(ctx, cam, vw, vh) {
    const b = _bounds(cam, vw, vh);
    for (let ty = b.y0; ty <= b.y1; ty++) for (let tx = b.x0; tx <= b.x1; tx++) {
        const x = tx * TILE, y = ty * TILE;
        ctx.fillStyle = _th.road;
        ctx.fillRect(x, y, TILE, 48); ctx.fillRect(x, y + TILE - 48, TILE, 48); ctx.fillRect(x, y, 48, TILE); ctx.fillRect(x + TILE - 48, y, 48, TILE);
        ctx.strokeStyle = _th.line; ctx.lineWidth = 2.5; ctx.setLineDash([14, 14]);
        ctx.beginPath(); ctx.moveTo(x + 48, y); ctx.lineTo(x + TILE - 48, y); ctx.moveTo(x, y + 48); ctx.lineTo(x, y + TILE - 48); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = _th.zebra;
        for (let s = 0; s < 4; s++) { ctx.fillRect(x + 56, y + 6 + s * 10, 14, 5); ctx.fillRect(x + 6 + s * 10, y + 56, 5, 14); }
        _box(ctx, x + 48, y + 48, TILE - 96, TILE - 96, 14, _th.block);
        _box(ctx, x + 58, y + 58, TILE - 116, TILE - 116, 10, _th.lawn);
        ctx.fillStyle = _th.path;
        ctx.fillRect(x + 58, y + TILE / 2 - 8, TILE - 116, 16); ctx.fillRect(x + TILE / 2 - 8, y + 58, 16, TILE - 116);
    }
}

function _shape(ctx, o, scale = 1, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    if (scale !== 1) ctx.scale(scale, scale);
    const k = o.kind;
    if (k === 'building') {
        const hw = o.w / 2, hh = o.h / 2;
        _box(ctx, -hw + 8, -hh + 10, o.w, o.h, 10, 'rgba(24,56,40,.16)');
        _box(ctx, -hw, -hh, o.w, o.h, 9, o.color);
        _box(ctx, -hw + 7, -hh + 7, o.w - 14, 7, 3, 'rgba(255,255,255,.32)');
        _box(ctx, -hw + o.w * 0.16, -hh + o.h * 0.2, o.w * 0.28, o.h * 0.2, 5, 'rgba(255,255,255,.45)');
        _box(ctx, -hw + o.w * 0.56, -hh + o.h * 0.54, o.w * 0.26, o.h * 0.22, 5, 'rgba(255,255,255,.28)');
        _box(ctx, -hw + o.w * 0.58, -hh + o.h * 0.18, o.w * 0.18, o.h * 0.16, 4, 'rgba(38,61,58,.25)');
        _box(ctx, -o.w * 0.09, hh - 10, o.w * 0.18, 10, 3, 'rgba(38,61,58,.38)');
    } else if (k === 'shop') {
        const hw = o.w / 2, hh = o.h / 2;
        _box(ctx, -hw + 5, -hh + 6, o.w, o.h, 8, 'rgba(24,56,40,.15)');
        _box(ctx, -hw, -hh, o.w, o.h, 7, o.color);
        _box(ctx, -hw + 6, hh - 11, o.w - 12, 9, 3, '#ffffff');
        ctx.fillStyle = 'rgba(220,82,74,.65)';
        for (let sx = -hw + 8; sx < hw - 12; sx += 12) ctx.fillRect(sx, hh - 11, 6, 9);
        _box(ctx, -hw + 8, -hh + 8, o.w - 16, o.h - 24, 5, 'rgba(255,255,255,.22)');
    } else if (k === 'kiosk') {
        const hw = o.w / 2, hh = o.h / 2;
        _box(ctx, -hw + 3, -hh + 4, o.w, o.h, 6, 'rgba(24,56,40,.14)');
        _box(ctx, -hw, -hh, o.w, o.h, 6, o.color);
        _box(ctx, -hw + 5, -hh + 5, o.w - 10, o.h - 10, 4, 'rgba(255,255,255,.35)');
    } else if (k === 'gazebo') {
        _dot(ctx, 4, 5, o.r, 'rgba(24,56,40,.14)');
        _dot(ctx, 0, 0, o.r, o.color);
        ctx.strokeStyle = '#ffffff88'; ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * o.r, Math.sin(a) * o.r); ctx.stroke(); }
        _dot(ctx, 0, 0, 5, '#c59d6d');
    } else if (k === 'car') {
        _box(ctx, -16, -9, 34, 20, 6, 'rgba(24,56,40,.16)');
        _box(ctx, -17, -9, 34, 18, 6, '#2d454c');
        _box(ctx, -15, -8, 30, 16, 5, o.color);
        _box(ctx, -6, -6, 13, 12, 3, '#cde8ea');
        ctx.fillStyle = '#fff5cc'; ctx.fillRect(12, -6, 3, 4); ctx.fillRect(12, 2, 3, 4);
    } else if (k === 'van') {
        _box(ctx, -21, -11, 44, 24, 6, 'rgba(24,56,40,.16)');
        _box(ctx, -22, -11, 44, 22, 6, o.color);
        _box(ctx, -17, -8, 22, 16, 3, 'rgba(255,255,255,.25)');
        _box(ctx, 8, -8, 9, 16, 3, '#cde8ea');
        ctx.fillStyle = '#fff5cc'; ctx.fillRect(19, -8, 3, 4); ctx.fillRect(19, 4, 3, 4);
    } else if (k === 'bus') {
        _box(ctx, -30, -13, 62, 28, 7, 'rgba(24,56,40,.18)');
        _box(ctx, -31, -13, 62, 26, 7, _th.bus[0]);
        _box(ctx, -26, -10, 44, 20, 4, _th.bus[1]);
        _box(ctx, 20, -10, 8, 20, 3, '#cde8ea');
        ctx.fillStyle = '#fff5cc'; ctx.fillRect(28, -9, 3, 5); ctx.fillRect(28, 4, 3, 5);
    } else if (k === 'tree') {
        _dot(ctx, 3, 4, 14, 'rgba(24,56,40,.15)'); _dot(ctx, 0, 0, 14, _th.tree[0]); _dot(ctx, -4, -4, 8, _th.tree[1]);
    } else if (k === 'bench') {
        _box(ctx, -11, -5, 22, 10, 3, '#ab784b'); ctx.fillStyle = '#735338'; ctx.fillRect(-10, -1, 20, 2);
    } else if (k === 'lamp') {
        _dot(ctx, 3, 3, 7, 'rgba(24,56,40,.16)'); _dot(ctx, 0, 0, 6.5, '#4c635b'); _dot(ctx, 0, 0, 4, '#fff0a6');
    } else if (k === 'planter') {
        _box(ctx, -9, -8, 18, 16, 4, '#be9872'); _dot(ctx, 0, 0, 6, '#4d9966');
    } else if (k === 'hydrant') {
        _box(ctx, -5, -6, 10, 12, 3, '#dc6357'); _box(ctx, -7, -2, 14, 4, 2, '#c54942');
    } else if (k === 'bin') {
        _box(ctx, -7, -8, 14, 16, 3, '#678c85'); ctx.fillStyle = '#416962'; ctx.fillRect(-8, -8, 16, 3.5);
    } else if (o.landmark) _landmark(ctx, o);
    ctx.restore();
}

// ── Landmarks (drawn centred, top-down, in the same flat style) ──
function _landmark(ctx, o) {
    const r = o.r, k = o.kind;
    if (k === 'bigtop') {   // a circus tent: red and white wedges, a pole and a flag
        _dot(ctx, 12, 16, r, 'rgba(24,56,40,.18)');
        _dot(ctx, 0, 0, r, '#b8322c');
        const n = 14;
        for (let i = 0; i < n; i++) {
            const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
            ctx.fillStyle = i % 2 ? '#fff4e6' : '#e4574f';
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 0.93, a0, a1); ctx.closePath(); ctx.fill();
        }
        for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; _dot(ctx, Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96, r * 0.07, i % 2 ? '#f2c14e' : '#fff4e6'); }
        ctx.strokeStyle = 'rgba(120,30,25,.35)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2); ctx.stroke();
        _dot(ctx, 0, 0, r * 0.12, '#f2c14e'); _dot(ctx, 0, 0, r * 0.06, '#8a5a1c');
        ctx.fillStyle = '#2f9bd6'; ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(r * 0.3, -r * 0.12); ctx.lineTo(2, -r * 0.2); ctx.closePath(); ctx.fill();
    } else if (k === 'tower') {   // a skyscraper: stepped setbacks, glass, a helipad on top
        const s = r * 0.9;
        _box(ctx, -s + 34, -s + 40, s * 2, s * 2, 14, 'rgba(24,56,40,.22)');
        _box(ctx, -s, -s, s * 2, s * 2, 12, '#55739b');
        _box(ctx, -s + 8, -s + 8, s * 2 - 16, s * 2 - 16, 10, '#6f8fb8');
        ctx.strokeStyle = 'rgba(205,232,250,.55)'; ctx.lineWidth = 2;
        for (let g = -s + 22; g < s - 14; g += 22) { ctx.beginPath(); ctx.moveTo(g, -s + 10); ctx.lineTo(g, s - 10); ctx.stroke(); }
        const m = s * 0.66;
        _box(ctx, -m + 10, -m + 12, m * 2, m * 2, 10, 'rgba(24,40,60,.25)');
        _box(ctx, -m, -m, m * 2, m * 2, 10, '#8fb0d6');
        ctx.strokeStyle = 'rgba(255,255,255,.5)';
        for (let g = -m + 18; g < m - 10; g += 18) { ctx.beginPath(); ctx.moveTo(-m + 8, g); ctx.lineTo(m - 8, g); ctx.stroke(); }
        const t = s * 0.36;
        _box(ctx, -t + 6, -t + 8, t * 2, t * 2, 8, 'rgba(24,40,60,.25)');
        _box(ctx, -t, -t, t * 2, t * 2, 8, '#c9dbef');
        _dot(ctx, 0, 0, t * 0.78, '#3f4d5c');
        ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, t * 0.62, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.round(t * 0.8)}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('H', 0, 2); ctx.textBaseline = 'alphabetic';
        [[-s + 14, -s + 14], [s - 14, -s + 14], [-s + 14, s - 14], [s - 14, s - 14]].forEach(([x, y]) => _dot(ctx, x, y, 5, '#ff5964'));
    } else if (k === 'hall') {   // city hall: steps, a ring of columns, a ribbed dome with a gold top
        const s = r * 0.92;
        _box(ctx, -s + 14, -s + 18, s * 2, s * 2, 16, 'rgba(24,56,40,.18)');
        _box(ctx, -s, -s, s * 2, s * 2, 16, '#d8cba9');
        _box(ctx, -s + 12, -s + 12, s * 2 - 24, s * 2 - 24, 12, '#eee3c8');
        ctx.fillStyle = 'rgba(150,130,95,.35)';
        for (let i = 0; i < 4; i++) ctx.fillRect(-s * 0.4, s - 12 - i * 9, s * 0.8, 4);
        const cr = s * 0.72;
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; _dot(ctx, Math.cos(a) * cr, Math.sin(a) * cr, s * 0.055, '#fffaf0'); }
        _dot(ctx, 6, 8, s * 0.6, 'rgba(60,50,30,.18)');
        _dot(ctx, 0, 0, s * 0.6, '#6fa89a');
        ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 3;
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.12, Math.sin(a) * s * 0.12); ctx.lineTo(Math.cos(a) * s * 0.58, Math.sin(a) * s * 0.58); ctx.stroke(); }
        _dot(ctx, -s * 0.16, -s * 0.18, s * 0.22, 'rgba(255,255,255,.18)');
        _dot(ctx, 0, 0, s * 0.12, '#f2c14e'); _dot(ctx, 0, 0, s * 0.05, '#fff3c4');
    } else if (k === 'stadium') {   // a stadium: stands, a running track, a striped pitch
        const rx = r, ry = r * 0.84;
        const oval = (a, b, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(0, 0, a, b, 0, 0, Math.PI * 2); ctx.fill(); };
        ctx.fillStyle = 'rgba(24,56,40,.2)'; ctx.beginPath(); ctx.ellipse(14, 18, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        oval(rx, ry, '#7d8f9c');
        const seats = ['#e4574f', '#f2c14e', '#2f9bd6', '#e4574f', '#f2c14e', '#2f9bd6'];
        for (let i = 0; i < 24; i++) {
            const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2 - 0.02;
            ctx.fillStyle = seats[i % seats.length];
            ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.94, ry * 0.94, 0, a0, a1); ctx.ellipse(0, 0, rx * 0.74, ry * 0.74, 0, a1, a0, true); ctx.closePath(); ctx.fill();
        }
        oval(rx * 0.72, ry * 0.72, '#c9714f');
        oval(rx * 0.6, ry * 0.6, '#4fa463');
        ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.6, ry * 0.6, 0, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = '#5cb572';
        for (let x = -rx; x < rx; x += 28) ctx.fillRect(x, -ry, 14, ry * 2);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3;
        ctx.strokeRect(-rx * 0.42, -ry * 0.36, rx * 0.84, ry * 0.72);
        ctx.beginPath(); ctx.moveTo(0, -ry * 0.36); ctx.lineTo(0, ry * 0.36); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, ry * 0.13, 0, Math.PI * 2); ctx.stroke();
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => _dot(ctx, sx * rx * 0.78, sy * ry * 0.78, 7, '#fff0a6'));
    } else if (k === 'mall') {   // a mega mall: a long roof with skylights, rooftop units, a car park on two sides
        const s = r * 0.92;
        _box(ctx, -s + 18, -s + 22, s * 2, s * 2, 18, 'rgba(24,56,40,.2)');
        _box(ctx, -s, -s, s * 2, s * 2, 18, '#7d858c');
        ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3;
        for (let x = -s + 22; x < s - 10; x += 26) { ctx.beginPath(); ctx.moveTo(x, s - 70); ctx.lineTo(x, s - 14); ctx.stroke(); }
        for (let y = -s + 22; y < s - 80; y += 26) { ctx.beginPath(); ctx.moveTo(s - 70, y); ctx.lineTo(s - 14, y); ctx.stroke(); }
        _box(ctx, -s + 12, -s + 12, s * 2 - 96, s * 2 - 96, 14, '#d9dde3');
        const iw = s * 2 - 96;
        _box(ctx, -s + 12 + iw * 0.1, -s + 12 + iw * 0.45, iw * 0.8, iw * 0.1, 6, '#9fd3e6');
        _box(ctx, -s + 12 + iw * 0.45, -s + 12 + iw * 0.1, iw * 0.1, iw * 0.8, 6, '#9fd3e6');
        _dot(ctx, -s + 12 + iw * 0.5, -s + 12 + iw * 0.5, iw * 0.1, '#c9ecf5');
        [[0.2, 0.2], [0.75, 0.2], [0.2, 0.75], [0.75, 0.75]].forEach(([u, v]) => _box(ctx, -s + 12 + iw * u - 12, -s + 12 + iw * v - 9, 24, 18, 4, '#b5bcc4'));
        _box(ctx, -s + 12 + iw * 0.3, -s + 4, iw * 0.4, 16, 6, '#e4574f');
        ctx.fillStyle = '#ffffff'; ctx.font = '900 12px Nunito, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('MALL', -s + 12 + iw * 0.5, -s + 16);
        ['#e07867', '#67a9c2', '#e8be56', '#9b8cc4'].forEach((c, i) => { _box(ctx, -s + 30 + i * 52, s - 52, 14, 24, 4, c); _box(ctx, s - 52, -s + 34 + i * 52, 24, 14, 4, c); });
    } else if (k === 'castle') {   // a castle: a moat, curtain walls, round towers, a courtyard and a keep with a flag
        const s = r * 0.8;
        _dot(ctx, 14, 18, r, 'rgba(24,56,40,.2)');
        _dot(ctx, 0, 0, r, '#4f9cc9');
        _dot(ctx, 0, 0, r * 0.93, '#7fbf7a');
        _box(ctx, -s, -s, s * 2, s * 2, 8, '#8d877e');
        _box(ctx, -s + 16, -s + 16, s * 2 - 32, s * 2 - 32, 6, '#b9d98f');
        ctx.fillStyle = '#a9a39a';
        for (let i = -s; i < s; i += 20) { ctx.fillRect(i, -s - 6, 10, 8); ctx.fillRect(i, s - 2, 10, 8); ctx.fillRect(-s - 6, i, 8, 10); ctx.fillRect(s - 2, i, 8, 10); }
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => { _dot(ctx, sx * s, sy * s, s * 0.22, '#7a746b'); _dot(ctx, sx * s, sy * s, s * 0.15, '#a9a39a'); _dot(ctx, sx * s, sy * s, s * 0.06, '#c0392b'); });
        _box(ctx, -s * 0.16, s - 14, s * 0.32, 28, 4, '#6b4a2f');
        const kk = s * 0.42;
        _box(ctx, -kk + 8, -kk + 10, kk * 2, kk * 2, 6, 'rgba(40,40,30,.25)');
        _box(ctx, -kk, -kk, kk * 2, kk * 2, 6, '#a9a39a');
        _box(ctx, -kk + 10, -kk + 10, kk * 2 - 20, kk * 2 - 20, 4, '#c8c2b8');
        _dot(ctx, 0, 0, kk * 0.3, '#8d877e');
        ctx.fillStyle = '#e4574f'; ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(kk * 0.55, -kk * 0.18); ctx.lineTo(0, -kk * 0.34); ctx.closePath(); ctx.fill();
    } else if (k === 'airport') {   // an airport: two runways, a terminal with gates, planes parked
        const s = r * 0.9;
        _box(ctx, -s + 18, -s + 22, s * 2, s * 2, 22, 'rgba(24,56,40,.2)');
        _box(ctx, -s, -s, s * 2, s * 2, 22, '#a9c79a');
        _box(ctx, -s + 10, -s * 0.62, s * 2 - 20, 46, 6, '#5d656b');
        ctx.save(); ctx.rotate(Math.PI / 2.6); _box(ctx, -s * 0.78, -s * 0.05 - 23, s * 1.56, 46, 6, '#5d656b');
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([18, 16]);
        ctx.beginPath(); ctx.moveTo(-s * 0.72, -s * 0.05); ctx.lineTo(s * 0.72, -s * 0.05); ctx.stroke(); ctx.restore();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([18, 16]);
        ctx.beginPath(); ctx.moveTo(-s + 20, -s * 0.62 + 23); ctx.lineTo(s - 20, -s * 0.62 + 23); ctx.stroke(); ctx.setLineDash([]);
        _box(ctx, -s * 0.7, s * 0.28, s * 1.4, s * 0.5, 10, '#8f979c');
        _box(ctx, -s * 0.66, s * 0.32, s * 1.32, s * 0.2, 8, '#e9edf0');
        ctx.fillStyle = '#9fd3e6'; for (let x = -s * 0.6; x < s * 0.6; x += 24) ctx.fillRect(x, s * 0.37, 14, 8);
        const plane = (x, y, a, c) => {
            ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = c;
            _box(ctx, -26, -5, 52, 10, 5, c);
            ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-12, -30); ctx.lineTo(4, -30); ctx.lineTo(10, 0); ctx.lineTo(4, 30); ctx.lineTo(-12, 30); ctx.closePath(); ctx.fill();
            ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-28, -12); ctx.lineTo(-20, -12); ctx.lineTo(-16, 0); ctx.lineTo(-20, 12); ctx.lineTo(-28, 12); ctx.closePath(); ctx.fill();
            _dot(ctx, 22, 0, 3, '#2f3a40'); ctx.restore();
        };
        plane(-s * 0.4, s * 0.12, -Math.PI / 2, '#ffffff'); plane(s * 0.05, s * 0.12, -Math.PI / 2, '#f2c14e'); plane(s * 0.5, s * 0.12, -Math.PI / 2, '#ffffff');
        plane(-s * 0.3, -s * 0.62 + 23, 0, '#e4574f');
    }
}

/** The arena's walls: everything outside is dimmed, and the edge is a striped barrier (red while it closes in). */
function _walls(ctx, w, cam, vw, vh) {
    const c = w.arena.cur, hw = vw / 2 / cam.zoom + 60, hh = vh / 2 / cam.zoom + 60;
    const L = cam.x - hw, R = cam.x + hw, T = cam.y - hh, B = cam.y + hh;
    ctx.fillStyle = 'rgba(16,30,28,.55)';
    if (T < -c) ctx.fillRect(L, T, R - L, -c - T);
    if (B > c) ctx.fillRect(L, c, R - L, B - c);
    const y0 = Math.max(T, -c), y1 = Math.min(B, c);
    if (y1 > y0) { if (L < -c) ctx.fillRect(L, y0, -c - L, y1 - y0); if (R > c) ctx.fillRect(c, y0, R - c, y1 - y0); }
    const closing = w.t >= w.arena.shrinkAt && c > w.arena.half * w.arena.shrinkTo + 0.5;
    ctx.lineWidth = 14; ctx.strokeStyle = '#ffffff'; ctx.strokeRect(-c, -c, c * 2, c * 2);
    ctx.setLineDash([36, 36]); ctx.strokeStyle = closing ? '#d62839' : '#f0a500'; ctx.strokeRect(-c, -c, c * 2, c * 2); ctx.setLineDash([]);
}

/** A gold halo under a golden thing, and sparkles that turn over it. */
function _goldUnder(ctx, o) { _dot(ctx, 0, 0, o.r + 7, 'rgba(255,205,60,.45)'); _dot(ctx, 0, 0, o.r + 2, '#f5c242'); }
function _sparkle(ctx, x, y, s, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = '#fffbe6';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? s * 0.3 : s, aa = (i / 8) * Math.PI * 2; ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
}

function _hole(ctx, w, p, zoom) {
    if (p.respawn > 0) return;
    const r = p.r * (1 + p.pulse * 0.08);
    ctx.save();
    if (p.invuln > 0 && Math.floor(w.t * 5) % 2 === 0) ctx.globalAlpha = 0.55;   // 2.5 blinks/s (baseline: ≤3 flashes/s)
    const sk = p.skin, core = sk ? sk.core : ['#081014', '#132229', '#213842'];
    if (sk && sk.glow) _dot(ctx, p.x, p.y, r * 1.28 + 6, sk.glow);
    _dot(ctx, p.x, p.y, r + Math.max(3, r * 0.11), p.rim);
    if (sk && sk.stripes) {   // candy: a dashed white rim
        ctx.strokeStyle = sk.stripes; ctx.lineWidth = Math.max(2, r * 0.07); ctx.setLineDash([r * 0.22, r * 0.22]);
        ctx.beginPath(); ctx.arc(p.x, p.y, r + Math.max(1.5, r * 0.055), w.t * 0.6, w.t * 0.6 + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    const g = ctx.createRadialGradient(p.x - r * 0.12, p.y - r * 0.12, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, core[0]); g.addColorStop(0.75, core[1]); g.addColorStop(1, core[2]);
    _dot(ctx, p.x, p.y, r, g);
    if (sk && sk.stars) for (let i = 0; i < 9; i++) {   // galaxy: stars that twinkle inside
        const a = i * 2.39996 + w.t * 0.25, d = r * (0.2 + 0.68 * ((i * 0.618) % 1));
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(w.t * 3 + i);
        _dot(ctx, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, Math.max(1, r * (i % 3 ? 0.025 : 0.045)), '#ffffff');
        ctx.globalAlpha = p.invuln > 0 && Math.floor(w.t * 5) % 2 === 0 ? 0.55 : 1;
    }
    if (sk && sk.swirl) {   // black hole: a gold swirl turning round
        ctx.lineWidth = Math.max(1.5, r * 0.05); ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
            const a = w.t * 1.6 + (i / 3) * Math.PI * 2;
            ctx.strokeStyle = `rgba(245,194,66,${0.55 - i * 0.1})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, r * (0.42 + i * 0.16), a, a + 1.6); ctx.stroke();
        }
        ctx.lineCap = 'butt';
    }
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = Math.max(1.5, r * 0.06);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.88, Math.PI * 1.1, Math.PI * 1.65); ctx.stroke();
    _dot(ctx, p.x + Math.cos(p.heading) * r * 0.65, p.y + Math.sin(p.heading) * r * 0.65, Math.max(2.2, r * 0.09), p.glint);
    const fs = Math.max(11, Math.round(12 / Math.sqrt(zoom)));
    ctx.font = `900 ${fs}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center';
    const ly = p.y - r - Math.max(10, 10 / zoom);
    ctx.lineWidth = 3.5 / zoom; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(p.name, p.x, ly);
    ctx.fillStyle = p.rim; ctx.fillText(p.name, p.x, ly);
    ctx.restore();
}

const _rivalLook = (w, viewer) => {
    const r = w.rival;
    return r.r > viewer.r * 1.03 ? 'threat' : viewer.r > r.r * 1.08 ? 'prey' : 'even';
};
const RIVAL_COL = { threat: '#c92a3b', prey: '#1f9b72', even: '#d6972b' };

function _rival(ctx, w, viewer, zoom) {
    const rv = w.rival;
    if (!rv) return;
    const look = _rivalLook(w, viewer), r = rv.r * (1 + rv.pulse * 0.07);
    ctx.save();
    _dot(ctx, rv.x, rv.y, (r + 10) * (1 + Math.sin(w.t * (look === 'threat' ? 7 : 4)) * 0.08), look === 'threat' ? 'rgba(220,38,56,.22)' : look === 'prey' ? 'rgba(31,175,118,.24)' : 'rgba(235,168,42,.22)');
    _dot(ctx, rv.x, rv.y, r + Math.max(3, r * 0.1), RIVAL_COL[look]);
    const g = ctx.createRadialGradient(rv.x, rv.y, r * 0.1, rv.x, rv.y, r);
    g.addColorStop(0, '#14060a'); g.addColorStop(0.75, '#2b0d14'); g.addColorStop(1, look === 'threat' ? '#591622' : '#1b3a34');
    _dot(ctx, rv.x, rv.y, r, g);
    const c = Math.cos(rv.heading), s = Math.sin(rv.heading), ex = rv.x + c * r * 0.36, ey = rv.y + s * r * 0.36, es = Math.max(3, r * 0.11), sp = r * 0.26;
    const eye = look === 'threat' ? '#ff5964' : look === 'prey' ? '#aef5d2' : '#ffd166';
    _dot(ctx, ex - s * sp, ey + c * sp, es, eye); _dot(ctx, ex + s * sp, ey - c * sp, es, eye);
    ctx.font = `900 ${Math.max(12, Math.round(13 / Math.sqrt(zoom)))}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center';
    const label = `${(rv.r / BASE_R).toFixed(1)}×` + (look === 'prey' ? ' EAT!' : ''), ly = rv.y - r - Math.max(12, 12 / zoom);
    ctx.lineWidth = 4 / zoom; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(label, rv.x, ly);
    ctx.fillStyle = look === 'threat' ? '#b81d2c' : look === 'prey' ? '#157a57' : '#9c6811'; ctx.fillText(label, rv.x, ly);
    ctx.restore();
}

function _pointer(ctx, cam, tx, ty, rect, color, text) {
    const cx = rect.w / 2, cy = rect.h / 2;
    const sx = (tx - cam.x) * cam.zoom + cx, sy = (ty - cam.y) * cam.zoom + cy, pad = 28;
    if (sx > pad && sx < rect.w - pad && sy > pad && sy < rect.h - pad) return;
    const a = Math.atan2(sy - cy, sx - cx);
    const ix = clamp(cx + Math.cos(a) * (rect.w / 2 - pad), pad, rect.w - pad), iy = clamp(cy + Math.sin(a) * (rect.h / 2 - pad), pad, rect.h - pad);
    ctx.save(); ctx.translate(ix, iy);
    ctx.save(); ctx.rotate(a); ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -8); ctx.lineTo(-4, 0); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.font = '900 10px Nunito, system-ui, sans-serif'; ctx.textAlign = 'center';
    _box(ctx, -22, 11, 44, 16, 8, color); ctx.fillStyle = '#fff'; ctx.fillText(text, 0, 22.5);
    ctx.restore();
}

/**
 * One player's camera into `rect` ({ x, y, w, h, flip }): the city, every hole,
 * the rival, what's falling, popups, then the danger glow and arrows to the
 * rival and the other holes when they're off screen. `flip` turns the view
 * round for a player at the far end of a phone lying flat.
 */
export function drawView(ctx, w, i, rect) {
    const viewer = w.players[i], cam = viewer.cam;
    w.views[i] = { w: rect.w, h: rect.h };
    ctx.save();
    ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
    ctx.translate(rect.x, rect.y);
    if (rect.flip) { ctx.translate(rect.w, rect.h); ctx.rotate(Math.PI); }
    _th = w.theme || CITIES[0];
    ctx.fillStyle = _th.bg; ctx.fillRect(0, 0, rect.w, rect.h);

    ctx.save();
    ctx.translate(rect.w / 2, rect.h / 2); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -cam.y);
    _ground(ctx, cam, rect.w, rect.h);
    w.players.forEach(p => _hole(ctx, w, p, cam.zoom));
    _rival(ctx, w, viewer, cam.zoom);
    for (const p of w.players) {
        if (!p.falling.length || p.respawn > 0) continue;
        ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.04, 0, Math.PI * 2); ctx.clip();
        for (const f of p.falling) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); _shape(ctx, f.obj, Math.max(0.05, 1 - f.t), Math.max(0, 1 - f.t * 0.85)); ctx.restore(); }
        ctx.restore();
    }
    const hw = rect.w / 2 / cam.zoom + 220, hh = rect.h / 2 / cam.zoom + 220;
    const b = _bounds(cam, rect.w, rect.h), objs = [];
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) objs.push(..._tile(w, x, y));
    for (const pass of [0, 1]) for (const o of objs) {   // props and traffic, then the buildings over them
        if (o.eaten || (o.kind === 'building' || !!o.landmark) !== (pass === 1)) continue;
        if (Math.abs(o.x - cam.x) > hw || Math.abs(o.y - cam.y) > hh) continue;
        if (w.mega && o.tier <= 1 && !o.gold && o.r * cam.zoom < 3) { _dot(ctx, o.x, o.y, o.r * 0.9, o.kind === 'tree' ? _th.tree[0] : '#6f7f78'); continue; }   // a speck when zoomed far out
        ctx.save(); ctx.translate(o.x, o.y);
        if (o.gold) _goldUnder(ctx, o);
        if (pass === 0) ctx.rotate(o.rot || 0);
        _shape(ctx, o);
        if (o.gold) { ctx.rotate(-(o.rot || 0)); const tw = w.t * 2 + o.x * 0.01; _sparkle(ctx, o.r * 0.7, -o.r * 0.7, 5 + 2 * Math.sin(tw * 2), tw); _sparkle(ctx, -o.r * 0.6, o.r * 0.5, 3.5, -tw); }
        ctx.restore();
    }
    if (w.arena) _walls(ctx, w, cam, rect.w, rect.h);
    ctx.textAlign = 'center';
    ctx.font = `900 ${Math.round(14 / Math.sqrt(cam.zoom))}px Nunito, system-ui, sans-serif`;
    for (const u of w.popups) { ctx.save(); ctx.globalAlpha = clamp(u.life, 0, 1); ctx.fillStyle = u.color; ctx.fillText(u.text, u.x, u.y); ctx.restore(); }
    ctx.restore();

    if (viewer.danger > 0.02) {
        const g = ctx.createRadialGradient(rect.w / 2, rect.h / 2, Math.min(rect.w, rect.h) * 0.25, rect.w / 2, rect.h / 2, Math.max(rect.w, rect.h) * 0.65);
        g.addColorStop(0, 'rgba(214,40,57,0)'); g.addColorStop(1, `rgba(214,40,57,${(viewer.danger * 0.55).toFixed(2)})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, rect.w, rect.h);
    }
    if (w.rival) _pointer(ctx, cam, w.rival.x, w.rival.y, rect, RIVAL_COL[_rivalLook(w, viewer)], `${(w.rival.r / BASE_R).toFixed(1)}×`);
    const lm = viewer.respawn > 0 ? null : nearestLandmark(w, viewer);
    if (lm) { const need = lm.r * 1.06 / BASE_R; _pointer(ctx, cam, lm.x, lm.y, rect, edible(lm, viewer.r) ? '#1f9b72' : '#5e776f', `${landmarkInfo(lm.kind).icon}${need.toFixed(1)}×`); }
    w.players.forEach(p => { if (p !== viewer && p.respawn <= 0) _pointer(ctx, cam, p.x, p.y, rect, p.rim, p.name.slice(0, 6)); });
    if (viewer.respawn > 0) {
        ctx.fillStyle = 'rgba(20,35,32,.45)'; ctx.fillRect(0, 0, rect.w, rect.h);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 22px Nunito, system-ui, sans-serif';
        ctx.fillText(`Swallowed! Back in ${Math.ceil(viewer.respawn)}…`, rect.w / 2, rect.h / 2 + 6);
    }
    ctx.restore();
}

/** The closest landmark left standing within two blocks of a hole of 3× or more (for its arrow). */
export function nearestLandmark(w, p) {
    if (sizeOf(p) < 3) return null;
    const cx = Math.floor(p.x / TILE), cy = Math.floor(p.y / TILE);
    let best = null, bd = Infinity;
    for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) {
        const o = _tile(w, x, y)[0];
        if (!o || !o.landmark || o.eaten) continue;
        const d = Math.hypot(o.x - p.x, o.y - p.y);
        if (d < bd) { bd = d; best = o; }
    }
    return best;
}

/** Probes: where everyone is and how big. */
export function debugState(w) {
    return { t: +w.t.toFixed(2), tiles: w.tiles.size, rival: w.rival ? +(w.rival.r / BASE_R).toFixed(2) : 0,
             players: w.players.map(p => ({ size: +sizeOf(p).toFixed(2), score: p.score, x: Math.round(p.x), y: Math.round(p.y), respawn: p.respawn })) };
}
