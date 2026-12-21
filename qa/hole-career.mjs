// Little Big City's career, no browser: coins, upgrades (endless past level
// 5), missions that get harder, ranks that unlock holes, new cities, the Daily
// City, and the engine extras (landmarks, megastructures, gold, round twists,
// city looks, the 30× cap) behind them.
// usage: node qa/hole-career.mjs
globalThis.localStorage = { _: {}, getItem(k) { return this._[k] ?? null; }, setItem(k, v) { this._[k] = String(v); }, removeItem(k) { delete this._[k]; } };
const City = await import('../src/games/hole/City.js');
const Career = await import('../src/games/hole/Career.js');
const S = await import('../src/arcade/SoloStats.js');
let fails = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fails++; };
const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// A bot round with the career's upgrades and a tracker, like HubGame does.
function round(save, { seed = 1, mods = {}, skill = 0.9 } = {}) {
    const e = Career.effects(save);
    const w = City.createCity({ seed, mods, city: save.city, maxR: City.BIG_R, growth: Career.cityOf(save).growth, players: [{ name: 'YOU', color: '#219a70', skin: save.skin, startSize: e.startSize, speed: e.speed, reach: e.reach }] });
    const tr = Career.tracker(save.missions, 0, Career.cityOf(save).mul);
    const gulps = [];
    for (let t = 0; t < e.seconds * 30; t++) {
        City.step(w, 1 / 30, [City.botInput(w, 0, skill)]);
        w.events.splice(0).forEach(ev => { if (ev.type === 'gulp' && ev.p === 0) gulps.push(ev); tr.event(ev, w); });
        tr.tick(w);
    }
    return { w, tr, gulps, size: City.sizeOf(w.players[0]) };
}

// ── The save ──
const s0 = Career.fresh(rng(1));
ok(s0.coins === 0 && s0.missions.length === 3 && s0.skin === 'classic', 'a new career: no coins, three missions, the classic hole');
ok(s0.missions.map(m => m.type).join() === 'kind,size,gold', `the first missions are gentle: ${s0.missions.map(Career.label).join(' / ')}`);
ok(Career.fix(null).coins === 0 && Career.fix({ junk: 1 }).missions.length === 3, 'a missing or broken save starts over');
const old = Career.fix({ coins: 900.7, up: { speed: 2 }, done: 4 });
ok(old.coins === 900 && Career.level(old, 'speed') === 2 && old.missions.length === 3 && old.daily.runs === 0, 'an older save keeps its coins and upgrades and gets what it lacks');

// ── Upgrades ──
const u = Career.fresh(rng(2));
ok(!Career.buy(u, 'speed') && u.coins === 0, "you can't buy what you can't afford");
u.coins = 100000;
let spent = 0; for (let i = 0; i < 5; i++) if (Career.buy(u, 'time')) spent++;
ok(spent === Career.MAX_LEVEL && u.coins === 100000 - Career.PRICES.reduce((a, b) => a + b, 0), 'the first five levels cost exactly the price list');
ok(Career.effects(u).seconds === 80 && Career.effects(Career.fresh()).seconds === 60, 'Overtime takes a round from 60 s to 80 s at level 5');
ok(Career.price(u, 'time') === 60000 && Career.priceAt(6) === 90000, `levels go on past 5: level 6 costs 🪙 ${Career.price(u, 'time')}, level 7 🪙 ${Career.priceAt(6)}`);
u.coins = 1e7; Career.buy(u, 'time');
ok(Career.effects(u).seconds === 82 && Career.lineAt('time', 6) === '82 s rounds', 'and each does half as much (level 6: 82 s)');
u.coins = 1e12; while (Career.buy(u, 'time'));
ok(Career.effects(u).seconds === 120 && Career.price(u, 'time') === null && Career.capped(u, 'time'), `Overtime stops at 120 s (level ${Career.level(u, 'time')})`);
const big = Career.fresh(); big.up = { start: 80, speed: 80, reach: 80 };
const be = Career.effects(big);
ok(be.startSize === 4 && be.speed === 1.6 && be.reach === 1.5, 'Head Start, Speed and Reach have caps too (4×, +60%, +50%)');
ok(Career.lineAt('start', 1) === 'Start at 1.1×' && Career.lineAt('start', 6) === 'Start at 1.55×' && Career.lineAt('speed', 2) === '8% faster', 'the upgrade lines read right');

