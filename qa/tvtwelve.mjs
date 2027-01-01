// qa/tvtwelve.mjs: the eight arena games that seat twelve on a TV (claw-core's big room), played whole by bots with
// no browser: a made-up clock, jsdom for the page, real three.js with nothing drawn. For each game and room size:
//   1. Everybody starts on their own spot, clear of the others, and on the TV's picture between the score strips.
//   2. A drag (or tap) in each player's zone moves that player and nobody else.
//   3. A game of bots ends by itself, inside the watchdog, with a standing for every player.
//      On a TV the winner's close-up is the right way up, whichever side they started on.
//      And the FINAL SCORE after it: at twelve one upright table, every name, in finishing order.
//   4. The same on one shared phone at 2, 3 and 4, which none of this should touch.
// Pictures and real touch relays are qa/tvsweep.js's job (12 phones, a real browser).
// Run: node qa/tvtwelve.mjs [game,game]      Needs jsdom (not a repo dependency): npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, '');
const dom = new JSDOM(html, { url: 'https://claws02.github.io/CLAWGames/', pretendToBeVisual: false });
const w = dom.window;
// Some jsdom versions have no PointerEvent: a mouse event with an id does.
w.PointerEvent ||= class extends w.MouseEvent { constructor(t, o = {}) { super(t, o); Object.defineProperty(this, 'pointerId', { value: o.pointerId || 0 }); } };
const TV = { w: 1280, h: 720 }, PHONE = { w: 412, h: 892 };
let view = TV;
for (const [k, v] of Object.entries({ clientWidth: () => view.w, clientHeight: () => view.h, offsetWidth: () => view.w, offsetHeight: () => view.h }))
    Object.defineProperty(w.HTMLElement.prototype, k, { get: v, configurable: true });
// A name tag is as big as its lettering (StageKit's nameTags asks, to keep names apart and on the picture).
for (const [k, v] of Object.entries({ offsetWidth: (e, px) => e.firstChild.textContent.length * px * 0.5 + px * 0.84, offsetHeight: (e, px) => px * 1.25 })) {
    const all = Object.getOwnPropertyDescriptor(w.HTMLElement.prototype, k).get;
    Object.defineProperty(w.HTMLElement.prototype, k, { get() { return this.dataset.tag !== undefined ? v(this, parseFloat(this.style.fontSize) || 16) : all.call(this); }, configurable: true });
}
// Elements placed in px (Light Cycles' zones) are where their style says; everything else is the whole screen.
w.HTMLElement.prototype.getBoundingClientRect = function () {
    const n = k => (/px$/.test(this.style[k]) ? parseFloat(this.style[k]) : null);
    const own = n('width') !== null && n('left') !== null && n('top') !== null;
    const r = own ? { left: n('left'), top: n('top'), width: n('width'), height: n('height') } : { left: 0, top: 0, width: view.w, height: view.h };
    return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height };
};
const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: noop }) : noop), set: (t, k, v) => { t[k] = v; return true; } });
w.HTMLCanvasElement.prototype.getContext = () => ctx2d;

// The clock: ours to push on. Frames and timers run in order.
let now = 1000, ids = 1, frames = [], timers = [];
const raf = f => { frames.push([ids, f]); return ids++; }, caf = id => { frames = frames.filter(f => f[0] !== id); };
const st = (f, ms = 0) => { timers.push({ id: ids, at: now + ms, f }); return ids++; }, ct = id => { timers = timers.filter(t => t.id !== id); };
const realST = globalThis.setTimeout;
const errors = [];
const guard = f => { try { f(); } catch (e) { errors.push(e.stack?.split('\n').slice(0, 3).join(' ') || String(e)); } };
function step(ms) {
    now += ms;
    const due = timers.filter(t => t.at <= now); timers = timers.filter(t => t.at > now); due.forEach(t => guard(t.f));
    const q = frames; frames = []; q.forEach(([, f]) => guard(() => f(now)));
}
performance.now = () => now;
Object.assign(w, { requestAnimationFrame: raf, cancelAnimationFrame: caf, setTimeout: st, clearTimeout: ct });
Object.assign(globalThis, { window: w, document: w.document, localStorage: w.localStorage, MutationObserver: w.MutationObserver, HTMLElement: w.HTMLElement,
    getComputedStyle: w.getComputedStyle, requestAnimationFrame: raf, cancelAnimationFrame: caf, PointerEvent: w.PointerEvent });
try { Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true }); } catch (e) {}
const err0 = console.error; console.error = (...a) => { errors.push(a.map(x => x?.stack?.split('\n').slice(0, 4).join(' ') || String(x)).join(' ')); };

// three.js as the page has it, with a renderer that draws nothing.
const T = {}; new Function('exports', 'module', 'define', fs.readFileSync(new URL('vendor/three.min.js', root), 'utf8') + ';')(T, { exports: T }, undefined);
globalThis.THREE = w.THREE = Object.keys(T).length ? T : w.THREE;
THREE.WebGLRenderer = function () { return { domElement: document.createElement('canvas'), shadowMap: {}, setPixelRatio: noop, setSize: noop, render: noop, dispose: noop, forceContextLoss: noop, setScissorTest: noop, setViewport: noop, setScissor: noop }; };

const M = await import('../src/claw-core/minigames/MinigameManager.js');
const L = await import('../src/claw-core/config/MinigameLayout.js');
const { MG_WATCHDOG_MS } = await import('../src/claw-core/config/MinigameRegistry.js');
const { state, setPlayerCount } = await import('../src/AppHost.js');
const { NET_COLORS } = await import('../src/arcade/Looks.js').catch(() => ({}));
globalThis.setTimeout = st; globalThis.clearTimeout = ct;

const GAMES = {
    coinrush: { file: 'CoinRush', pos: s => s.pos, apart: 1.5, does: 'drag' },
    turfwar: { file: 'TurfWar', pos: s => s.pos, apart: 1.5, does: 'drag' },
    skyfall: { file: 'SkyFall', pos: s => s.pos, apart: 1.5, does: 'drag' },
    sweeper: { file: 'Sweeper', pos: null, does: 'tap', acted: s => s.figs.map(f => f.air) },
    lightcycles: { file: 'LightCycles', pos: s => s.pos, apart: 3, does: 'turn', acted: (s, a) => s.dir.map((d, i) => d !== a.dir[i]) },
    redlight: { file: 'RedLightGreenLight', pos: s => s.runners.map(r => [r.x, r.z]), apart: 1, does: 'hold', acted: s => s.runners.map(r => r.v > 0) },
    rooftop: { file: 'RooftopRun', pos: null, does: 'swipe', acted: s => s.ground.map(g => !g) },
    tag: { file: 'TagYoureIt', pos: s => s.figs.map(f => [f.x, f.z]), apart: 1, does: 'drag' },
    bumpercars: { file: 'BumperCars', pos: s => s.cars.map(c => [c.x, c.z]), apart: 1.7, does: 'drag', steps: 30 },
    musicalchairs: { file: 'MusicalChairs', pos: s => s.walkers.slice(0, s.n).map(c => [c.x, c.z]), apart: 0.9, does: 'none' },
    snowball: { file: 'SnowballFight', pos: s => s.figs.map(f => [f.x, f.z]), apart: 1.5, does: 'drag', across: true },
    lilypad: { file: 'LilyPad', pos: s => s.pad.map(p => [s.pads[p].x, s.pads[p].z]), apart: 2, does: 'hop', acted: s => s.hopping },
};
const only = (process.argv[2] || '').split(',').filter(Boolean);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; return c; };

const mods = {};
for (const [k, g] of Object.entries(GAMES)) mods[k] = await import(`../src/claw-core/minigames/${g.file}.js`);

