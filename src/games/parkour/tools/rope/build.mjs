// THE ROPE COURSE GENERATOR: recipes (tools/rope/recipes.mjs) → proven, kid-tested rope courses. Read docs/ROPE_RECIPES.md.
//
//   node tools/rope/build.mjs                 every recipe: tune + prove each section (cached), write the courses + the Jungle
//   node tools/rope/build.mjs j3 j4           just these recipes (the others keep their last build)
//   node tools/rope/build.mjs --dry           tune and prove, print, write nothing
//   node tools/rope/build.mjs --scan pump     one kind: kid rates at every knob value (no proofs)
//   node tools/rope/build.mjs --fresh         ignore the proof cache
//
// For each section of a recipe:
//   0. SCAN   the quick tier scan: every recipe's sections against their tiers and coin counts, all at once, in
//             seconds (kid tests only); any miss stops here, before the slow proofs.
//   1. TUNE   a section asks for a tier (1 easy … 5 brutal) or a fixed knob. Each knob value is built alone as a mini
//             course (tools/rope/stitch.mjs mini()) and kid-tested (tools/kid.mjs: 120 skilled + 120 careless kids);
//             the "typical kid" score is 0.6 × skilled + 0.4 × careless. The tier picks the value whose score sits in its band.
//   2. PROVE  the checker's solver must reach the landing pad (and the section's coin, if it has one), and taking away
//             each part the section is built around must put the landing pad out of reach (searched to the end; a search
//             that runs out is shown as undecided, not failed).
//   3. CACHE  all of it in tools/rope/proofs.json, keyed by the section and a hash of the engine (World, Rules, Solver,
//             the kid test): a section already proven costs nothing; change the engine and everything is re-proven.
// Then the course is stitched (pads, flags, coins, route, needs, par) and written to levels/jungle-courses.js, with the
// Jungle hub (a door per course) in levels/jungle-room.js. Both GENERATED: edit recipes, not them.
// Ship as any course: node tools/check.mjs j1 j2 … --write-tapes (0 errors, 0 warnings), node qa/parkour.js.
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { KINDS } from './sections.mjs';
import { stitch, mini } from './stitch.mjs';
import { RECIPES } from './recipes.mjs';
import { kidTest } from '../kid.mjs';
import { compile } from '../../core/World.js';
import { route, flagTarget, coinTarget } from '../../core/Solver.js';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..');
const CACHE = join(HERE, 'proofs.json');
const args = process.argv.slice(2), flags = new Set(args.filter(a => a.startsWith('--'))), names = args.filter(a => !a.startsWith('--') && !['--scan'].includes(a));
const DRY = flags.has('--dry'), FRESH = flags.has('--fresh');

// Tiers: bands of the typical-kid score (0.6 × skilled + 0.4 × careless) for one section.
export const TIERS = { 1: [0.72, 1.01], 2: [0.6, 0.78], 3: [0.5, 0.66], 4: [0.4, 0.56], 5: [0.28, 0.46] };
const N = 120, SEED = 4242;
const score = k => 0.6 * k.s + 0.4 * k.c;

