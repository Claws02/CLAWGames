// ============================================================
// LINT — the checker every course passes before anyone plays it.
//
//   1 data     tiles, one start, a goal, devices with the fields they need,
//              3 coins, a par time, everything inside the map
//   2 reach    the solver runs from the start to the goal
//   3 coins    …and through all 3 coins to the goal (the ★★★ route)
//   4 flags    from every checkpoint, the goal is still reachable
//   5 ghost    both routes replay to the same frame twice; the goal route
//              and the ★★★ route both beat par (so ★★★ is always possible)
//   6 needs    take away each part the course lists in `needs` (a device id,
//              a device type, or a tile like 'T'): the goal must go out of reach,
//              so every mechanic actually matters
//   7 traps    no pit you can't get out of: from every floor (a run of tiles you
//              can stand on) you can get to the goal, back onto a floor the routes
//              use, or into something that sends you back to the flag
//   Big courses can list `route`: their flag and coin ids in the order a run
//   meets them. The searches then go waypoint to waypoint (reach: the flags;
//   coins: everything), which keeps each search small.
//
//   hub        every door reachable from the start, and the start from every door
//              (so every door from every other door);
//              every course has a door
//
//   lintCourse(level) → { errors[], warnings[], tapes: { goal, all }, info }
//   lintTraps(level, tapes) → { errors[], warnings[], floors }   (layer 7 on its own)
//   lintHub(hub, courses) → { errors[], warnings[] }
// ============================================================
import { compile, step, snapshot } from './World.js';
import { TILE_CHARS, TILE, DEVICES, DT, SOLID_TILES, P, COLORS } from './Rules.js';
import { route, replay, search, navField, goalTarget, coinTarget, flagTarget, portalTarget, puzzleTarget, toInput } from './Solver.js';

const fmt = b => (b ? `(${b.at.x.toFixed(1)}, ${b.at.y.toFixed(1)}), ${b.d.toFixed(1)} tiles away` : '?');

const PUZZLE = new Set(['lever', 'plate', 'door', 'key', 'lock', 'crate']);
/** Puzzle pieces you use (not the doors and locks they open): each must be in `needs`, or marked `extra: true`. */
const TOOLS = new Set(['lever', 'plate', 'key', 'crate']);