/** Put a game up for n seats; bots or people. */
let result, cam = null;
function begin(type, n, { bots = true, screen = true } = {}) {
    view = screen ? TV : type === 'rooftop' ? { w: PHONE.h, h: PHONE.w } : PHONE; result = null; errors.length = 0; frames = []; timers = [];
    L.setScreen(screen); setPlayerCount(n, 12);
    mods[type]._debugForceMap?.('backyard');   // (the playground's roundabout carries whoever stands on it)
    M.triggerStandalone(type, false, n, { bots: Array.from({ length: n }, () => bots), onComplete: noop });
    const names = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu'];
    for (let i = 0; i < n; i++) { const p = state.players[i]; p.name = names[i]; const c = NET_COLORS?.[i]; if (c) { p.hex = c; p.color = parseInt(c.slice(1), 16); } }
    frames = []; timers = [];
    state.mgActive = true;
    const R0 = THREE.PerspectiveCamera;
    THREE.PerspectiveCamera = function (...a) { cam = new R0(...a); return cam; };
    mods[type].start(false, (winner, pay, standings) => { result = { winner, pay, standings, at: now }; }, 0.55);
    THREE.PerspectiveCamera = R0;
}
const end = () => { try { M.forceEndMinigame(); } catch (e) {} state.mgActive = false; frames = []; timers = []; document.querySelectorAll('#minigame-layer > div').forEach(e => { if (e.style.zIndex === '5' || e.style.background) e.remove(); }); };
const dbg = type => mods[type]._debugState();
function until(f, ms) { const t0 = now; while (now - t0 < ms) { if (f()) return true; step(1000 / 60); } return f(); }

/** A gesture in seat s's zone, sized as a phone's pad would send it (a fifth of the pad). */
function gesture(type, s, n, how) {
    const layer = document.getElementById('minigame-layer');
    const side = type === 'rooftop';
    const z = side ? { x: view.w * (n - 1 - s) / n, y: 0, w: view.w / n, h: view.h } : L.zonesFor(n, view.w, view.h)[s].rect;
    const padH = Math.min(z.h, z.w * 2), cx = z.x + z.w / 2, cy = z.y + z.h / 2;
    let el = layer.querySelector('canvas')?.parentElement || layer;   // the stage's frame
    if (type === 'lightcycles') el = [...layer.querySelectorAll('div')].find(d => d.style.left === z.x + 'px' && d.style.top === z.y + 'px' && d.style.width === z.w + 'px');
    const fire = (t, x, y) => el.dispatchEvent(new w.PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 100 + s, clientX: x, clientY: y }));
    const d = padH * 0.12;
    fire('pointerdown', cx, cy);
    return { move: (dx, dy) => fire('pointermove', cx + dx * d, cy + dy * d), up: (dx = 0, dy = 0) => fire('pointerup', cx + dx * d, cy + dy * d) };
}

// The FINAL SCORE screen, on a TV and on a phone.
if (!only.length || only.includes('final')) {
    const F = await import('../src/claw-core/minigames/FinalScore.js');
    const names = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu'];
    const layer = document.getElementById('minigame-layer');
    const show = (n, screen) => {
        L.setScreen(screen);
        const values = names.slice(0, n).map((_, i) => (i * 5) % 12);
        F.showFinalScore({ layer, slots: values.map((_, i) => i), names, hues: NET_COLORS || [], winnerId: values.indexOf(Math.max(...values)), rep: F.normalise(values, { unit: 'coins', one: 'coin' }), standings: values }, noop);
        const scr = layer.querySelector('.mg-final-screen'), out = { panels: scr.querySelectorAll('.mg-sc-panel').length, top: scr.querySelectorAll('.mg-sc-top').length, rows: [...scr.querySelectorAll('.mg-sc-table .mg-sc-card')].map(e => e.textContent), text: scr.textContent };
        scr.remove(); return out;
    };
    const t = show(12, true), nums = t.rows.map(x => +/(\d+)coins?$/.exec(x)?.[1]);
    ok(t.panels === 1 && !t.top && t.rows.length === 12 && names.every(x => t.text.includes(x)), `final score x12: one upright table with all ${t.rows.length} names`);
    ok(nums.every((v, i) => !i || v <= nums[i - 1]) && t.rows[0].startsWith('1'), `final score x12: in finishing order (${nums.join()})`);
    const four = show(4, true), two = show(2, false);
    ok(four.panels === 1 && !four.top && !four.rows.length, 'final score x4 on the TV: once, upright');
    ok(two.panels === 2 && two.top === 1 && !two.rows.length, 'final score x2 on a phone: drawn for both ends, as it was');
}

