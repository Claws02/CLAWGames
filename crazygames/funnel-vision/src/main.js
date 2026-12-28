// ============================================================
// FUNNEL VISION: the game loop, input, saves and which screen is up.
//   mode: 'garage' | 'play' | 'paused' | 'end' (chase over, about to show the result) | 'result'
// The simulation runs in fixed 1/60 s steps, so it plays the same at 60, 144 or 165 Hz.
// ============================================================
import { REGIONS } from './data.js';
import { DT, createRun, nearest, step } from './sim.js';
import { buy, buyTruck, clean, daily, dayKey, isOpen, settle, swapMission } from './career.js';
import { createView } from './view.js';
import { createUI } from './ui.js';
import * as Sound from './sound.js';
import * as Portal from './portal.js';

const KEY = 'claw.funnel-vision', $ = id => document.getElementById(id), canvas = $('c'), root = $('ui');
let sv = clean(read()), mode = 'garage', run = null, view = null, acc = 0, last = 0, today = null, lastGo = null, endAt = 0, slow = 0, raf = 0, tip = null, tips = {}, quiet = 0, peek = null, broken = false;
const touch = matchMedia('(pointer: coarse)').matches, inp = { x: 0, y: 0, probe: false }, keys = new Set(); let stick = null, probeHeld = false;