function dataLayer(level, errors, warnings, { hub = false } = {}) {
    const map = level.map;
    if (!Array.isArray(map) || !map.length) { errors.push('map: missing'); return false; }
    const W = map[0].length;
    map.forEach((row, y) => {
        if (row.length !== W) errors.push(`map row ${y}: ${row.length} wide, expected ${W}`);
        [...row].forEach((c, x) => { if (!TILE_CHARS.has(c)) errors.push(`map (${x},${y}): unknown tile '${c}'`); });
    });
    const count = c => map.join('').split(c).length - 1;
    if (count(TILE.START) !== 1) errors.push(`map: needs exactly one start 'S' (has ${count(TILE.START)})`);
    if (!hub && count(TILE.GOAL) < 1) errors.push("map: needs a goal 'G'");
    if (hub && count(TILE.GOAL)) errors.push("hub: no goal 'G' (doors only)");
    const ids = new Set();
    for (const d of level.devices || []) {
        const need = DEVICES[d.type];
        if (!need) { errors.push(`device ${d.id || d.type}: unknown type '${d.type}'`); continue; }
        for (const f of need) if (d[f] === undefined) errors.push(`device ${d.id || d.type}: missing '${f}'`);
        if (d.id) { if (ids.has(d.id)) errors.push(`device id '${d.id}' used twice`); ids.add(d.id); }
        const inside = (x, y) => x >= 0 && y >= 0 && x <= W && y <= map.length;
        if (d.type === 'tube') {
            if (!Array.isArray(d.path) || d.path.length < 2) errors.push(`device ${d.id || 'tube'}: path needs at least 2 points`);
            else for (const q of d.path) if (!inside(q[0], q[1])) errors.push(`device ${d.id || 'tube'}: path point (${q}) is outside the map`);
            continue;
        }
        if (d.type === 'slide' && (!Array.isArray(d.to) || !(d.to[1] > d.y) || d.to[0] === d.x)) errors.push(`device ${d.id || 'slide'}: 'to' must be the lower end, off to one side`);
        if (d.type === 'wheel' && (!(d.r > 0) || !(d.seats >= 1) || !(d.period > 0) || !inside(d.x - d.r - d.w, d.y - d.r - 1) || !inside(d.x + d.r + d.w, d.y + d.r))) errors.push(`device ${d.id || 'wheel'}: needs r > 0, seats ≥ 1, a period, and its whole circle inside the map`);
        if (d.type === 'hammer' && (!(d.len > 0) || !(d.amp > 0 && d.amp <= 1.5) || !(d.period > 0))) errors.push(`device ${d.id || 'hammer'}: needs len > 0, 0 < amp ≤ 1.5 (radians), a period`);
        if (d.type === 'train') {
            if (!Array.isArray(d.path) || d.path.length < 2) errors.push(`device ${d.id || 'train'}: path needs at least 2 points`);
            else for (const q of d.path) if (!inside(q[0], q[1])) errors.push(`device ${d.id || 'train'}: path point (${q}) is outside the map`);
            if (!(d.speed > 0)) errors.push(`device ${d.id || 'train'}: speed must be > 0`);
            continue;
        }
        if (!inside(d.x, d.y)) errors.push(`device ${d.id || d.type}: (${d.x},${d.y}) is outside the map`);
        if (d.type === 'mover' && !inside(d.to[0], d.to[1])) errors.push(`device ${d.id}: 'to' is outside the map`);
        if (d.type === 'cannon' && (!Array.isArray(d.aim) || !d.aim.length || d.aim.length > 2)) errors.push(`device ${d.id}: aim must be one or two [vx, vy]`);
        if (d.type === 'cannon' && d.aim.length > 1 && !d.period) errors.push(`device ${d.id}: a sweeping cannon needs a period`);
        if (d.type === 'flip' && d.dir !== 'up' && d.dir !== 'down') errors.push(`device ${d.id || 'flip'}: dir must be 'up' or 'down'`);
        if (d.type === 'portal' && !hub) errors.push(`device ${d.id}: doors belong in the hub`);
        if (d.type === 'plane' && d.dir !== 1 && d.dir !== -1) errors.push(`device ${d.id || 'plane'}: dir must be 1 or -1`);
        if (d.type === 'button' && !(level.devices || []).some(g => g.type === 'gate' && g.id === d.gate)) errors.push(`device ${d.id || 'button'}: no gate with id '${d.gate}'`);
        if (d.type === 'gate' && !d.id) errors.push('device gate: needs an id (its button names it)');
        if (d.type === 'gate' && d.period && !(d.open > 0 && d.open < d.period)) errors.push(`device ${d.id}: a timed shutter needs 0 < open < period`);
        if (d.type === 'crusher' && (!Array.isArray(d.to) || !inside(d.to[0], d.to[1]) || (d.slam || 10) + (d.hold || 30) + (d.rise || 60) > d.period)) errors.push(`device ${d.id || 'crusher'}: needs 'to' inside the map and slam + hold + rise ≤ period`);
        if (d.type === 'boost' && d.dir !== 1 && d.dir !== -1) errors.push(`device ${d.id || 'boost'}: dir must be 1 or -1`);
        if (d.type === 'shooter' && !['l', 'r', 'u', 'd'].includes(d.dir)) errors.push(`device ${d.id || 'shooter'}: dir must be 'l', 'r', 'u' or 'd'`);
        if (d.type === 'saw' && d.to && (!Array.isArray(d.to) || !inside(d.to[0], d.to[1]) || !(d.period > 0))) errors.push(`device ${d.id || 'saw'}: a saw on a rail needs 'to' inside the map and a period`);
        if (d.type === 'ball' && (!(d.len > 0) || !(d.amp > 0 && d.amp <= 1.5) || !(d.period > 0))) errors.push(`device ${d.id || 'ball'}: needs len > 0, 0 < amp ≤ 1.5 (radians), a period`);
        if (d.type === 'chase' && (!['r', 'l', 'u', 'd'].includes(d.dir) || !(d.w > 0 && d.h > 0) || !inside(d.x + d.w, d.y + d.h))) errors.push(`device ${d.id || 'chase'}: dir must be 'r', 'l', 'u' or 'd', and its zone inside the map`);
        if (d.type === 'chase' && !d.id) errors.push('device chase: needs an id');
        if ((d.type === 'glass' || d.type === 'barrel') && !d.id) errors.push(`device ${d.type}: needs an id`);
        if (d.type === 'glass' && (!(d.w >= 1 && d.h >= 1) || !inside(d.x + d.w, d.y + d.h) || [...Array(d.h)].some((_, j) => [...map[d.y + j] || ''].slice(d.x, d.x + d.w).some(c => c !== '.')))) errors.push(`device ${d.id}: a glass pane needs w, h ≥ 1 over empty '.' tiles inside the map`);
        if (PUZZLE.has(d.type)) {
            const name = `device ${d.id || d.type}`;
            if (!d.id) errors.push(`device ${d.type}: needs an id`);
            if (d.color !== undefined && !COLORS.includes(d.color)) errors.push(`${name}: color must be one of ${COLORS.join(', ')}`);
            const over = (x, y, ww, hh, ok) => inside(x + ww, y + hh) && [...Array(hh)].every((_, j) => [...map[y + j] || ''].slice(x, x + ww).every(c => ok.includes(c)));
            if ((d.type === 'door' || d.type === 'lock') && (!(d.w >= 1 && d.h >= 1) || !over(d.x, d.y, d.w, d.h, '.'))) errors.push(`${name}: needs w, h ≥ 1 over empty '.' tiles inside the map`);
            if ((d.type === 'lever' || d.type === 'plate' || d.type === 'key' || d.type === 'crate') && map[d.y]?.[d.x] !== '.') errors.push(`${name}: (${d.x},${d.y}) must be an empty '.' tile`);
            if (d.type === 'plate' && !'#WI<>=TC'.includes(map[d.y + 1]?.[d.x] ?? '.')) errors.push(`${name}: a plate sits on floor (the tile under it must be solid)`);
            const all = level.devices || [];
            if (d.type === 'door' && !all.some(o => (o.type === 'lever' || o.type === 'plate') && (o.color || 'yellow') === (d.color || 'yellow'))) errors.push(`${name}: no lever or plate is ${d.color || 'yellow'}, so nothing opens it`);
            if (d.type === 'lock' && !d.step) {
                const c = d.color || 'yellow', keys = all.filter(o => o.type === 'key' && (o.color || 'yellow') === c).length, locks = all.filter(o => o.type === 'lock' && !o.step && (o.color || 'yellow') === c).length;   // (step: a box you climb, never meant to open)
                if (keys < locks) errors.push(`${name}: ${locks} ${c} lock(s) but only ${keys} ${c} key(s)`);
            }
        }
        if (d.type === 'warp' && !(level.devices || []).some(o => o.type === 'warp' && o.id === d.to)) errors.push(`device ${d.id || 'warp'}: no warp box with id '${d.to}' to come out of`);
    }
    if (!hub) {
        const coins = (level.devices || []).filter(d => d.type === 'coin').length;
        if (coins !== 3) errors.push(`course: needs exactly 3 coins (has ${coins})`);
        if (!level.par?.seconds) errors.push('course: needs a par time (par: { seconds })');
        if (!level.name || !level.id) errors.push('course: needs an id and a name');
    }
    return errors.length === 0;
}

