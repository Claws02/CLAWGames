// The live-room games' rules, in plain Node (no browser): whole games at every
// player count with random and scripted hands, and the promises each makes.
//   node qa/live-sims.mjs
import Floor from '../src/games/live/FloorIsLava.js';
import Pearl from '../src/games/live/CapturePearl.js';
import Crew from '../src/games/live/BlindCrew.js';
import Fishy from '../src/games/live/SomethingFishy.js';
import { PAIRS } from '../src/games/live/words.js';
import { rng } from '../src/games/live/util.js';

let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); };
const DT = 1 / 60;
const finite = v => (typeof v === 'number' ? Number.isFinite(v) : v && typeof v === 'object' ? Object.values(v).every(finite) : true);
function play(def, n, seed, hands, each, cap = 700) {
    const sim = def.create({ n, seed }), r = rng(seed + 99);
    let t = 0, big = 0;
    while (!sim.done && t < cap) {
        for (let s = 0; s < n; s++) hands?.(sim, s, r, t);
        sim.step(DT); t += DT;
        if (Math.round(t * 60) % 30 === 0) for (let s = -1; s < n; s++) { const v = sim.view(s); if (!finite(v)) throw new Error(`${def.type} NaN at ${t}`); big = Math.max(big, JSON.stringify({ v, b: sim.board() }).length); }
        each?.(sim, t);
    }
    return { sim, t, big, res: sim.result() };
}
const wander = (sim, s, r, t) => {
    if (r() < 0.02) { const a = r() * 6.283; sim.input(s, { k: 'm', x: Math.cos(a), y: Math.sin(a) }); }
    if (r() < 0.01) sim.input(s, { k: 'b', id: r() < 0.5 ? 'leap' : 'dash' });
    if (r() < 0.02) sim.input(s, { k: 't', x: r() * 13, y: r() * 9 });
};
const COUNTS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

