// Little Big City's career, no browser: coins, upgrades, missions that get
// harder, ranks that unlock holes, the Daily City, and the engine extras
// (landmarks, gold, round twists) behind them.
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
    const w = City.createCity({ seed, mods, players: [{ name: 'YOU', color: '#219a70', skin: save.skin, startSize: e.startSize, speed: e.speed, reach: e.reach }] });
    const tr = Career.tracker(save.missions);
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
let spent = 0; for (let i = 0; i < 7; i++) if (Career.buy(u, 'time')) spent++;
ok(spent === Career.MAX_LEVEL && Career.price(u, 'time') === null, `an upgrade stops at level ${Career.MAX_LEVEL}`);
ok(u.coins === 100000 - Career.PRICES.reduce((a, b) => a + b, 0), 'and costs exactly its price list');
ok(Career.effects(u).seconds === 80 && Career.effects(Career.fresh()).seconds === 60, 'Overtime takes a round from 60 s to 80 s');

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