export function lintCourse(level, opts = {}) {
    const errors = [], warnings = [], info = {};
    if (!dataLayer(level, errors, warnings)) return { errors, warnings, tapes: null, info };
    const L = compile(level).L;
    const so = { maxStates: opts.maxStates ?? 150000 };
    // Waypoints: the course's `route` (flag and coin ids in run order), if it lists one.
    const way = (level.route || []).map(id => {
        const fi = L.dev.flag.findIndex(f => f.id === id), ci = L.dev.coin.findIndex(c => c.id === id);
        if (fi >= 0) return { kind: 'flag', i: fi, t: flagTarget(L, fi) };
        if (ci >= 0) return { kind: 'coin', i: ci, t: coinTarget(L, ci) };
        const pt = puzzleTarget(L, id);
        if (pt) return { kind: 'step', i: -1, t: pt };
        errors.push(`route: '${id}' isn't a flag, coin or puzzle step (lever, key, lock, door, plate, crate@x,y) id`);
        return null;
    }).filter(Boolean);
    way.forEach((x, n) => { x.pos = n; });
    for (const d of level.devices || []) if (level.puzzle && TOOLS.has(d.type) && !d.extra && !(level.needs || []).includes(d.id)) warnings.push(`puzzle: ${d.type} '${d.id}' isn't in needs (list it, so the checker proves it can't be skipped, or mark it extra: true)`);
    if (errors.length) return { errors, warnings, tapes: null, info };
    // The route to the goal goes through every flag and puzzle step (coins are for ★★★).
    const flagWay = way.filter(x => x.kind !== 'coin');
    info.waypoints = way.length;

    // 2. reach
    const g = route(level, [...flagWay.map(x => x.t), goalTarget(L)], so);
    if (!g.found) { errors.push(`reach: no route to the goal found (${g.states} states${g.capped ? ', capped' : ''}; got closest at ${fmt(g.best)})`); return { errors, warnings, tapes: null, info }; }
    info.goalSeconds = +(g.frames * DT).toFixed(2); info.goalStates = g.states;
    // What you carry at each flag on that route (a pogo stick): a fall puts you back there with it.
    const flagPogo = {}, flagPz = {}, flagLevers = {};
    {
        const w = compile(level);
        let last = -1, flipped = 0;
        outer: for (const [bits, n] of g.tape) for (let k = 0; k < n; k++) {
            const ev = step(w, toInput(bits));
            for (const e of ev) if (e.type === 'lever') flipped |= 1 << w.L.byId[e.id]._i;
            if (w.s.check !== last) { last = w.s.check; if (last >= 0 && !(last in flagPogo)) { flagPogo[last] = w.s.checkPogo; flagPz[last] = w.s.checkPz; flagLevers[last] = flipped; } }
            if (w.s.won) break outer;
        }
    }

    // 3. coins, in the order they're listed, then the goal
    const coinTs = way.length ? way.map(x => x.t) : L.dev.coin.map((_, i) => coinTarget(L, i));
    if (way.length && way.filter(x => x.kind === 'coin').length !== L.dev.coin.length) errors.push('route: list every coin once');
    const a = route(level, [...coinTs, goalTarget(L)], so);
    if (!a.found) errors.push(`coins: no route through ${a.failedAt} (${a.states} states${a.capped ? ', capped' : ''}; got closest at ${fmt(a.best)})`);
    else { info.allSeconds = +(a.frames * DT).toFixed(2); info.allStates = a.states; }

    // 4. flags: from each checkpoint (as if you'd just respawned there), the goal
    // From each flag (as ↺ leaves it: crates home, levers, keys and locks as the route had them there) the goal is
    // reachable. In a puzzle course, also with any of the levers flipped before the flag the other way, and without
    // a key in your pocket: whatever a kid did on the way, ↺ never leaves the course unwinnable.
    L.dev.flag.forEach((f, i) => {
        const at = (pzSave, label) => {
            const w = compile(level);
            w.s.check = i; w.s.checkG = f.g || 1;
            w.s.p = { ...w.s.p, x: f.x + 0.15, y: (f.g || 1) > 0 ? f.y + 0.1 : f.y, vx: 0, vy: 0, g: f.g || 1, pogo: !!flagPogo[i] };
            w.s.checkPogo = !!flagPogo[i];
            if (pzSave) { w.s.checkPz = pzSave; Object.assign(w.s.pz, { lv: pzSave.lv, kt: pzSave.kt, lo: pzSave.lo }); }
            const me = way.find(x => x.kind === 'flag' && x.i === i);
            const after = flagWay.filter(x => (me ? x.pos > me.pos : x.kind === 'flag' && x.i > i)).map(x => x.t);
            const r = route(level, [...after, goalTarget(L)], { ...so, from: w });
            if (!r.found) errors.push(`flags: no route to the goal from checkpoint ${i + 1} at (${f.x},${f.y})${label} (stuck before ${r.failedAt}; got closest at ${fmt(r.best)})`);
            return r.found;
        };
        if (!at(flagPz[i], '') || !level.puzzle || !flagPz[i]) return;
        const sv = flagPz[i], levers = L.dev.lever.filter(lv => (flagLevers[i] >> lv._i) & 1);
        const masks = levers.length <= 3 ? [...Array(1 << levers.length).keys()].slice(1) : levers.map((_, n) => 1 << n);
        for (const m of masks) {
            let lv = sv.lv;
            levers.forEach((x, n) => { if ((m >> n) & 1) lv ^= 1 << x._i; });
            if (!at({ ...sv, lv }, ` with lever${levers.filter((_, n) => (m >> n) & 1).length > 1 ? 's' : ''} ${levers.filter((_, n) => (m >> n) & 1).map(x => x.id).join(', ')} flipped the other way`)) return;
        }
        for (const k of L.dev.key) {
            if (!((sv.kt >> k._i) & 1)) continue;
            const used = L.dev.lock.filter(o => o._c === k._c && (sv.lo >> o._i) & 1).length, had = L.dev.key.filter(o => o._c === k._c && (sv.kt >> o._i) & 1).length;
            if (had > used && !at({ ...sv, kt: sv.kt & ~(1 << k._i) }, ` without key ${k.id}`)) return;
        }
    });

    // 5. ghost + par
    const check = (name, tape, wantCoins) => {
        const r1 = replay(level, tape), r2 = replay(level, tape);
        if (!r1.won) errors.push(`ghost: the ${name} route doesn't finish on replay`);
        else if (r1.hash !== r2.hash || r1.frames !== r2.frames) errors.push(`ghost: the ${name} route replays differently`);
        if (wantCoins && r1.coins !== 7) errors.push(`ghost: the ${name} route takes coins ${r1.coins.toString(2)} on replay, not all 3`);
        if (r1.deaths) errors.push(`ghost: the ${name} route dies on replay`);
        return r1;
    };
    check('goal', g.tape, false);
    if (a.found) check('all-coins', a.tape, true);
    if (info.goalSeconds > level.par.seconds) errors.push(`par: ${level.par.seconds}s, but the checker's route takes ${info.goalSeconds}s: raise par or ease the course`);
    else if (level.par.seconds > info.goalSeconds * 2.5) warnings.push(`par: ${level.par.seconds}s is very easy (the checker runs it in ${info.goalSeconds}s)`);
    // ★★★ has to be one run: all the coins AND under par. The ★★★ route proves it can be done.
    if (info.allSeconds > level.par.seconds) errors.push(`par: ${level.par.seconds}s, but the ★★★ route (every coin) takes ${info.allSeconds}s: ★★★ would be impossible`);

    // 6. needs: take away each thing the course is built around; the goal must go out of reach.
    for (const need of level.needs || []) {
        const without = withoutPart(level, need);
        if (!without) { errors.push(`needs: '${need}' isn't a device id or tile in this course`); continue; }
        const LW = compile(without).L;
        const ways = flagWay.filter(x => x.kind === 'flag').map(x => flagTarget(LW, LW.dev.flag.findIndex(f => f.id === L.dev.flag[x.i].id))).filter(t => t);
        const budget = opts.needStates ?? (level.puzzle ? 30000 : 6000);
        const r = route(without, [...ways, goalTarget(LW)], { maxStates: budget });
        if (r.found) { warnings.push(`needs: the course can be finished without '${need}' (in ${(r.frames * DT).toFixed(1)}s)`); continue; }
        if (!r.capped || !level.puzzle) continue;
        // A puzzle course too big to search whole: a capped search proves nothing, so go room by room. Each leg runs
        // from a flag (as the real route left it there) to the next flag or the goal, without the part. One leg that
        // fails outright proves the need; every leg passing means it can be skipped; a capped leg is undecided.
        const legs = needLegs(level, without, L, LW, flagWay, flagPz, flagPogo, budget);
        if (legs.every(x => x.found)) warnings.push(`needs: the course can be finished without '${need}' (room by room)`);
        else if (!legs.some(x => !x.found && !x.capped)) (info.needsUndecided ||= []).push(`'${need}' (the search ran out room by room, from ${legs.find(x => x.capped).from})`);   // shown by check.mjs: prove it by hand in a cropped room
    }

    // 7. traps
    { const t = lintTraps(level, [g.tape, a.found ? a.tape : []], opts); errors.push(...t.errors); warnings.push(...t.warnings); }

    return { errors, warnings, tapes: { goal: g.tape, all: a.found ? a.tape : null }, info };
}