// ---- Floor Is Lava
{
    let worst = 0, big = 0, fine = true, varied = 0;
    for (const n of COUNTS) for (const seed of [1, 2, 3]) {
        const g = play(Floor, n, seed * 77 + n, wander);
        worst = Math.max(worst, g.t); big = Math.max(big, g.big);
        fine &&= g.sim.done && g.res.scores.length === n && g.res.won.length >= 1;
        varied += new Set(g.res.scores).size > 1 ? 1 : 0;
    }
    ok(fine, `Floor Is Lava ends by itself at 2-12 players (longest ${worst.toFixed(0)} s, biggest update ${big} bytes)`);
    ok(varied > 28, `Floor Is Lava: scores separate the players (${varied} of 33 games)`);
    // The star: private, near, and it survives its wave.
    let stars = 0, sank = 0, leak = 0;
    const held = {};
    play(Floor, 12, 5, wander, sim => {
        if (sim._.ph !== 'run') return;
        if ('me' in sim.view(-1) && sim.view(-1).me) leak++;
        for (let s = 0; s < 12; s++) { const v = sim.view(s); if (v.me.star >= 0) { held[s] = v.me.star; } else if (held[s] != null) { stars++; if (v.g[held[s]] === '1' ) sank++; delete held[s]; } }
    }, 60);
    ok(stars > 20 && sank <= stars * 0.02, `Floor Is Lava: a phone's star tile survives the wave it warned of (${stars} stars, ${sank} sank)`);
    ok(!leak, 'Floor Is Lava: the TV is never sent a star');
    const g = Floor.create({ n: 4, seed: 9 });
    const p = g._.P[0]; for (let k = 0; k < 30; k++) g.step(DT);
    const x0 = p.x, y0 = p.y; g.input(0, { k: 'm', x: 1, y: 0 }); g.input(0, { k: 'b', id: 'leap' });
    for (let k = 0; k < 26; k++) g.step(DT);
    ok(Math.hypot(p.x - x0, p.y - y0) > 1.9 && p.cd > 0, `a leap clears a two-tile gap (${Math.hypot(p.x - x0, p.y - y0).toFixed(2)} tiles) and has to recharge`);
    const cd = p.cd; g.input(0, { k: 'b', id: 'leap' }); ok(p.air <= 0.42 && p.cd <= cd, 'tapping LEAP again while it recharges does nothing');
}
// ---- Capture the Pearl
{
    let worst = 0, big = 0, fine = true, capsAll = 0, ties = 0, even = true, leak = 0, wins = [0, 0];
    for (const n of COUNTS) for (const seed of [1, 2, 3, 4]) {
        const g = play(Pearl, n, seed * 31 + n, null, sim => { const v = sim.view(-1); if (v.me || JSON.stringify(v).includes('real')) leak++; });
        worst = Math.max(worst, g.t); big = Math.max(big, g.big); fine &&= g.sim.done;
        const t = g.sim._.P.map(p => p.tm); even &&= t.filter(x => x).length * 2 === t.length && g.sim._.P.slice(0, n).filter(p => p.tm).length - n / 2 <= 0.5;
        capsAll += g.sim._.caps[0] + g.sim._.caps[1]; if (g.res.title === 'A TIE!') ties++; else wins[g.res.title.startsWith('TIDE') ? 1 : 0]++;
        const w = g.res.won, l = g.res.scores.filter((_, i) => !w.includes(i));
        if (w.length && l.length) fine &&= Math.min(...w.map(i => g.res.scores[i])) > Math.max(...l);
    }
    ok(fine, `Capture the Pearl ends by itself at 2-12 (longest ${worst.toFixed(0)} s, biggest update ${big} bytes); every winner outscores every loser`);
    ok(even, 'Capture the Pearl: crews are always even, real players split evenly');
    ok(!leak, 'Capture the Pearl: the TV is never sent which clam is real');
    console.log(`     idle hands, bots only: ${capsAll} pearls home over 44 games, ${ties} ties, wins ${wins}`);
    let c = 0, tie = 0; const w = [0, 0];
    for (let seed = 1; seed <= 24; seed++) {
        const g = play(Pearl, 12, seed, null, (sim, t) => { if (t < 0.03) for (let s = 0; s < 12; s++) sim.away(s, true); });
        c += g.sim._.caps[0] + g.sim._.caps[1]; if (g.res.title === 'A TIE!') tie++; else w[g.res.title.startsWith('TIDE') ? 1 : 0]++;
    }
    ok(c / 24 >= 1.5 && Math.abs(w[0] - w[1]) <= 12, `six a side of reef hands: ${(c / 24).toFixed(1)} pearls a game, wins ${w}, ties ${tie}`);
    const g = Pearl.create({ n: 12, seed: 3 }), P = g._.P, a = P.find(p => p.tm === 0), clam = g._.clams[1][g._.real[1]];
    P.filter(p => p.tm === 1).forEach((p, k) => { p.x = g._.W - 9; p.y = 0.6 + k * 0.9; });
    a.x = clam.x; a.y = clam.y; for (let k = 0; k < 60; k++) g.step(DT);
    ok(a.carry, 'sitting on the real clam for under a second lifts the pearl');
    const b = P.find(p => p.tm === 1); b.x = a.x - 0.5; b.y = a.y; b.x = Math.max(g._.W / 2 + 1, b.x); a.x = b.x + 0.4; for (let k = 0; k < 3; k++) g.step(DT);
    ok(!a.carry && a.bub > 0 && g._.clams[1].every(c => !c.st), 'a tag on home ground bubbles the raider and hides the pearl again');
}
// ---- Blind Crew
{
    let worst = 0, big = 0, fine = true, nav = true, leak = 0, loot = 0, crash = 0;
    for (const n of COUNTS) for (const seed of [1, 2]) {
        const navs = {};
        const g = play(Crew, n, seed * 13 + n, (sim, s) => {
            // A crew that listens: each seat plays its own part of what the navigator would call.
            const q = sim._.boats[sim._.crewOf[s]], a = sim._.auto(q, 0), role = sim._.roleOf(s);
            if (role === 'wheel' || role === 'pilot') sim.input(s, { k: 's', id: 'wheel', v: a.wheel });
            if (role === 'engine' || role === 'pilot') sim.input(s, { k: 's', id: 'gas', v: a.gas });
            if (role === 'hook') sim.input(s, { k: 'h', id: 'hook', d: a.hook ? 1 : 0 });
        }, sim => {
            for (let s = 0; s < n; s++) { const v = sim.view(s); if (v.me.role === 'nav') (navs[s] = 1); else if (v.lo) leak++; }
            if (sim.view(-1).lo) leak++;
        });
        worst = Math.max(worst, g.t); big = Math.max(big, g.big); fine &&= g.sim.done;
        const legs = Math.max(3, ...g.sim._.size);
        for (let b = 0; b < g.sim._.size.length; b++) { const crew = g.sim._.crewOf.filter(c => c === b).length; if (crew) nav &&= g.sim._.crewOf.filter((c, s) => c === b && navs[s]).length === Math.min(crew, legs); }
        loot += g.sim._.boats.reduce((a, q) => a + q.score, 0);
        ok(g.sim._.size.filter(Boolean).every(c => c >= 2 && c <= 4), `  ${n} players: crews of ${g.sim._.size.join('+')}, scores ${g.sim._.boats.map(q => q.score).join('-')}`);
    }
    ok(fine, `Blind Crew ends by itself at 2-12 (longest ${worst.toFixed(0)} s, biggest update ${big} bytes)`);
    ok(nav, 'Blind Crew: everyone gets a leg as navigator');
    ok(!leak, 'Blind Crew: treasure is only ever sent to a navigator');
    ok(loot > 200, `Blind Crew: a crew that listens finds treasure (${loot} over 22 games)`);
    const g = Crew.create({ n: 8, seed: 4 }), q = g._.boats[0], k = g._.rocks[0];
    ok(g.view(-1).rk.length === 0, 'Blind Crew: the TV starts with no rocks on it');
    for (let s = 0; s < 8; s++) if (g._.crewOf[s] === 0) g._.roleOf(s) === 'engine' && g.input(s, { k: 's', id: 'gas', v: 1 });
    q.score = 2; q.x = k.x - k.r - 1.6; q.y = k.y; q.h = 0; q.v = 2; for (let i = 0; i < 50; i++) g.step(DT);
    ok(q.score === 1 && g.view(-1).rk.length === 1, 'hitting a rock costs a treasure and shows that rock to everyone');
}
// ---- Something Fishy
{
    ok(PAIRS.length >= 60 && PAIRS.every(p => p.length === 2 && p[0] !== p[1]) && new Set(PAIRS.flat()).size === PAIRS.length * 2, `Something Fishy: ${PAIRS.length} word pairs, no word twice`);
    let worst = 0, fine = true, leak = 0, first = 0, sums = [0, 0, 0];
    for (const n of COUNTS.slice(1)) for (const seed of [1, 2, 3]) {
        const g = play(Fishy, n, seed * 7 + n, (sim, s, r) => {
            const ph = sim._.ph;
            if (ph === 'clue' && r() < 0.004) sim.input(s, { k: 'b', id: 'said' });
            if (ph === 'talk' && r() < 0.003) sim.input(s, { k: 'b', id: 'v' + Math.floor(r() * n) });
            if (ph === 'guess' && r() < 0.01) sim.input(s, { k: 'b', id: 'g' + Math.floor(r() * 6) });
        }, sim => {
            if (sim._.ph === 'talk' || sim._.ph === 'clue') { const v = JSON.stringify(sim.view(-1)); if (sim._.words.some(w => v.includes(`"${w}"`)) || v.includes('fish"')) leak++; if (sim._.ph === 'clue' && sim._.turn === 0 && sim._.fish.includes(sim._.order[0])) first++; }
        });
        worst = Math.max(worst, g.t); fine &&= g.sim.done; sums[0] += g.res.scores.reduce((a, b) => a + b, 0);
    }
    ok(fine, `Something Fishy ends by itself at 3-12 (longest ${worst.toFixed(0)} s)`);
    ok(!leak && !first, 'Something Fishy: no screen is sent the words or the fish before the votes are in; the fish never opens');
    // All vote for the fish; the fish picks the shoal's word.
    const sim = Fishy.create({ n: 5, seed: 2 });
    while (sim._.ph !== 'talk') sim.step(DT);
    const f = sim._.fish[0]; for (let s = 0; s < 5; s++) sim.input(s, { k: 'b', id: 'v' + (s === f ? (f + 1) % 5 : f) });
    sim.input(f, { k: 'b', id: 'v' + f }); ok(sim._.votes()[f] !== f, 'nobody can vote for themselves');
    while (sim._.ph !== 'guess') sim.step(DT);
    sim.input(f, { k: 'b', id: 'g' + sim._.options().indexOf(sim._.words[0]) });
    while (sim._.ph !== 'score') sim.step(DT);
    ok(sim._.score[f] === 100 && sim._.score.filter((_, i) => i !== f).every(v => v === 150), `everyone right scores 150, a caught fish that knows the word 100 (${sim._.score})`);
}
console.log(bad ? `\n${bad} FAILED` : '\nALL PASS');
process.exit(bad ? 1 : 0);