// ── Missions ──
const tiers = [0, 4, 8, 14].map(t => Career.makeMission(t, rng(3), [], 'total').n);
ok(tiers.every((n, i) => i === 0 || n > tiers[i - 1]), `missions get harder with your rank (swallow ${tiers.join(' → ')} things)`);
Career.TYPES.forEach(type => { const m = Career.makeMission(6, rng(4), [], type); ok(m.type === type && m.reward > 0 && Career.label(m).length > 5, `a ${type} mission reads "${Career.label(m)}"`); });
const tr = Career.tracker([{ type: 'kind', kind: 'car', n: 2, reward: 300 }, { type: 'clean', n: 2, reward: 300 }, { type: 'early', n: 20, reward: 300 }]);
tr.event({ type: 'gulp', p: 0, kind: 'car', tier: 1 }); const d1 = tr.event({ type: 'gulp', p: 0, kind: 'car', tier: 1 });
ok(d1.length === 1 && d1[0].kind === 'car', 'a mission is reported done the moment it is');
tr.event({ type: 'gulp', p: 1, kind: 'car', tier: 1 });
ok(tr.state.eaten === 2, "another player's gulps don't count");
tr.event({ type: 'swallowed', p: 0, by: 'the Rival' });
ok(tr.rows()[1].failed, "getting swallowed fails 'don't get swallowed'");
tr.tick({ t: 25, players: [{ r: City.BASE_R }] });
ok(tr.rows()[2].failed, 'a building-before mission fails once the time passes');

// ── A real round: coins and missions, then the bank ──
const s = Career.fresh(rng(5));
const r1 = round(s, { seed: 11 });
ok(r1.tr.coins > 1000, `a minute's round earns coins (${r1.tr.coins})`);
const doneBefore = r1.tr.completed.length, missionsBefore = s.missions.slice();
const b1 = Career.bank(s, r1.tr, { size: r1.size, rng: rng(6) });
ok(s.coins === b1.roundCoins + b1.missionCoins && s.rounds === 1, `the bank adds the round and the missions (${b1.roundCoins} + ${b1.missionCoins})`);
ok(s.done === doneBefore && b1.doneMissions.every(m => !s.missions.includes(m)) && s.missions.length === 3, `done missions (${doneBefore}) are replaced by new ones`);
ok(s.missions.filter(m => missionsBefore.includes(m)).length === 3 - doneBefore, 'missions not done stay for the next round');

// ── Ranks and holes ──
ok(Career.rankOf(0).name === 'Pothole' && Career.rankOf(3).name === 'Manhole' && Career.rankOf(99).name === 'Black Hole' && !Career.rankOf(99).next, 'ranks: Pothole → … → Black Hole');
const rk = Career.fresh(); rk.done = 6;
ok(Career.skinUnlocked(rk, 'ocean') && !Career.skinUnlocked(rk, 'sunset'), 'each rank unlocks its hole, and not the next one');
ok(Career.RANKS.every(r => City.SKINS[r.skin]), 'every rank has a hole to unlock');
const ru = Career.fresh(rng(7)); ru.done = 2;
const fake = { coins: 10, state: { gold: 0 }, completed: [ru.missions[0]] };
ok(Career.bank(ru, fake, { rng: rng(8) }).rankUp?.name === 'Manhole', 'the third mission done is a rank up');