/**
 * Every floor must have a way out. A floor is a run of cells you can stand in
 * (open, open above, plain floor or a shelf below: sponges, ABC blocks and
 * tick-tock blocks don't count, you don't rest on those). Floors the checker's
 * routes stood on are fine; from every other floor, standing still, a search
 * must reach the goal, one of the fine floors, or a hazard (back to the flag
 * is a way out). A search that runs out of places to go is a proven trap: an
 * error. One that hits its cap couldn't decide: a warning.
 * Upside-down floors (ceilings in flip zones) aren't checked, and nor are puzzle courses (↺ puts a room back).
 */
export function lintTraps(level, tapes, opts = {}) {
    const errors = [], warnings = [];
    // The Puzzle Wing: a wrong move (dropping into the pit before the crate) is put right by ↺, which puts the room
    // back as it was at the last flag (crates home). Its rooms are checked by the flags layer instead: from every
    // flag, whatever the levers were left as, the goal is reachable.
    if (level.puzzle) return { errors, warnings, floors: 0 };
    const L = compile(level).L, { W, H, grid } = L;
    const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !SOLID_TILES.has(grid[y][x]) && !'^vFRB'.includes(grid[y][x]);
    const floor = (x, y) => y < H && '#WI<>='.includes(grid[y][x]);
    const seg = new Int32Array(W * H).fill(-1), segs = [];
    for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
        if (!(open(x, y) && open(x, y - 1) && floor(x, y + 1))) continue;
        const k = x > 0 ? seg[y * W + x - 1] : -1;
        if (k >= 0) { seg[y * W + x] = k; segs[k].x1 = x; } else { seg[y * W + x] = segs.length; segs.push({ i: segs.length, y, x0: x, x1: x }); }
    }
    const segAt = p => {
        if (!p.grounded || p.g < 0) return -1;
        const fx = Math.floor(p.x + P.W / 2), fy = Math.floor(p.y + P.H - 0.01);
        return fx >= 0 && fx < W && fy >= 0 && fy < H ? seg[fy * W + fx] : -1;
    };
    const fine = new Set();
    for (const tape of tapes) {
        const w = compile(level);
        for (const [bits, n] of tape) for (let k = 0; k < n; k++) { step(w, toInput(bits)); const i = segAt(w.s.p); if (i >= 0) fine.add(i); }
    }
    const goal = goalTarget(L).at, field = navField(L, goal), pogo = L.dev.pogo.length > 0;
    const escapes = (sg, withPogo) => {
        const w = compile(level), p = w.s.p;
        p.x = Math.floor((sg.x0 + sg.x1) / 2) + (1 - P.W) / 2; p.y = sg.y + 1 - P.H; p.vx = 0; p.vy = 0; p.grounded = true; p.pogo = withPogo;
        const out = ww => { const i = segAt(ww.s.p); return ww.s.won || (i >= 0 && i !== sg.i && fine.has(i)); };
        return search(w, out, goal, { maxStates: opts.trapStates ?? 3000, field, deathEscapes: true });
    };
    // A floor proven fine lets the floors that reach it pass too: go round until nothing changes.
    let todo = segs.filter(sg => !fine.has(sg.i)), last = [];
    while (todo.length && todo.length !== last.length) {
        last = todo; todo = [];
        for (const sg of last) {
            let r = escapes(sg, false);
            if (!r.found && pogo) r = escapes(sg, true);
            if (r.found) fine.add(sg.i); else todo.push({ ...sg, capped: r.capped, states: r.states });
        }
    }
    for (const sg of todo) {
        const where = `the floor at x ${sg.x0}–${sg.x1}, y ${sg.y + 1}`;
        if (sg.capped) warnings.push(`traps: couldn't find a way out from ${where} (${sg.states} states, capped)`);
        else errors.push(`traps: ${where} is a pit with no way out (and nothing to send you back to the flag): add spikes, a spring, or a way up`);
    }
    return { errors, warnings, floors: segs.length };
}