function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
let warned = false;
function save() { try { localStorage.setItem(KEY, JSON.stringify(sv)); } catch (e) { if (!warned) { warned = true; console.warn('Funnel Vision: progress cannot be saved here'); } } }
const calm = () => sv.set.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = p => { if (sv.set.haptics && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };

const ui = createUI(root, {
    click: () => Sound.play('click'),
    probe: v => { probeHeld = v; },
    pause: () => pause(), resume: () => resume(), quit: () => quit(), again: () => go(lastGo),
    garage: () => { Sound.play('click'); garage(); },
    buy: id => { if (buy(sv, id)) { Sound.play('buy'); buzz(12); save(); garage(); } else Sound.play('no'); },
    truck: id => { const had = sv.own.includes(id); if (buyTruck(sv, id)) { Sound.play(had ? 'click' : 'star'); peek = null; save(); garage(); } else Sound.play('no'); },
    peek: id => { peek = id; if (mode === 'garage') view.setTruck(id || sv.truck); },
    swap: i => { if (swapMission(sv, i)) { Sound.play('click'); save(); garage(); } else Sound.play('no'); },
    region: d => { const i = (REGIONS.findIndex(r => r.id === sv.region) + d + REGIONS.length) % REGIONS.length; lookAt = REGIONS[i].id; sv.region = lookAt; Sound.play('click'); garage(true); },
    go: () => { const r = REGIONS.find(x => x.id === sv.region); if (isOpen(sv, r)) go({ region: r.id }); else Sound.play('no'); },
    daily: () => { Sound.play('click'); today = daily(dayKey(), sv); ui.daily(today, sv, sv.daily.last === dayKey()); },
    goDaily: () => { today = daily(dayKey(), sv); go({ region: today.region.id, seed: today.seed, twist: today.twist.id, day: dayKey() }); },
    settings: () => { Sound.play('click'); ui.pause(sv, { settings: true }); },
    closeSettings: () => { Sound.play('click'); garage(); },
    set: (k, v) => { sv.set[k] = v; Sound.setVolumes(sv.set.sfx, sv.set.music); if (k === 'low') view.setQuality(v ? 'low' : 'high'); save(); },
    erase: () => { const set = sv.set; sv = clean({ set }); save(); location.reload(); },
});
let lookAt = sv.region;

// ---- screens ------------------------------------------------------------------------
function garage(newRegion) {
    const r = REGIONS.find(x => x.id === sv.region);
    if (mode !== 'garage' || newRegion || !run) {
        run = createRun({ region: r.id, levels: sv.lv, truck: sv.truck, seed: 77 }); run.lobby = true;
        for (const v of run.vort) { v.x *= 0.62; v.z *= 0.62; v.px = v.x; v.pz = v.z; }
        view.setRegion(r.id); view.cut();
    }
    mode = 'garage'; Portal.stop(); view.setTruck(peek || sv.truck);
    ui.garage(sv, { region: r.id, dailyDone: sv.daily.last === dayKey() });
}
function go(o) {
    if (!o) o = { region: 'prairie' };
    const reg = REGIONS.find(r => r.id === o.region); if (!isOpen(sv, reg)) o = { region: 'prairie' };
    lastGo = o; peek = null; const first = sv.tot.runs === 0;
    run = createRun({ region: o.region, levels: sv.lv, truck: sv.truck, seed: o.seed, twist: o.twist, first });
    view.setRegion(o.region); view.setTruck(sv.truck); view.cut();
    mode = 'play'; acc = 0; slow = 0; tips = {}; tip = null; probeHeld = false; keys.clear(); stick = null; root.style.removeProperty('--red');
    ui.chase({ touch, title: first && !go.titled }); go.titled = true; Portal.start(); Sound.unlock();
}
function pause() { if (mode !== 'play') return; mode = 'paused'; stick = null; keys.clear(); probeHeld = false; ui.stick(null); Portal.stop(); Sound.suspend(true); ui.pause(sv, {}); }
function resume() { if (mode !== 'paused') return; mode = 'play'; last = 0; Sound.suspend(false); Sound.unlock(); ui.clear(); Portal.start(); }
function quit() { Sound.suspend(false); const r = run; mode = 'result'; if (r && !r.lobby && r.t > 3) { settle(sv, r, lastGo && lastGo.day); save(); } ui.clear(); ui.endHud(); garage(); }
function finish() {
    const r = settle(sv, run, lastGo.day); save(); mode = 'result'; Portal.stop();
    ui.result(run, r, { daily: !!lastGo.day }); Sound.play(run.end === 'survived' ? 'win' : 'over'); if (r.missions.length) setTimeout(() => Sound.play('star'), 500);
    if (r.rankUp || run.end === 'survived') Portal.happy();
}

// ---- what a chase says and sounds like ------------------------------------------------
const NOTE = { barn: 'crunch', house: 'crunch', silo: 'crunch' };
function react(e) {
    view.event(e, run);
    switch (e.e) {
        case 'band': Sound.play('band', e.b); ui.pop(); break;
        case 'film': Sound.play(NOTE[e.kind] || 'film'); if (e.kind === 'cow') Sound.play('moo'); ui.feed(e.name, e.amount); ui.pop(); break;
        case 'lift': if (NOTE[e.k]) { const d = Math.hypot(e.x - run.x, e.z - run.z); if (d < 90) Sound.play('crunch'); } break;
        case 'moo': Sound.play('moo'); break;
        case 'smash': Sound.play('smash'); break;
        case 'bump': Sound.play('bump'); break;
        case 'hit': Sound.play('hit'); buzz(40); break;
        case 'throw': Sound.play('whoosh'); tips.throw = tips.throw || run.t; break;
        case 'land': if (e.danger) Sound.play('land'); break;
        case 'dodge': ui.feed('CLOSE CALL', e.amount); break;
        case 'surgeWarn': Sound.play('warn'); ui.shout('SURGE!', 'var(--hot)', 'It is about to grow', 1500); tips.surge = run.t; break;
        case 'surge': Sound.play('surge'); buzz([60, 40, 60]); break;
        case 'surgeFilmed': ui.feed('SURGE FILMED'); break;
        case 'bank': Sound.play('bank', e.amount > 500 ? 2 : 1); buzz(25); ui.shout('+' + '$' + Math.round(e.amount).toLocaleString('en-US'), 'var(--up)', e.last ? 'Storm over, footage safe' : 'Uploaded', 1200); break;
        case 'probe': Sound.play('probe'); tips.probed = true; break;
        case 'probeIn': Sound.play('probeIn'); buzz(30); ui.shout('PROBE IN!', 'var(--gold)', '+$' + Math.round(e.amount).toLocaleString('en-US'), 1300); break;
        case 'probeBack': ui.feed('PROBE PICKED UP'); break;
        case 'wrecked': ui.shout('NO ENGINE', 'var(--bad)', 'Here it comes', 1400); break;
        case 'toss': Sound.play('toss'); buzz([80, 40, 120]); slow = 0.7; ui.say(null); if (e.lost > 1) ui.shout('-$' + Math.round(e.lost).toLocaleString('en-US'), 'var(--bad)', 'Footage lost. Memory card: +$' + Math.round(e.keep).toLocaleString('en-US'), 1900); break;
        case 'crash': Sound.play('crash'); buzz(120); break;
        case 'landed': ui.shout(Math.round(e.dist) + ' M', 'var(--text)', 'Air time +$' + Math.round(e.amount).toLocaleString('en-US'), 1800); break;
        case 'over': mode = 'end'; endAt = performance.now() + (e.how === 'survived' ? 1400 : 1300); if (e.how === 'survived') ui.shout('STORM OVER', 'var(--up)', 'You outlasted it', 1500); break;
    }
}
// Tips appear when they matter, in the first chases only.
function coach() {
    if (sv.tot.runs > 2 || run.phase !== 'chase') { ui.say(null); return; }
    const S = run.stats, d = nearest(run).d, first = run.first, up = touch ? 'Drag up' : 'Hold W or ↑', down = touch ? 'drag down' : 'hold S or ↓'; let t = null;
    if (tips.throw && run.t - tips.throw < 3.2) t = [['s', 'Red mark:'], ' something is about to land there'];
    else if (first && run.band < 1 && !S.banks && run.t < 25) t = [up, ' to drive ', ['em', 'at the storm']];
    else if (first && !S.banks && run.held < 45 && run.t < 30) t = [['em', 'Closer pays more.'], ' Not too close.'];
    else if (first && !S.banks) t = d > run.st.upRadius ? [['u', 'Stay out here'], ' while it uploads'] : ['Get out past the ', ['u', 'green ring'], ` to keep the money: ${down}`];
    else if (S.banks && !S.probes && run.probesLeft && !tips.probed && run.t < 75) t = ['Drop a ', ['em', 'probe'], ` where the arrows point${touch ? '' : ': Space'}`];
    ui.say(t);
}

// ---- input ----------------------------------------------------------------------------
const MOVE = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
addEventListener('keydown', e => {
    if (MOVE[e.code] || e.code === 'Space') { if (!/^(INPUT|BUTTON)$/.test((e.target && e.target.tagName) || '') || mode === 'play') e.preventDefault(); }
    Sound.unlock(); if (e.repeat) return;
    if (mode === 'play') { if (MOVE[e.code]) keys.add(MOVE[e.code]); if (e.code === 'Space') probeHeld = true; if (e.code === 'KeyP' || e.code === 'Escape') pause(); }
    else if (mode === 'paused' && (e.code === 'KeyP' || e.code === 'Escape')) resume();
    else if (mode === 'result' && e.code === 'KeyR') go(lastGo);
});
addEventListener('keyup', e => { keys.delete(MOVE[e.code]); if (e.code === 'Space') probeHeld = false; });
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
canvas.addEventListener('pointerdown', e => { if (mode !== 'play' || stick) return; stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, r: rem() * 3.1 }; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} ui.stick(stick, stick.r * 0.8); });
canvas.addEventListener('pointermove', e => {
    if (!stick || e.pointerId !== stick.id) return;
    let dx = (e.clientX - stick.x0) / stick.r, dy = (e.clientY - stick.y0) / stick.r; const m = Math.hypot(dx, dy);
    if (m > 1) { const k = (m - 1) * stick.r; stick.x0 += dx / m * k * 0.6; stick.y0 += dy / m * k * 0.6; dx /= m; dy /= m; } // the base follows a long drag
    stick.dx = dx; stick.dy = dy; ui.stick(stick, stick.r * 0.8);
});
const drop = e => { if (stick && e.pointerId === stick.id) { stick = null; ui.stick(null); } };
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
for (const t of ['pointerup', 'touchend', 'click']) addEventListener(t, Sound.unlock, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());
let padWas = {};
function readInput() {
    let x = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), y = (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0), p = probeHeld;
    if (stick) { x = stick.dx; y = -stick.dy; }
    const g = navigator.getGamepads ? [...navigator.getGamepads()].find(q => q && q.connected && q.mapping === 'standard') : null;
    if (g) { if (Math.hypot(g.axes[0], g.axes[1]) > 0.2) { x = g.axes[0]; y = -g.axes[1]; } p = p || g.buttons[0].pressed; const st = g.buttons[9].pressed; if (st && !padWas.st) mode === 'play' ? pause() : mode === 'paused' && resume(); padWas.st = st; if (mode === 'result' && g.buttons[0].pressed && !padWas.a) go(lastGo); padWas.a = g.buttons[0].pressed; }
    inp.x = x; inp.y = y; inp.probe = p; if ((x || y) && mode === 'play') ui.untitle();
}