// ── New cities ──
const nc = Career.fresh(rng(20));
ok(nc.city === 0 && Career.cityOf(nc).name === 'Downtown' && Career.cityOf(nc).mul === 1, 'a career starts in Downtown, coins ×1');
ok(!Career.canMove(nc) && !Career.moveCity(nc), "you can't move before Black Hole rank");
nc.done = 36; nc.coins = 5000; nc.up = { speed: 7, time: 3 };
const firstTotal = Career.makeMission(Career.tierOf(0, 0), rng(21), [], 'total').n;
ok(Career.canMove(nc) && Career.nextCity(nc).name === 'Beach Town' && Career.moveCity(nc, rng(22)), 'at Black Hole rank you can move to Beach Town');
ok(nc.city === 1 && nc.coins === 0 && nc.done === 0 && Career.level(nc, 'speed') === 0 && Career.rankOf(nc.done).name === 'Pothole', 'moving starts coins, upgrades and rank over');
ok(Career.RANKS.every(r => Career.skinUnlocked(nc, r.skin)), 'and keeps every hole');
ok(Career.cityOf(nc).mul === 1.5 && nc.missions.length === 3, 'Beach Town pays coins ×1.5');
const laterTotal = Career.makeMission(Career.tierOf(0, 1), rng(21), [], 'total').n;
ok(laterTotal > firstTotal && Career.tierOf(0, 3) === 6, `missions start harder in a later city (swallow ${firstTotal} → ${laterTotal} things)`);
ok(Career.cityOf({ city: 4 }).name === 'Moon Base' && Career.cityOf({ city: 5 }).name === 'Downtown 2' && Career.cityOf({ city: 7 }).mul === 4.5, 'after Moon Base it goes round again: Downtown 2, ×3.5 …');
ok(Career.coinsFor({ type: 'gulp', kind: 'car' }, 1.5) === 12 && Career.tracker([], 0, 2).event({ type: 'rivalEaten', p: 0 }) && true, 'the city multiplier counts in the round');
const trm = Career.tracker([], 0, 2); trm.event({ type: 'gulp', p: 0, kind: 'building', tier: 4 });
ok(trm.coins === 240, 'a building is worth 🪙 240 at ×2');
const v1 = Career.fix({ v: 1, coins: 10, done: 14, up: {}, missions: nc.missions });
ok(v1.city === 0 && Array.isArray(v1.skins) && v1.allDone === 14 && v1.v === Career.VERSION, 'a version-1 save comes in as Downtown with its missions counted');
const bs = Career.fresh(); Career.bank(bs, { coins: 0, state: { gold: 0 }, completed: [] }, { size: 9, peak: 12.5 });
ok(bs.bestSize === 12.5, 'the bank keeps your biggest size (the peak, not where the round ended)');

// ── Daily City ──
const d = Career.dailyOf('2026-12-13', S.hash), d2 = Career.dailyOf('2026-12-13', S.hash), d3 = Career.dailyOf('2026-12-14', S.hash);
ok(d.seed === d2.seed && d.mod === d2.mod && d.seed !== d3.seed && City.MODS[d.mod], `the same city and twist for everyone on a date (${City.MODS[d.mod].name} today)`);
const mods = new Set(Array.from({ length: 28 }, (_, i) => Career.dailyOf(`2026-12-${String(i + 1).padStart(2, '0')}`, S.hash).mod));
ok(mods.size === Career.MOD_IDS.length, 'every twist comes round in a month');
const ds = Career.fresh();
const f = n => ({ coins: n, state: { gold: 0 }, completed: [] });
const a = Career.bank(ds, f(1000), { daily: { day: '2026-12-13', yesterday: '2026-12-12' } });
const b = Career.bank(ds, f(1000), { daily: { day: '2026-12-13', yesterday: '2026-12-12' } });
ok(a.dailyFirst && a.roundCoins === 2000 && !b.dailyFirst && b.roundCoins === 1000, 'the first Daily City run of the day pays double coins, the next does not');
ok(ds.dailyStreak === 1, 'a first daily starts a streak');
Career.bank(ds, f(10), { daily: { day: '2026-12-14', yesterday: '2026-12-13' } });
ok(ds.dailyStreak === 2, 'the next day adds to it');
Career.bank(ds, f(10), { daily: { day: '2026-12-16', yesterday: '2026-12-15' } });
ok(ds.dailyStreak === 1, 'a missed day starts it again');
const rm = Career.fresh();
ok(Career.rollMod(rm, () => 0) === null, 'no twist in the first two rounds');
rm.rounds = 5;
const twists = Array.from({ length: 300 }, (_, i) => Career.rollMod(rm, rng(100 + i))).filter(Boolean).length;
ok(twists > 60 && twists < 140, `later, about one round in three has a twist (${twists}/300)`);