/** The course with one part taken away: a device by id (a lever: frozen as it starts), or a tile kind (sponges become plain floor, belts plain floor…). */
// The legs of a puzzle course without one part: start → flag 1 → flag 2 … → the goal, each starting from that flag as
// the real route left it (levers, keys, locks matched by id, since taking a part away renumbers the rest).
function needLegs(level, without, L, LW, flagWay, flagPz, flagPogo, budget) {
    const order = flagWay.filter(x => x.kind === 'flag').map(x => x.i);
    const remap = (mask, from, to) => { let m = 0; from.forEach((d, i) => { if ((mask >> i) & 1) { const j = to.findIndex(o => o.id === d.id); if (j >= 0) m |= 1 << j; } }); return m; };
    const legs = [];
    for (let n = 0; n <= order.length; n++) {
        let w = compile(without), from = 'the start';
        if (n > 0) {
            const i = order[n - 1], f = L.dev.flag[i], j = LW.dev.flag.findIndex(o => o.id === f.id), sv = flagPz[i];
            from = `flag ${f.id || i + 1}`;
            w.s.check = j; w.s.checkG = f.g || 1; w.s.checkPogo = !!flagPogo[i];
            w.s.p = { ...w.s.p, x: f.x + 0.15, y: (f.g || 1) > 0 ? f.y + 0.1 : f.y, vx: 0, vy: 0, g: f.g || 1, pogo: !!flagPogo[i] };
            if (sv) {
                let lv = remap(sv.lv, L.dev.lever, LW.dev.lever);
                LW.dev.lever.forEach((d, k) => { if (d.frozen) lv = d.on ? lv | (1 << k) : lv & ~(1 << k); });   // a frozen lever stays as it starts
                const pz = { lv, kt: remap(sv.kt, L.dev.key, LW.dev.key), lo: remap(sv.lo, L.dev.lock, LW.dev.lock) };
                w.s.checkPz = { ...sv, ...pz }; Object.assign(w.s.pz, pz);
            }
        }
        const next = n < order.length ? flagTarget(LW, LW.dev.flag.findIndex(o => o.id === L.dev.flag[order[n]].id)) : goalTarget(LW);
        const r = route(without, [next], { maxStates: budget, from: w });
        legs.push({ found: r.found, capped: !!r.capped, from });
        if (!r.found && !r.capped) break;
    }
    return legs;
}