const engine = createHash('sha1').update(['core/World.js', 'core/Rules.js', 'core/Solver.js', 'tools/kid.mjs', 'tools/rope/stitch.mjs'].map(f => readFileSync(join(ROOT, f), 'utf8')).join('\0')).digest('hex').slice(0, 12);
let cache = { engine, kid: {}, proof: {} };
if (!FRESH && existsSync(CACHE)) { const c = JSON.parse(readFileSync(CACHE, 'utf8')); if (c.engine === engine) cache = c; else console.log(`(the engine changed since the last build: every section is re-proven)`); }
// Saving merges with what's on disk, so builds of different recipes can run side by side.
const saveCache = (prune = false) => {
    if (!prune && existsSync(CACHE)) { try { const d = JSON.parse(readFileSync(CACHE, 'utf8')); if (d.engine === engine) for (const t of ['kid', 'proof']) cache[t] = { ...d[t], ...cache[t] }; } catch (e) {} }
    writeFileSync(CACHE, JSON.stringify(cache, null, 0).replace(/},"/g, '},\n"') + '\n');
};

// One section's geometry (no coin): kid rates.
// keyed by the section's actual geometry too: change a kind's build() and its old proofs no longer match
const geoKey = (kind, knob, params) => { const lv = mini({ kind, knob, params }); return `${kind}|${knob}|${JSON.stringify(params || {})}|${createHash('sha1').update(JSON.stringify([lv.map, lv.devices])).digest('hex').slice(0, 10)}`; };
const used = new Set();
function kidOf(kind, knob, params) {
    const key = geoKey(kind, knob, params); used.add(key);
    if (!cache.kid[key]) {
        const lv = mini({ kind, knob, params });
        const s = kidTest(lv, { N, style: 'skilled', seed: SEED, legs: [0] })[0], c = kidTest(lv, { N, style: 'careless', seed: SEED + 1, legs: [0] })[0];
        cache.kid[key] = { s: +s.rate.toFixed(3), c: +c.rate.toFixed(3), why: s.fails[0]?.[0] || c.fails[0]?.[0] || '' };
    }
    return cache.kid[key];
}
// The solver proof (reach the landing pad; the coin; each core part needed).
function proofOf(kind, knob, params, coin) {
    // (the coin's spot is in the key too: move a coin and its old proof doesn't count)
    const key = `${geoKey(kind, knob, params)}|${coin ? JSON.stringify(mini({ kind, knob, params, coin }).devices.find(d => d.type === 'coin')) : ''}`; used.add(key);
    if (cache.proof[key]) return cache.proof[key];
    const lv = mini({ kind, knob, params, coin });
    const L = compile(lv).L, end = L.dev.flag.findIndex(f => f.id === 'end');
    const goal = route(lv, [flagTarget(L, end)], { maxStates: 150000 });
    const out = { found: goal.found, sec: goal.found ? +(goal.frames / 60).toFixed(2) : null, needs: {} };
    if (goal.found && coin) { const a = route(lv, [coinTarget(L, 0), flagTarget(L, end)], { maxStates: 150000 }); out.coin = a.found; out.coinSec = a.found ? +(a.frames / 60).toFixed(2) : null; }
    if (goal.found) for (const id of lv.needs) {
        const without = { ...lv, devices: lv.devices.filter(d => d.id !== id) };
        const LW = compile(without).L;
        const r = route(without, [flagTarget(LW, LW.dev.flag.findIndex(f => f.id === 'end'))], { maxStates: 40000 });
        out.needs[id.slice(1)] = r.found ? 'skippable' : r.capped ? 'undecided' : 'needed';
    }
    return (cache.proof[key] = out);
}

/** Pick the knob value for one recipe section; returns { knob, kid, proof, problems }. */
function resolve(sec, where) {
    const K = KINDS[sec.kind];
    if (!K) throw new Error(`${where}: no section kind '${sec.kind}' (have: ${Object.keys(KINDS).join(', ')})`);
    const problems = [];
    let candidates, bandMiss = false;
    if (sec.knob != null) candidates = [sec.knob];
    else {
        const [lo, hi] = TIERS[sec.tier ?? 2], mid = (lo + hi) / 2;
        // every value whose score is in the band, nearest the middle first; then (if none) the nearest miss
        const scored = K.knob.values.map(v => ({ v, sc: score(kidOf(sec.kind, v, sec.params)) }));
        const inBand = scored.filter(x => x.sc >= lo && x.sc <= hi).sort((a, b) => Math.abs(a.sc - mid) - Math.abs(b.sc - mid));
        candidates = inBand.map(x => x.v);
        if (!candidates.length) {
            const near = scored.sort((a, b) => Math.min(Math.abs(a.sc - lo), Math.abs(a.sc - hi)) - Math.min(Math.abs(b.sc - lo), Math.abs(b.sc - hi)))[0];
            problems.push(`no ${K.knob.name} puts it in tier ${sec.tier} (${lo}–${Math.min(1, hi)}); nearest: ${K.knob.name} ${near.v} scores ${near.sc.toFixed(2)} (scores: ${scored.sort((a, b) => K.knob.values.indexOf(a.v) - K.knob.values.indexOf(b.v)).map(x => `${x.v}→${x.sc.toFixed(2)}`).join(' ')})`);
            candidates = [near.v]; bandMiss = true;
        }
    }
    for (const knob of candidates) {
        const proof = proofOf(sec.kind, knob, sec.params, sec.coin);
        const bad = [];
        if (!proof.found) bad.push('the solver can\'t reach the landing pad');
        if (sec.coin && proof.found && !proof.coin) bad.push('the coin can\'t be reached');
        for (const [id, v] of Object.entries(proof.needs)) if (v === 'skippable') bad.push(`'${id}' can be skipped`);
        if (!bad.length) return { knob, kid: kidOf(sec.kind, knob, sec.params), proof, problems, bandMiss };
        problems.push(`${K.knob.name} ${knob}: ${bad.join(', ')}`);
    }
    return { knob: candidates[0], kid: kidOf(sec.kind, candidates[0], sec.params), proof: null, problems, bandMiss };
}

// --scan: one kind's table.
if (flags.has('--scan')) {
    const kind = args[args.indexOf('--scan') + 1];
    const K = KINDS[kind]; if (!K) { console.log(`kinds: ${Object.keys(KINDS).join(', ')}`); process.exit(1); }
    for (const v of K.knob.values) { const k = kidOf(kind, v, {}); const tier = Object.entries(TIERS).filter(([, [lo, hi]]) => score(k) >= lo && score(k) <= hi).map(([t]) => t).join('/') || '-'; console.log(`${kind} ${K.knob.name} ${String(v).padStart(5)}  skilled ${(k.s * 100).toFixed(0).padStart(3)}%  careless ${(k.c * 100).toFixed(0).padStart(3)}%  score ${score(k).toFixed(2)}  tier ${tier}  ${k.why}`); }
    saveCache(); process.exit(0);
}

// ---- build the recipes
const pick = names.length ? RECIPES.filter(r => names.includes(r.id)) : RECIPES;
if (names.length && pick.length !== names.length) { console.log(`no recipe for: ${names.filter(n => !RECIPES.some(r => r.id === n)).join(' ')}`); process.exit(1); }
// Pass 1, the quick tier scan (seconds, kid tests only, cached): every section's tier against its kind's kid scores and
// every recipe's coin count, for all the recipes at once. Any miss stops the build here, before the slow proofs, so one
// run lists every recipe fix instead of one proof-length rerun per miss.
{
    const miss = [];
    for (const r of pick) {
        const coins = r.sections.filter(s => s.coin).length;
        if (coins !== 3) miss.push(`${r.id}: a course has exactly 3 coins (this recipe asks for ${coins})`);
        r.sections.forEach((sec, i) => {
            const K = KINDS[sec.kind], at = `${r.id} ${'ABCDEFGHIJKLMNOP'[i]} ${sec.kind}`;
            if (!K) { miss.push(`${at}: no such kind (have: ${Object.keys(KINDS).join(', ')})`); return; }
            if (sec.knob != null) return;
            const [lo, hi] = TIERS[sec.tier ?? 2];
            const sc = K.knob.values.map(v => ({ v, sc: score(kidOf(sec.kind, v, sec.params)) }));
            if (sc.some(x => x.sc >= lo && x.sc <= hi)) return;
            const fits = Object.keys(TIERS).filter(t => sc.some(x => x.sc >= TIERS[t][0] && x.sc <= TIERS[t][1]));
            miss.push(`${at} tier ${sec.tier ?? 2}: no ${K.knob.name} fits (${sc.map(x => `${x.v}→${x.sc.toFixed(2)}`).join(' ')}); this kind can do tier ${fits.join('/') || 'none'}`);
        });
    }
    saveCache();
    if (miss.length) { console.log(`Quick tier scan: ${miss.length} to fix before any proof runs\n  ${miss.join('\n  ')}`); process.exit(1); }
    console.log(`Quick tier scan: every section of ${pick.map(r => r.id).join(' ')} fits its tier; proving…`);
}
const t0 = Date.now();
let failed = 0;
const built = {};
for (const r of pick) {
    const parts = [], lines = [];
    let goal = 1.5, all = 1.5, legS = 1, legC = 1, runS = 1, runC = 1;
    const legs = [];
    r.sections.forEach((sec, i) => {
        const res = resolve(sec, `${r.id} section ${i + 1}`);
        parts.push({ kind: sec.kind, knob: res.knob, params: sec.params, coin: !!sec.coin, flag: sec.flag, sign: sec.sign });
        if (res.proof) { goal += res.proof.sec; all += sec.coin ? res.proof.coinSec : res.proof.sec; }
        if (i > 0 && sec.flag !== false) { legs.push([legS, legC]); legS = 1; legC = 1; }
        legS *= res.kid.s; legC *= res.kid.c; runS *= res.kid.s; runC *= res.kid.c;
        const und = res.proof ? Object.entries(res.proof.needs).filter(([, v]) => v === 'undecided').map(([id]) => id) : [];
        lines.push(`  ${'ABCDEFGHIJKLMNOP'[i]} ${sec.kind.padEnd(7)} ${KINDS[sec.kind].knob.name} ${String(res.knob).padEnd(5)} skilled ${(res.kid.s * 100).toFixed(0).padStart(3)}% careless ${(res.kid.c * 100).toFixed(0).padStart(3)}%${sec.coin ? ' · coin' : ''}${res.proof ? ` · ${res.proof.sec}s` : ''}${und.length ? ` · needs undecided: ${und.join(' ')}` : ''}${res.problems.length ? `\n      ${!res.proof || res.bandMiss ? 'FAIL' : '(tried)'} ${res.problems.join('; ')}` : ''}`);
        if (!res.proof || res.bandMiss) failed++;
    });
    legs.push([legS, legC]);
    const coins = r.sections.filter(s => s.coin).length;
    if (coins !== 3) { lines.push(`  FAIL a course has exactly 3 coins (this recipe asks for ${coins})`); failed++; }
    const par = r.par ?? Math.ceil(Math.max(goal, all) * 1.5);
    const lv = stitch(parts, { id: r.id, order: r.order, after: r.after, name: r.name, theme: r.theme || 'jungle', icon: r.icon, brief: r.brief, par: { seconds: par } });
    built[r.id] = { r, lv, runS, runC, legs };
    const bad = lines.some(l => l.includes('FAIL'));
    console.log(`${bad ? '✗' : '✓'} ${r.id} ${r.name.padEnd(18)} ${parts.length} sections · par ${par}s (route ≈ ${goal.toFixed(1)}s, ★★★ ≈ ${all.toFixed(1)}s) · whole run: skilled ${(runS * 100).toFixed(0)}% careless ${(runC * 100).toFixed(1)}%`);
    console.log(lines.join('\n'));
    saveCache();
}
// a full build keeps only what the recipes use now (the cache doesn't grow forever)
if (!names.length) { for (const t of ['kid', 'proof']) for (const k of Object.keys(cache[t])) if (!used.has(k)) delete cache[t][k]; saveCache(true); }
console.log(`\n${pick.length} recipes · ${failed} problems · ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (failed) { console.log('Nothing written: fix the FAIL lines (another tier, kind or knob) and run it again.'); process.exit(1); }
if (DRY) process.exit(0);

// ---- write levels/jungle-courses.js (every recipe: the ones built now + the last build of the rest) and the hub
const OUT = join(ROOT, 'levels', 'jungle-courses.js');
let prev = {};
if (existsSync(OUT)) { const m = await import(`${OUT}?${Date.now()}`); for (const c of m.JUNGLE_COURSES) prev[c.id] = c; }
const courses = RECIPES.map(r => built[r.id]?.lv || prev[r.id]).filter(Boolean);
const lit = v => typeof v === 'string' ? `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : Array.isArray(v) ? `[${v.map(lit).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${/^[a-z_]\w*$/i.test(k) ? k : `'${k}'`}: ${lit(x)}`).join(', ')} }` : String(v);
const pct = x => `${(x * 100).toFixed(0)}%`;
let js = `// GENERATED by tools/rope/build.mjs from tools/rope/recipes.mjs. Don't edit: change the recipe and run\n//   node tools/rope/build.mjs <id>   then   node tools/check.mjs <id> --write-tapes\n// The Jungle's rope courses (behind the Jungle door in the Swing Room), each stitched from proven sections.\n`;
js += `export const JUNGLE_COURSES = [\n`;
for (const c of courses) {
    const b = built[c.id];
    const head = b ? [`${c.id.toUpperCase()} · ${c.name}: whole run ≈ skilled ${pct(b.runS)}, careless ${pct(b.runC)} (estimated from the sections alone; node tools/kid.mjs ${c.id} measures the course)`, ...c._about.map(a => `  ${a.letter}  ${a.text} (${a.knob}${a.coin ? ', coin' : ''})`)] : (c._head || []);
    const { _about, _head, ...lv } = c;
    js += `    // ${head.join('\n    // ')}\n    {\n`;
    for (const [k, v] of Object.entries(lv)) {
        if (k === 'map') js += `        map: [\n${v.map(row => `            '${row}',`).join('\n')}\n        ],\n`;
        else if (k === 'devices') js += `        devices: [\n${v.map(d => `            ${lit(d)},`).join('\n')}\n        ],\n`;
        else js += `        ${k}: ${lit(v)},\n`;
    }
    js += `        _head: ${lit(head)},\n    },\n`;
}
js += `];\n`;
writeFileSync(OUT, js);
// The hub: one floor, the way back (to the Swing Room) at the left, a door per course every 6 tiles.
const W = Math.max(40, 14 + courses.length * 6 + 10);
const row = ch => '#' + ch.repeat(W - 2) + '#';
const hub = {
    id: 'jungle', kind: 'hub', order: 120, name: 'The Jungle', theme: 'jungle',
    brief: 'Rope courses. Walk to a door and press ▲.',
    map: [row('#'), ...Array.from({ length: 8 }, () => row('.')), '#..S' + '.'.repeat(W - 5) + '#', row('#'), row('#')],
    devices: [
        { type: 'sign', x: W / 2, y: 3.2, text: 'THE JUNGLE · ROPE COURSES', big: true },
        { type: 'portal', id: 'door-back', x: 1, y: 9, to: 'back' },
        ...courses.map((c, i) => ({ type: 'portal', id: `door-${c.id}`, x: 8 + i * 6, y: 9, to: c.id })),
        { type: 'vine', id: 'play-vine', x: W - 5.5, y: 1.5, len: 6 },
    ],
};
writeFileSync(join(ROOT, 'levels', 'jungle-room.js'), `// GENERATED by tools/rope/build.mjs (a door per recipe). The Jungle: the rope-course hub, through the Jungle door in\n// the Swing Room. Its green door and ✕ go back out to that door. kind 'hub': every door reachable.\nexport default {\n${Object.entries(hub).map(([k, v]) => k === 'map' ? `    map: [\n${v.map(r => `        '${r}',`).join('\n')}\n    ],` : k === 'devices' ? `    devices: [\n${v.map(d => `        ${lit(d)},`).join('\n')}\n    ],` : `    ${k}: ${lit(v)},`).join('\n')}\n};\n`);
console.log(`wrote levels/jungle-courses.js (${courses.length} courses) and levels/jungle-room.js`);