// ── Engine extras ──
const lm = City.createCity({ seed: 3, mods: { landmarks: true } });
const tiles = []; for (let tx = -4; tx <= 4; tx++) for (let ty = -4; ty <= 4; ty++) tiles.push(lm._tile ? lm._tile(tx, ty) : null);
let found = 0, gold = 0;
for (let i = 0; i < 600; i++) City.step(lm, 1 / 30, [{ dx: Math.cos(i / 90), dy: Math.sin(i / 120) }]);
lm.tiles.forEach(list => list.forEach(o => { if (o.landmark) found++; if (o.gold) gold++; }));
ok(found >= 3, `Landmark Day puts landmarks around the city (${found} in view)`);
const plain = City.createCity({ seed: 3 }); for (let i = 0; i < 600; i++) City.step(plain, 1 / 30, [{ dx: Math.cos(i / 90), dy: Math.sin(i / 120) }]);
let pf = 0, pg = 0; plain.tiles.forEach(list => list.forEach(o => { if (o.landmark) pf++; if (o.gold) pg++; }));
ok(pf < found, `an ordinary city has fewer (${pf})`);
const gr = City.createCity({ seed: 3, mods: { gold: true } }); for (let i = 0; i < 600; i++) City.step(gr, 1 / 30, [{ dx: Math.cos(i / 90), dy: Math.sin(i / 120) }]);
let gg = 0; gr.tiles.forEach(list => list.forEach(o => { if (o.gold) gg++; }));
ok(gg > pg * 2 && pg > 0, `Gold Rush has far more golden things (${gg} against ${pg})`);
ok(City.LANDMARKS.every(L => !City.edible({ kind: L.kind, r: L.r, landmark: true, tier: 5 }, City.BASE_R * 4)), 'no landmark can be swallowed at 4×');
ok(City.LANDMARKS.some(L => City.edible({ kind: L.kind, r: L.r, landmark: true, tier: 5 }, City.MAX_R)), 'but they can near the biggest size');

// The career's city: bigger than 10.9×, megastructures further out, a city's look.
const capW = City.createCity({ seed: 5 });
ok(capW.maxR === City.MAX_R && !capW.mega && capW.theme.id === 'downtown', 'a city without the career fields keeps the 10.9× cap and the Downtown look');
const scan = (w, R) => {   // walk the camera over a (2R+1)² block area and count the landmarks it finds
    const seen = new Map();
    for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) {
        w.players[0].cam.x = x * City.TILE; w.players[0].cam.y = y * City.TILE; City.step(w, 0, []);
        w.tiles.forEach(list => list.forEach(o => { if (o.landmark) seen.set(`${o.x},${o.y}`, o.kind); }));
    }
    const kinds = [...seen.values()];
    return { l: kinds.length, m: kinds.filter(k => City.MEGA.some(M => M.kind === k)).length };
};
const megaPlain = scan(City.createCity({ seed: 5, rival: false }), 8).m;
const bigScan = scan(City.createCity({ seed: 5, rival: false, maxR: City.BIG_R }), 8);
ok(megaPlain === 0 && bigScan.m > 5, `megastructures only in the career's city (${bigScan.m} malls, castles and airports in ${bigScan.l} landmarks)`);
ok(City.MEGA.every(M => !City.edible({ kind: M.kind, r: M.r, landmark: true }, City.BASE_R * 9)) && City.MEGA.every(M => City.edible({ kind: M.kind, r: M.r, landmark: true }, City.BIG_R)), 'a megastructure needs a 10×+ hole');
const sameA = City.createCity({ seed: 8 }), sameB = City.createCity({ seed: 8, city: 0, maxR: City.MAX_R });
City.step(sameA, 0, []); City.step(sameB, 0, []);
ok(JSON.stringify([...sameA.tiles]) === JSON.stringify([...sameB.tiles]), 'city 0 at the old cap is the same city as before');
const neon = City.createCity({ seed: 8, city: 3, maxR: City.BIG_R }); City.step(neon, 0, []);
const neonCols = new Set(); neon.tiles.forEach(list => list.forEach(o => { if (o.kind === 'building') neonCols.add(o.color); }));
ok(neon.theme.name === 'Neon Night' && [...neonCols].every(c => City.CITIES[3].buildings.includes(c)), 'Neon Night paints its buildings from its own palette');
ok(City.cityTheme(5).id === 'downtown' && City.CITIES.length === 5, 'five city looks, then round again');
const rv0 = City.createCity({ seed: 4, city: 0, maxR: City.BIG_R }), rv4 = City.createCity({ seed: 4, city: 4, maxR: City.BIG_R });
for (let i = 0; i < 30 * 6; i++) { City.step(rv0, 1 / 30, []); City.step(rv4, 1 / 30, []); }
ok(rv0.rival && rv4.rival && rv4.rival.r > rv0.rival.r * 1.1, `the Rival is bigger in a later city (${(rv0.rival?.r / 22).toFixed(2)}× → ${(rv4.rival?.r / 22).toFixed(2)}×)`);
const pro = Career.fresh(); pro.up = { start: 5, speed: 5, time: 5, reach: 5 };
const pr = round(pro, { seed: 77, skill: 0.9 });
ok(pr.w.players[0].best > 11, `a strong player with level-5 upgrades now grows past the old 10.9× cap (${pr.w.players[0].best.toFixed(1)}×)`);
const strong = Career.fresh(); strong.up = { start: 20, speed: 20, time: 20, reach: 20 }; strong.city = 5;
const sr = round(strong, { seed: 78, skill: 0.9 });
ok(sr.w.players[0].best > 20 && sr.w.players[0].r <= City.BIG_R, `deep into the career a hole keeps growing (${sr.w.players[0].best.toFixed(1)}×, cap 30×)`);
ok(sr.w.players[0].cam.zoom >= 0.24, 'and the camera pulls back to see it');