for (const [type, g] of Object.entries(GAMES)) {
    if (only.length && !only.includes(type)) continue;
    for (const [n, screen] of [[2, 0], [3, 0], [4, 0], [2, 1], [4, 1], [5, 1], [8, 1], [12, 1]]) {
        const tag = `${type} x${n}${screen ? '' : ' on a phone'}`;
        // 1 and 2: people, at the start of play.
        begin(type, n, { bots: false, screen: !!screen });
        ok(until(() => dbg(type).phase === 'play', 20000), `${tag}: play begins`);
        if (g.pos) {
            const p = g.pos(dbg(type)); let min = 99;
            p.forEach((a, i) => p.forEach((b, j) => { if (j > i) min = Math.min(min, Math.hypot(a[0] - b[0], a[1] - b[1])); }));
            ok(p.length === n && min >= g.apart, `${tag}: ${n} starts, ${min.toFixed(1)} apart at the least`);
        }
        if (cam && n > 4 && type !== 'lightcycles') {
            // Every figure, feet and head, on the picture and clear of the strips.
            step(16); cam.updateMatrixWorld();
            const tags = [...document.querySelectorAll('#minigame-layer div')].filter(e => /will-change/.test(e.style.cssText));
            const at = tags.map(e => /translate\(([-\d.]+)px, ?([-\d.]+)px\)/.exec(e.style.transform)).filter(Boolean).map(m => [+m[1], +m[2]]);
            ok(at.length === n && at.every(([x, y]) => x > 8 && x < TV.w - 8 && y > 46 && y < TV.h - 46), `${tag}: every name is on the picture, between the strips (x ${Math.min(...at.map(a => a[0])) | 0}-${Math.max(...at.map(a => a[0])) | 0}, y ${Math.min(...at.map(a => a[1])) | 0}-${Math.max(...at.map(a => a[1])) | 0})`);
        }
        const at0 = g.pos ? g.pos(dbg(type)) : [];
        if (type === 'sweeper') mods[type]._debugCalm(0);
        if (type === 'skyfall' || type === 'coinrush') mods[type]._debugQuiet();
        if (type === 'redlight') mods[type]._debugLight('green');
        {
            let good = g.does === 'none' ? n : 0; const bad = [];
            for (let s = 0; s < n && g.does !== 'none'; s++) {
                if (type === 'redlight') until(() => dbg(type).runners.every(r => r.v === 0), 1500);
                if (type === 'rooftop') { if (s) continue; }
                // Cars coast for seconds after a push: each one back where it stood, and still.
                if (type === 'bumpercars') at0.forEach(([x, z], i) => mods[type]._debugPlace(i, x, z));
                const a = dbg(type);
                const who = type === 'rooftop' ? Array.from({ length: n }, (_, i) => i) : [s];
                let acted;
                if (type === 'rooftop') {
                    // Everybody runs by themselves, so one swipe each at once: all jump. Then one alone.
                    const one = n - 1, h = gesture(type, one, n); h.move(0, -1); step(16); step(16); acted = g.acted(dbg(type)); h.up(0, -1);
                    if (acted[one] && acted.filter(Boolean).length === 1) good = n; else bad.push(acted.join());
                    continue;
                }
                const h = gesture(type, who[0], n);
                const up = place(type, s, n) ? -1 : 1;                   // toward the middle
                if (g.does === 'drag') { for (let k = 1; k <= (g.steps || 12); k++) { h.move(g.across ? Math.min(2, k / 6) : 0, g.across ? 0 : up * Math.min(2, k / 6)); step(16); } acted = g.pos(dbg(type)).map((p, i) => Math.hypot(p[0] - g.pos(a)[i][0], p[1] - g.pos(a)[i][1]) > 0.25); h.up(0, up * 2);
                    // Against a wall that way: sideways, then.
                    if (type === 'tag' && !acted[s]) { const b0 = g.pos(dbg(type)), h2 = gesture(type, s, n); for (let k = 1; k <= 12; k++) { h2.move(k / 6, 0); step(16); } acted = g.pos(dbg(type)).map((p, i) => Math.hypot(p[0] - b0[i][0], p[1] - b0[i][1]) > 0.25); h2.up(2, 0); } }
                else if (g.does === 'turn') {
                    // Across the way they're going: a turn, and only theirs.
                    const across = a.dir[s] % 2 === 0;
                    for (let k = 1; k <= 4; k++) h.move(across ? k / 2 : 0, across ? 0 : k / 2);
                    acted = g.acted(dbg(type), a); h.up();
                }
                else if (g.does === 'hop') { h.move(0, up); step(16); h.move(0, up * 2); step(16); h.up(0, up * 2); step(16); acted = g.acted(dbg(type)); until(() => !dbg(type).hopping.some(Boolean), 1500); mods[type]._debugRefill(); }
                else { step(16); step(16); acted = g.acted(dbg(type)); h.up(); until(() => !g.acted(dbg(type)).some(Boolean), 2000); }
                if (acted[s] && acted.filter(Boolean).length === 1) good++; else bad.push(`${s}:${acted.map(x => (x ? 1 : 0)).join('')}`);
            }
            ok(good === n, `${tag}: each player's own ${g.does} moves them alone (${good}/${n})${bad.length ? ' ' + bad.join(' ') : ''}`);
        }
        ok(!errors.length, `${tag}: no errors with people${errors.length ? ': ' + errors[0].slice(0, 400) : ''}`);
        end();
        // 3: bots, whole games.
        const secs = [], draws = []; let bad = '';
        const runs = n === 12 ? 6 : 2;
        for (let r = 0; r < runs; r++) {
            begin(type, n, { screen: !!screen });
            const t0 = now;
            until(() => !!result, 260000);
            if (!result) { bad = 'never ended'; end(); break; }
            secs.push((result.at - t0) / 1000); draws.push(result.winner);
            const s = result.standings;
            // The camera as the close-up left it: its own up, against the world's (a draw has no close-up).
            if (screen && result.winner >= 0 && type !== 'lightcycles') { cam.updateMatrixWorld(); if (cam.matrixWorld.elements[5] <= 0) bad = `the close-up of seat ${result.winner} is upside down`; }
            if (!Array.isArray(s) || s.length !== n || s.some(v => typeof v !== 'number' || Number.isNaN(v))) bad = `standings ${JSON.stringify(s)}`;
            if (result.winner >= 0 && s && s[result.winner] < Math.max(...s)) bad = `winner ${result.winner} isn't top of ${JSON.stringify(s)}`;
            if (errors.length) bad = errors[0].slice(0, 500);
            end();
        }
        ok(!bad, `${tag}: ${runs} bot games end by themselves in ${secs.map(s => s.toFixed(0)).join('/')} s, winners ${draws.join()}${bad ? ': ' + bad : ''}`);
    }
}
function place(type, s, n) { return n > 4 ? s < Math.ceil(n / 2) : n === 2 ? s === 0 : L.zonesFor(n, 1000, 1000)[s].edge === 'bottom'; }
console.error = err0;
console.log(fails ? `TVTWELVE FAIL: ${fails}` : 'TVTWELVE PASS');
process.exit(fails ? 1 : 0);