// ---- the loop ---------------------------------------------------------------------------
let slowFrames = 0, frames = 0, dprCap = 2;
function size() { const w = innerWidth, h = innerHeight; view.resize(Math.max(1, w), Math.max(1, h), Math.min(devicePixelRatio || 1, dprCap)); }
// If frames run long, give up sharpness first, then grass, then shadows.
function watch(dt) {
    if (mode !== 'play' || sv.set.low) return;
    frames++; if (dt > 0.024) slowFrames++;
    if (frames < 150) return;
    if (slowFrames > 75) { if (dprCap > 1.5 && devicePixelRatio > 1.5) dprCap = 1.5; else if (dprCap > 1 && devicePixelRatio > 1) dprCap = 1; else if (view.quality === 'high') view.setQuality('mid'); else if (view.quality === 'mid') view.setQuality('low'); size(); }
    frames = slowFrames = 0;
}
function frame(now) {
    raf = requestAnimationFrame(frame);
    let dt = last ? (now - last) / 1000 : DT; last = now; if (dt > 0.25) dt = 0.25;
    watch(dt); readInput();
    let sp = 1; if (slow > 0) { slow -= dt; sp = 0.35; }
    if (mode === 'play') {
        acc += dt * sp; let n = 0;
        while (acc >= DT && n++ < 6 && mode === 'play') { acc -= DT; step(run, inp); for (const e of run.events) react(e); }
        if (n > 6) acc = 0;
        if (mode === 'play') coach();
    } else if (mode === 'end') { acc = DT; if (now > endAt) finish(); }
    else if (mode === 'garage' && run) { acc += dt; while (acc >= DT) { acc -= DT; for (const v of run.vort) { v.px = v.x; v.pz = v.z; } } }
    const seen = mode === 'paused' ? 0 : dt * sp, port = innerWidth < innerHeight;
    const out = view.frame(run, Math.min(1, acc / DT), seen, { calm: calm(), lobby: mode === 'garage' ? { x: port ? 0 : 1.05, y: port ? 1.74 : innerHeight < 420 ? 0.5 : 0.12, d: port ? 12.5 : 9.6 } : null });
    if (out && out.thunder && mode !== 'garage' && mode !== 'paused') Sound.play('thunder', out.thunder);
    if (mode === 'play' || mode === 'end') { ui.update(run, view.project(run.x, run.y + 1.4, run.z)); const red = run.surgeWarn > 0 ? 0.75 : run.hp < run.st.hp * 0.3 && run.phase === 'chase' ? 0.5 : 0; if (red !== quiet) { quiet = red; $('vig').style.setProperty('--red', red); } }
    else if (quiet) { quiet = 0; $('vig').style.setProperty('--red', 0); }
    const near = nearest(run), drv = mode === 'play' && run.phase === 'chase';
    Sound.mix({ active: mode === 'play' || mode === 'end', d: near.d, surge: run.surge, drive: drv, v: Math.hypot(run.vx, run.vz), gas: Math.min(1, Math.hypot(inp.x, inp.y)), band: run.band }, dt);
}