function withoutPart(level, need) {
    // A lever 'taken away' is a lever stuck the way it starts (taking it away would turn an on lever off).
    if ((level.devices || []).some(d => d.id === need && d.type === 'lever')) return { ...level, devices: level.devices.map(d => (d.id === need ? { ...d, frozen: true } : d)) };
    if ((level.devices || []).some(d => d.id === need)) return { ...level, devices: level.devices.filter(d => d.id !== need) };
    const plain = { T: '#', '>': '#', '<': '#', I: '#', C: '#', '~': '.', R: '.', B: '.', W: '#' };
    if (plain[need] && level.map.some(r => r.includes(need))) return { ...level, map: level.map.map(r => r.split(need).join(plain[need])) };
    const byType = (level.devices || []).filter(d => d.type === need);
    if (byType.length) return { ...level, devices: level.devices.filter(d => d.type !== need) };
    return null;
}

export function lintHub(hub, courses, opts = {}) {
    const errors = [], warnings = [];
    if (!dataLayer(hub, errors, warnings, { hub: true })) return { errors, warnings };
    const L = compile(hub).L;
    const doors = L.dev.portal;
    const ids = new Set(courses.map(c => c.id));
    for (const c of courses) if (!doors.some(d => d.to === c.id)) errors.push(`hub: course ${c.id} has no door`);
    const SPECIAL = new Set(['soon', 'bonus', 'puzzle', 'jungle', 'back']);   // more-soon, the Toy Box's bonus and puzzle doors, the Swing Room's Jungle door, a wing's way out
    for (const d of doors) if (!SPECIAL.has(d.to) && !ids.has(d.to)) errors.push(`hub: door ${d.id} goes to '${d.to}', which isn't a course`);
    const so = { maxStates: opts.maxStates ?? 60000 };
    for (const d of doors) {
        const r = route(hub, [portalTarget(L, d)], so);
        if (!r.found) errors.push(`hub: door ${d.id} can't be reached from the start`);
    }
    // Coming back out of a course puts you at its door: every other door must be reachable from there.
    // From every door you can get back to the start, and from the start to every door: so door to door.
    const home = { at: { x: L.start.x + 0.5, y: L.start.y + 0.5 }, name: 'the start', reached: w => w.s.p.grounded && Math.abs(w.s.p.x + 0.35 - (L.start.x + 0.5)) < 1.2 && Math.abs(w.s.p.y + 0.45 - (L.start.y + 0.5)) < 1 };
    for (const from of doors) {
        const w = compile(hub);
        w.s.p = { ...w.s.p, x: from.x + 0.15, y: from.y + 0.1 };
        const r = route(hub, [home], { ...so, from: w });
        if (!r.found) errors.push(`hub: from door ${from.id} you can't get back to the start (so not to the other doors)`);
    }
    return { errors, warnings };
}