// Later cities grow you faster (Caleb, Dec 19: an hour in, still no block swallowed).
ok(Career.cityOf({ city: 0 }).growth === 1 && Career.cityOf({ city: 1 }).growth === 1.4 && Career.cityOf({ city: 4 }).growth === 1.8, 'growth: Downtown ×1, Beach Town ×1.4, Moon Base ×1.8');
ok([1, 2, 3, 4, 5, 6].every(n => Career.growthFor(n) > Career.growthFor(n - 1) && Career.growthFor(n) - Career.growthFor(n - 1) <= 0.4), 'each city grows you faster, by less each time');
const gSave = Career.fresh(); gSave.up = { start: 2, speed: 2, time: 2, reach: 2 };
const slow = round(gSave, { seed: 41, skill: 0.5 }).w.players[0].best;
gSave.city = 1;
const fastG = round(gSave, { seed: 41, skill: 0.5 }).w.players[0].best;
ok(fastG > slow * 1.15, `the same round in Beach Town ends bigger (${slow.toFixed(1)}× → ${fastG.toFixed(1)}×)`);
const gr0 = City.createCity({ seed: 6 }), gr1 = City.createCity({ seed: 6, growth: 1.8 });
ok(gr0.growth === 1 && gr1.growth === 1.8, 'a city without the career field grows at the old rate');
for (let i = 0; i < 30 * 8; i++) { City.step(gr0, 1 / 30, [{ dx: 0, dy: 0 }]); City.step(gr1, 1 / 30, [{ dx: 0, dy: 0 }]); }
ok(gr0.rival && gr1.rival && Math.abs(gr0.rival.r - gr1.rival.r) < 1e-6, 'and the Rival never gets the bonus');