// ---- start --------------------------------------------------------------------------------
const stopAll = (title, text) => { if (broken) return; broken = true; cancelAnimationFrame(raf); Sound.suspend(true); ui.endHud(); ui.note(title, text, 'RELOAD', () => location.reload()); };
addEventListener('error', e => { if (e.message && !/ResizeObserver/.test(e.message)) stopAll('SOMETHING BROKE', 'Your progress is saved.'); });
addEventListener('unhandledrejection', e => { e.preventDefault(); console.warn('Funnel Vision:', e.reason); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stopAll('THE PICTURE STOPPED', 'Your device reset the graphics. Your progress is saved.'); });
const hidden = () => { if (document.hidden) { if (mode === 'play') pause(); else Sound.suspend(true); } else { last = 0; if (mode !== 'paused') Sound.suspend(false); } };
document.addEventListener('visibilitychange', hidden); addEventListener('pagehide', () => { if (mode === 'play') pause(); save(); }); addEventListener('blur', () => { keys.clear(); probeHeld = false; });
function boot() {
    try { view = createView(canvas, { quality: sv.set.low ? 'low' : 'high' }); }
    catch (e) { ui.note('NO 3D HERE', 'This browser has 3D graphics (WebGL) switched off, and the storm needs it.', null); return; }
    if (sv.set.low) view.setQuality('low');
    addEventListener('resize', size); size(); Sound.setVolumes(sv.set.sfx, sv.set.music); Portal.init(m => Sound.setMuted(m));
    if (sv.tot.runs === 0) go({ region: 'prairie' }); else garage(true);
    raf = requestAnimationFrame(frame);
}
boot();
if (/[?&]test\b/.test(location.search)) window.__fv = { get run() { return run; }, get mode() { return mode; }, get sv() { return sv; }, inp, view, ui, go, garage, fast: (sec, f) => { for (let i = 0; i < sec / DT && mode === 'play'; i++) { step(run, f ? f(run) : inp); for (const e of run.events) react(e); } } };
