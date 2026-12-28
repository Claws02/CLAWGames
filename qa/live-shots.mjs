// Draws the live-room games' real screens to PNGs in plain Node, with
// @napi-rs/canvas (not a dependency: install it outside the repo and point
// CANVAS at it). A look, not a pass/fail test.
//   CANVAS=/path/to/@napi-rs/canvas/index.js node qa/live-shots.mjs out/ [type]
import { createRequire } from 'module';
import fs from 'fs';
const { createCanvas, GlobalFonts } = createRequire(import.meta.url)(process.env.CANVAS || '@napi-rs/canvas');
GlobalFonts.registerFromPath(new URL('../assets/fonts/BebasNeue-Regular.woff2', import.meta.url).pathname, 'Bebas Neue');
GlobalFonts.registerFromPath(new URL('../assets/fonts/Nunito-Variable.woff2', import.meta.url).pathname, 'Nunito');
const { G } = await import('../src/games/live/paint.js');
const { frame } = await import('../src/games/live/compose.js');
const { rng } = await import('../src/games/live/util.js');
const DEFS = Object.fromEntries((await Promise.all(['FloorIsLava', 'CapturePearl', 'BlindCrew', 'SomethingFishy'].map(f => import(`../src/games/live/${f}.js`)))).map(m => [m.default.type, m.default]));
const NAMES = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Maximilian'];
const COLORS = ['#ff3b3b', '#3b8eff', '#36c24a', '#ffb800', '#8b5cf6', '#ff9f1c', '#2ec4b6', '#ff5fa2', '#a3e635', '#38bdf8', '#b45309', '#e2e8f0'];
const out = process.argv[2] || 'live-shots', only = process.argv[3];
fs.mkdirSync(out, { recursive: true });
export function shot(file, W, H, s, dpr = 1) {
    const cv = createCanvas(W * dpr, H * dpr), ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const g = new G(); g.begin(ctx, W, H, 3.3, { big: s.big, inset: s.big ? {} : { top: 47, bottom: 34 } });
    frame(g, s); fs.writeFileSync(`${out}/${file}.png`, cv.toBuffer('image/png'));
    return g;
}
const TITLES = { floorislava: 'FLOOR IS LAVA', pearlraid: 'CAPTURE THE PEARL', blindcrew: 'BLIND CREW', somethingfishy: 'SOMETHING FISHY' };
for (const def of Object.values(DEFS)) {
    if (only && def.type !== only) continue;
    const n = 12, sim = def.create({ n, seed: 21 }), r = rng(5), type = def.type;
    const state = (me, o = {}) => ({ type, title: TITLES[type], v: sim.view(me), was: null, b: sim.board(), me, names: NAMES.slice(0, n), colors: COLORS, big: me < 0, tv: true, st: 'play', ui: {}, held: null, ...o });
    const hands = t => {
        for (let s = 0; s < n; s++) {
            if (type === 'floorislava' && !sim._.P[s].out) { sim._.think(sim._.P[s], 1 / 60); }
            if (type === 'pearlraid' && t === 0) sim.away(s, true);
            if (type === 'blindcrew') { const q = sim._.boats[sim._.crewOf[s]], a = sim._.auto(q, 0), role = sim._.roleOf(s); if (role === 'wheel') sim.input(s, { k: 's', id: 'wheel', v: a.wheel }); if (role === 'engine') sim.input(s, { k: 's', id: 'gas', v: a.gas }); if (role === 'hook') sim.input(s, { k: 'h', id: 'hook', d: a.hook ? 1 : 0 }); }
            if (type === 'somethingfishy') { if (sim._.ph === 'clue' && r() < 0.01) sim.input(s, { k: 'b', id: 'said' }); if (sim._.ph === 'talk' && r() < 0.002) sim.input(s, { k: 'b', id: 'v' + (r() < 0.6 ? sim._.fish[0] : Math.floor(r() * n)) }); }
        }
    };
    let t = 0; const run = to => { while (t < to && !sim.done) { hands(t); sim.step(1 / 60); t += 1 / 60; } };
    const both = (tag, me = 0, o = {}) => { shot(`${type}-${tag}-tv`, 1280, 720, state(-1)); shot(`${type}-${tag}-phone`, 390, 844, state(me, o)); };
    shot(`${type}-0count-phone`, 390, 844, state(0, { st: 'count', count: 2.2 })); shot(`${type}-0count-tv`, 1280, 720, state(-1, { st: 'count', count: 2.2 }));
    if (type === 'floorislava') { run(13); both('1', sim._.P.findIndex(p => !p.out), { held: { ox: 90, oy: 700, x: 0.7, y: -0.5 } }); while (!sim._.P.slice(0, n).some(p => p.out && p.ghost <= 0)) run(t + 0.5); both('2ghost', sim._.P.findIndex(p => p.out)); }
    if (type === 'pearlraid') { run(9); both('1', 0, { banner: { text: 'Ann has the TIDE pearl!', left: 1 } }); let k = 0; while (!sim._.P.some(p => p.carry) && k++ < 600) run(t + 0.2); run(t + 0.8); both('2', Math.max(0, sim._.P.findIndex(p => p.carry))); }
    if (type === 'blindcrew') { run(22); shot('blindcrew-1-tv', 1280, 720, state(-1)); for (const role of ['nav', 'wheel', 'engine', 'hook']) { if (role === 'wheel') sim.input([...Array(n).keys()].find(s => sim._.roleOf(s) === 'nav' && sim._.crewOf[s] === 0), { k: 'b', id: 'left' }); shot(`blindcrew-1${role}-phone`, 390, 844, state([...Array(n).keys()].find(s => sim._.roleOf(s) === role && sim._.crewOf[s] === 0))); } const s2 = DEFS.blindcrew.create({ n: 4, seed: 3 }); const p = [0, 1, 2, 3].find(s => s2._.roleOf(s) === 'pilot'); shot('blindcrew-2pilot-phone', 390, 844, { ...state(p), v: s2.view(p), b: s2.board(), names: NAMES.slice(0, 4) }); while (!sim._.swap) run(t + 0.5); both('3swap', 0); }
    if (type === 'somethingfishy') { run(3); both('1word'); let seen = ''; for (let k = 0; k < 4000 && !sim.done; k++) { run(t + 0.1); const ph = sim._.ph; if (ph !== seen) { seen = ph; if (ph === 'clue') both('2clue', sim._.order[sim._.turn]); if (ph === 'talk') { run(t + 14); both('3talk', 1); } if (ph === 'reveal') both('4reveal', 2); if (ph === 'guess') both('5guess', sim._.fish[0]); if (ph === 'score') { both('6score', 3); break; } } } }
    shot(`${type}-9end-tv`, 1280, 720, state(-1, { st: 'end', end: sim.result().title || 'ANN WINS!', won: sim.result().won }));
}
console.log(fs.readdirSync(out).length, 'pictures in', out);