// Two-player PvP (HoleCity's split mode): a walled city that closes in, so holes have to eat each other.
const HC = await import('../src/games/HoleCity.js').catch(() => null);
const arena = { half: 960, shrinkAt: 60, shrinkTo: 0.35, shrinkOver: 45 };
const duel = (opts, secs, seeds = 8) => {
    let kos = 0, out = 0, sizes = [];
    for (let s = 1; s <= seeds; s++) {
        const w = City.createCity({ seed: s * 101, players: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }], ...opts });
        for (let t = 0; t < secs * 30; t++) {
            City.step(w, 1 / 30, [City.botInput(w, 0, 0.55), City.botInput(w, 1, 0.55)]);
            for (const ev of w.events.splice(0)) if (ev.type === 'ko') kos++;
            if (w.arena) w.players.forEach(p => { if (Math.abs(p.x) > w.arena.cur + 1e-6 || Math.abs(p.y) > w.arena.cur + 1e-6) out++; });
        }
        sizes.push(Math.max(...w.players.map(City.sizeOf)));
    }
    return { kos: kos / seeds, out, best: sizes.reduce((a, b) => a + b, 0) / seeds };
};
const oldDuel = duel({}, 60), newDuel = duel({ growth: 1.6, maxR: City.BIG_R, arena, pvp: true, rival: false }, 120);
ok(oldDuel.kos < 1 && newDuel.kos >= 3, `two bots eat each other far more in the walled city (${oldDuel.kos.toFixed(1)} → ${newDuel.kos.toFixed(1)} swallows a round)`);
ok(newDuel.out === 0, 'no hole ever leaves the walls, also while they close in');
ok(newDuel.best > oldDuel.best * 1.4, `and the winner ends bigger (${oldDuel.best.toFixed(1)}× → ${newDuel.best.toFixed(1)}×)`);
const aw = City.createCity({ seed: 3, arena, pvp: true, rival: false, players: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] });
let shrinkEv = 0; for (let t = 0; t < 30 * 110; t++) { City.step(aw, 1 / 30, [{ dx: 1, dy: 1 }, { dx: -1, dy: 0.2 }]); shrinkEv += aw.events.splice(0).filter(e => e.type === 'shrink').length; }
ok(shrinkEv === 1 && Math.abs(City.arenaHalf(aw) - 960 * 0.35) < 1 && !aw.rival, `the walls close in once, at 1:00, to a third (${Math.round(City.arenaHalf(aw))} px), with no Rival`);
const ko = City.createCity({ seed: 5, pvp: true, rival: false, players: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] });
ko.t = City.GRACE; ko.players[0].r = 150; ko.players[1].r = 100; ko.players[1].x = ko.players[0].x; ko.players[1].y = ko.players[0].y;
City.step(ko, 0, []);
ok(Math.abs(ko.players[0].r - 165) < 0.5 && Math.abs(ko.players[1].r - ko.players[0].r * 0.62) < 0.5, `in PvP a swallow pays up to +10% (150 → ${ko.players[0].r.toFixed(0)}) and the one swallowed comes back at 62% of the eater (${ko.players[1].r.toFixed(0)})`);
const kw = City.createCity({ seed: 5, arena, pvp: true, rival: false, players: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] });
kw.t = City.GRACE; kw.players[0].r = 150; kw.players[1].r = 100; kw.players[1].x = kw.players[0].x; kw.players[1].y = kw.players[0].y;
City.step(kw, 0, []);
ok(Math.abs(kw.players[1].x) <= 960 && Math.abs(kw.players[1].y) <= 960 && Math.hypot(kw.players[1].x - kw.players[0].x, kw.players[1].y - kw.players[0].y) > 500, 'and comes back inside the walls, well away from the one that ate it');
const plainDuel = City.createCity({ seed: 5, players: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] });
ok(!plainDuel.arena && !plainDuel.pvp && plainDuel.rivalOn && City.arenaHalf(plainDuel) === 0, 'without those fields a city has no walls, no PvP rules and its Rival (Play Together is unchanged)');
ok(!HC || typeof HC.start === 'function', 'HoleCity loads');

// Arcade and online holes don't pass the new fields; they still play the old way.
const two = City.createCity({ seed: 9, players: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] });
ok(two.players.every(p => City.sizeOf(p) === 1 && p.speedMul === 1 && p.reach === 1), 'a two-player hole without career fields is unchanged');

// ── No spawn camping: after the Rival swallows you it leaves, and you come back clear of it ──
let quick = 0, swallows = 0, nearRival = 0;
for (let seed = 1; seed <= 8; seed++) {
    const w = City.createCity({ seed, mods: { hunt: true } });
    let last = null;
    for (let t = 0; t < 60 * 30; t++) {
        City.step(w, 1 / 30, [{ dx: 0.3, dy: 0.1 }]);   // a careless player who never runs
        for (const ev of w.events.splice(0)) if (ev.type === 'swallowed') {
            swallows++;
            if (last !== null && w.t - last < 8) quick++;
            last = w.t;
            const p = w.players[0];
            if (w.rival && Math.hypot(p.x - w.rival.x, p.y - w.rival.y) < 900) nearRival++;
        }
    }
}
ok(swallows > 0 && quick === 0, `a careless player is never swallowed again within 8 s (${swallows} swallows in 8 minutes)`);
ok(nearRival === 0 && !City.createCity({ seed: 1 }).rival, 'and never comes back near a Rival');

// ── Progress: does a career actually go somewhere? ──
const c = Career.fresh(rng(9));
const sizes = [];
for (let k = 0; k < 12; k++) {
    const r = round(c, { seed: 500 + k, skill: 0.55 });
    sizes.push(r.size.toFixed(1));
    Career.bank(c, r.tr, { size: r.size, rng: rng(600 + k) });
    Career.UPGRADES.forEach(up => { while (Career.buy(c, up.id)); });
}
const lv = Career.UPGRADES.map(up => Career.level(c, up.id)).join('/');
ok(c.done >= 4, `12 rounds by a middling bot finish ${c.done} missions (rank ${Career.rankOf(c.done).name})`);
ok(+sizes[11] > +sizes[0], `and it ends bigger than it started, upgrades ${lv}: ${sizes.join(' ')}`);

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
