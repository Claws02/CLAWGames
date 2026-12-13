// ============================================================
// PORTA POTTY RACER in the SOLO hub (src/arcade/SoloHub.js contract):
//   meta · mount(el) · unmount() · bestText()
//
// Garage → race → result → garage. Coins from every run go in the bank and buy
// upgrades (Sim.UPGRADES, five levels each). Reaching a stage's flag opens the
// next stage. Everything is kept on this device under Store key 'potty':
//   { coins, lv: {engine, wheels, susp, fuel, rocket}, open: n, best: {stageId: m} }
// The best distance in metres, all stages added up, is SoloStats 'potty'.
//
// QA hooks: window.__pottyAutoplay (the bot drives: the card clip and the probe),
// window.__potty { run(), save(), stop() }.
// ============================================================
// Namespaces, not named imports: a phone with an older cached module still boots.
import * as SoloStats from '../../arcade/SoloStats.js';
import * as Store from '../../arcade/Store.js';
import * as Audio from '../../claw-core/engine/AudioManager.js';
import * as Sim from './Sim.js';
import * as Draw from './Draw.js';

export const meta = {
    id: 'potty', icon: '🚽', title: 'Porta Potty Racer',
    blurb: 'A porta potty on wheels, a lot of hills and not much fuel. Hold GAS to climb, BRAKE to slow down, and lean in the air. Grab coins and fuel cans, and do not land on your roof. Spend coins on a better engine, wheels, suspension, fuel tank and a rocket, and reach the flag to open the next stage.',
};

const KEY = 'potty';
const sfx = n => { try { Audio.sfx(n); } catch (e) {} };
const haptic = p => { try { Audio.haptic?.(p); } catch (e) {} };
let _wrap = null, _save = null, _si = 0, _raf = 0, _run = null, _cv = null, _ctx = null;
let _inp = { gas: false, brake: false, rocket: false }, _keys = null, _cam = null, _fx = null, _acc = 0, _last = 0, _hud = null;

const _load = () => {
    const s = Store.load(KEY, null) || {};
    return { coins: s.coins | 0, lv: { engine: 0, wheels: 0, susp: 0, fuel: 0, rocket: 0, ...(s.lv || {}) }, open: Math.max(1, s.open | 0), best: { ...(s.best || {}) } };
};
const _store = () => Store.save(KEY, _save);
const _total = sv => Sim.STAGES.reduce((a, st) => a + Math.round(sv.best[st.id] || 0), 0);

export function bestText() {
    const s = _load();
    if (!s.coins && !Object.keys(s.best).length) return '';
    return `stage ${Math.min(s.open, Sim.STAGES.length)}/${Sim.STAGES.length} · ${s.coins} coins`;
}

const CSS = `
.pr-wrap{position:fixed;left:0;right:0;bottom:0;z-index:50;background:#eaf4fb;overflow:hidden;font-family:Nunito,system-ui,sans-serif;color:#1c2a38;user-select:none;-webkit-user-select:none;touch-action:none}
.pr-wrap canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.pr-gar{position:absolute;inset:0;overflow-y:auto;touch-action:pan-y;padding:14px 14px 22px;background:linear-gradient(180deg,#d6ecfb,#f4f9fd)}
.pr-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.pr-top h2{margin:0;font-size:22px;font-weight:900;letter-spacing:-.01em}
.pr-bank{background:#fff;border-radius:999px;padding:6px 12px;font-weight:900;box-shadow:0 2px 0 #c7d7e6}
.pr-h{font-size:12px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#4e6478;margin:12px 2px 6px}
.pr-stages{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;touch-action:pan-x}
.pr-stage{flex:0 0 112px;border:3px solid transparent;border-radius:16px;background:#fff;padding:8px 8px 9px;text-align:center;font:inherit;color:inherit;box-shadow:0 3px 0 #c7d7e6}
.pr-stage .i{font-size:28px;line-height:1.1}
.pr-stage .n{font-weight:900;font-size:13px;line-height:1.15;margin-top:2px}
.pr-stage .b{font-size:11px;font-weight:800;color:#55697c;margin-top:3px}
.pr-stage.on{border-color:#2f78d0}
.pr-stage.lock{opacity:.55}
.pr-up{display:grid;grid-template-columns:34px 1fr auto;align-items:center;gap:8px;background:#fff;border-radius:16px;padding:9px 10px;margin-bottom:7px;box-shadow:0 3px 0 #c7d7e6}
.pr-up .i{font-size:24px;text-align:center}
.pr-up .n{font-weight:900;font-size:15px}
.pr-up .w{font-size:12px;font-weight:700;color:#55697c}
.pr-pips{display:flex;gap:3px;margin-top:4px}
.pr-pips i{width:16px;height:6px;border-radius:3px;background:#d5e0ea}
.pr-pips i.f{background:#2f9b62}
.pr-buy{border:0;border-radius:12px;background:#f2b632;color:#3a2a00;font:900 14px Nunito,system-ui,sans-serif;padding:9px 10px;min-width:74px;min-height:44px;box-shadow:0 3px 0 #b5820f}
.pr-buy:disabled{background:#e1e7ee;color:#7b8a99;box-shadow:0 3px 0 #c3ccd6}
.pr-go{width:100%;margin-top:12px;border:0;border-radius:18px;background:linear-gradient(180deg,#2fb36f,#249158);color:#fff;font:900 20px Nunito,system-ui,sans-serif;padding:16px;box-shadow:0 5px 0 #17703f}
.pr-go:active,.pr-buy:active{transform:translateY(2px)}
.pr-hud{position:absolute;left:10px;right:10px;top:8px;display:flex;gap:8px;align-items:center;pointer-events:none}
.pr-pill{background:rgba(255,255,255,.88);border-radius:999px;padding:5px 10px;font-weight:900;font-size:14px;box-shadow:0 2px 0 rgba(0,0,0,.12);white-space:nowrap}
.pr-fuel{flex:1;display:flex;align-items:center;gap:6px}
.pr-bar{flex:1;height:10px;border-radius:5px;background:rgba(0,0,0,.15);overflow:hidden}
.pr-bar i{display:block;height:100%;width:100%;background:#36b36a;border-radius:5px;transform-origin:left}
.pr-fuel.low .pr-bar i{background:#e0453a}
.pr-fuel.low{animation:prblink .6s steps(2) infinite}
@keyframes prblink{50%{opacity:.45}}
.pr-prog{position:absolute;left:14px;right:14px;top:46px;height:6px;border-radius:3px;background:rgba(0,0,0,.14);pointer-events:none}
.pr-prog i{position:absolute;left:0;top:0;bottom:0;background:#fff;border-radius:3px}
.pr-prog b{position:absolute;right:-6px;top:-9px;font-size:14px}
.pr-quit{position:absolute;right:10px;top:58px;border:0;border-radius:12px;background:rgba(255,255,255,.85);font:900 13px Nunito,system-ui,sans-serif;padding:8px 12px;min-height:40px;color:#1c2a38}
.pr-ped{position:absolute;bottom:14px;width:34%;height:96px;border:0;border-radius:22px;font:900 20px Nunito,system-ui,sans-serif;color:#fff;touch-action:none;box-shadow:0 6px 0 rgba(0,0,0,.25)}
.pr-ped.brake{left:12px;background:#d2453b}
.pr-ped.gas{right:12px;background:#2f9b62}
.pr-ped.on{transform:translateY(4px);box-shadow:0 2px 0 rgba(0,0,0,.25);filter:brightness(1.1)}
.pr-rkt{position:absolute;right:12px;bottom:122px;width:74px;height:74px;border-radius:50%;border:0;background:#f2b632;font-size:30px;box-shadow:0 5px 0 #b5820f;touch-action:none}
.pr-rkt.on{transform:translateY(3px);box-shadow:0 2px 0 #b5820f}
.pr-rkt:disabled{background:#cfd6de;box-shadow:0 5px 0 #9aa5b1}
.pr-rkt .m{position:absolute;left:10px;right:10px;bottom:9px;height:5px;border-radius:3px;background:rgba(0,0,0,.2);overflow:hidden}
.pr-rkt .m i{display:block;height:100%;background:#fff;transform-origin:left}
.pr-over{position:absolute;inset:0;display:grid;place-items:center;padding:20px;background:rgba(18,30,44,.45);z-index:3}
.pr-card{width:min(380px,100%);background:#fff;border-radius:24px;padding:22px 18px 18px;text-align:center;box-shadow:0 24px 70px rgba(0,0,0,.25)}
.pr-card h2{margin:0 0 6px;font-size:28px;font-weight:900}
.pr-card p{margin:0 0 6px;font-weight:800;color:#4e6478}
.pr-card .big{font-size:20px;color:#1c2a38;font-weight:900}
.pr-card .new{color:#2f9b62;font-weight:900}
.pr-row{display:flex;gap:8px;margin-top:12px}
.pr-row button{flex:1;border:0;border-radius:14px;font:900 16px Nunito,system-ui,sans-serif;padding:13px;min-height:48px}
.pr-row .a{background:#2f9b62;color:#fff;box-shadow:0 4px 0 #17703f}
.pr-row .b{background:#e6edf4;color:#1c2a38;box-shadow:0 4px 0 #c3ccd6}
@media (prefers-reduced-motion: reduce){.pr-fuel.low{animation:none}}
`;

// ---- the garage ----------------------------------------------------------------
function _garage() {
    _stopRun();
    _wrap.innerHTML = '';
    const g = document.createElement('div');
    g.className = 'pr-gar';
    const sv = _save;
    const stages = Sim.STAGES.map((st, i) => {
        const lock = i >= sv.open, best = Math.round(sv.best[st.id] || 0);
        const line = lock ? `🔒 reach the ${Sim.STAGES[i - 1].icon} flag` : best >= st.len ? '🏁 cleared' : best ? `best ${best} / ${st.len} m` : `${st.len} m`;
        return `<button class="pr-stage${i === _si ? ' on' : ''}${lock ? ' lock' : ''}" data-si="${i}" type="button" aria-label="${st.name}${lock ? ', locked' : ''}"><div class="i">${st.icon}</div><div class="n">${st.name}</div><div class="b">${line}</div></button>`;
    }).join('');
    const ups = Sim.UPGRADES.map(u => {
        const l = sv.lv[u.id] | 0, c = Sim.cost(u.id, l);
        const pips = Array.from({ length: Sim.MAX_LEVEL }, (_, k) => `<i class="${k < l ? 'f' : ''}"></i>`).join('');
        const btn = c == null ? '<button class="pr-buy" type="button" disabled>MAX</button>'
            : `<button class="pr-buy" type="button" data-up="${u.id}"${sv.coins < c ? ' disabled' : ''}>🪙 ${c}</button>`;
        return `<div class="pr-up"><div class="i">${u.icon}</div><div><div class="n">${u.name}${u.id === 'rocket' && !l ? ' (not fitted)' : ''}</div><div class="w">${u.what}</div><div class="pr-pips">${pips}</div></div>${btn}</div>`;
    }).join('');
    g.innerHTML = `<div class="pr-top"><h2>🚽 Garage</h2><div class="pr-bank" id="pr-bank">🪙 ${sv.coins}</div></div>
        <div class="pr-h">Stage</div><div class="pr-stages">${stages}</div>
        <div class="pr-h">Upgrades</div>${ups}
        <button class="pr-go" type="button">GO! ${Sim.STAGES[_si].icon}</button>`;
    g.addEventListener('click', e => {
        const st = e.target.closest('[data-si]'), up = e.target.closest('[data-up]');
        if (st) {
            const i = +st.dataset.si;
            if (i >= _save.open) { sfx('land_bad'); return; }
            const top = g.scrollTop; _si = i; sfx('seq_lit'); _garage(); _wrap.querySelector('.pr-gar').scrollTop = top;
        } else if (up) buy(up.dataset.up);
        else if (e.target.closest('.pr-go')) _start();
    });
    _wrap.appendChild(g);
}

/** Buy the next level of an upgrade. True when bought. */
export function buy(id) {
    if (!_save) return false;
    const l = _save.lv[id] | 0, c = Sim.cost(id, l);
    if (c == null || _save.coins < c) { sfx('land_bad'); return false; }
    _save.coins -= c; _save.lv[id] = l + 1; _store();
    sfx('buy'); haptic([15, 30, 15]);
    if (_wrap && _wrap.querySelector('.pr-gar')) { const top = _wrap.querySelector('.pr-gar').scrollTop; _garage(); _wrap.querySelector('.pr-gar').scrollTop = top; }
    return true;
}

// ---- a run ---------------------------------------------------------------------
function _start() {
    _wrap.innerHTML = '';
    _run = Sim.createRun(_si, _save.lv);
    _cam = { x: _run.body.x, y: _run.body.y + 1, s: 30 };
    _fx = { pops: [], trail: [] };
    _cv = document.createElement('canvas');
    _wrap.appendChild(_cv);
    _ctx = _cv.getContext('2d');
    _wrap.insertAdjacentHTML('beforeend', `
        <div class="pr-hud"><div class="pr-pill pr-fuel"><span>⛽</span><div class="pr-bar"><i></i></div></div><div class="pr-pill" id="pr-c">🪙 0</div><div class="pr-pill" id="pr-m">0 m</div></div>
        <div class="pr-prog"><i></i><b>🏁</b></div>
        <button class="pr-quit" type="button">Garage</button>
        <button class="pr-ped brake" type="button" aria-label="Brake">BRAKE</button>
        <button class="pr-ped gas" type="button" aria-label="Gas">GAS</button>
        ${_save.lv.rocket ? '<button class="pr-rkt" type="button" aria-label="Rocket">🚀<span class="m"><i></i></span></button>' : ''}`);
    _hud = { fuel: _wrap.querySelector('.pr-fuel'), fbar: _wrap.querySelector('.pr-bar i'), c: _wrap.querySelector('#pr-c'), m: _wrap.querySelector('#pr-m'),
        prog: _wrap.querySelector('.pr-prog i'), rkt: _wrap.querySelector('.pr-rkt'), rbar: _wrap.querySelector('.pr-rkt .m i') };
    const hold = (sel, key) => {
        const el = _wrap.querySelector(sel); if (!el) return;
        const on = e => { e.preventDefault(); _inp[key] = true; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) {} if (key !== 'gas') haptic([8]); };
        const off = () => { _inp[key] = false; el.classList.remove('on'); };
        el.addEventListener('pointerdown', on);
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, off));
        el.addEventListener('contextmenu', e => e.preventDefault());
    };
    hold('.pr-ped.gas', 'gas'); hold('.pr-ped.brake', 'brake'); hold('.pr-rkt', 'rocket');
    _wrap.querySelector('.pr-quit').addEventListener('click', () => { if (_run && !_run.over) { _run.over = 'quit'; _end(); } });
    _resize();
    _last = performance.now(); _acc = 0;
    sfx('go');
    _raf = requestAnimationFrame(_frame);
}

function _resize() {
    if (!_cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = _wrap.getBoundingClientRect();
    _cv.width = Math.round(r.width * dpr); _cv.height = Math.round(r.height * dpr);
    _ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function _frame(now) {
    _raf = 0;
    if (!_run || !_wrap) return;
    const dt = Math.min(0.1, (now - _last) / 1000); _last = now; _acc += dt;
    const inp = window.__pottyAutoplay ? Sim.botInput(_run) : { gas: _inp.gas || !!_keys?.gas, brake: _inp.brake || !!_keys?.brake, rocket: _inp.rocket || !!_keys?.rocket };
    let n = 0;
    while (_acc >= 1 / 60 && n < 4 && !_run.over) { Sim.step(_run, 1 / 60, inp); _acc -= 1 / 60; n++; _events(); }
    if (n === 4) _acc = 0;
    const b = _run.body, r = _wrap.getBoundingClientRect(), W = r.width, H = r.height;
    // Camera: lead the cart a little; zoom out a touch with speed.
    const sp = Math.hypot(b.vx, b.vy), want = Math.max(22, Math.min(46, W / 13)) * (1 - Math.min(0.22, sp * 0.012));
    _cam.s += (want - _cam.s) * 0.05;
    _cam.x += (b.x + 1.5 + b.vx * 0.25 - _cam.x) * 0.12;
    _cam.y += (b.y + 0.8 - _cam.y) * 0.1;
    // TP trail off the roof while it's moving fast or flying.
    const air = !_run.wheels[0].ground && !_run.wheels[1].ground;
    if (sp > 7 || air) {
        const ca = Math.cos(b.a), sa = Math.sin(b.a);
        _fx.trail.push([b.x - 0.6 * ca - 1.55 * sa, b.y - 0.6 * sa + 1.55 * ca]);
        if (_fx.trail.length > 14) _fx.trail.shift();
    } else if (_fx.trail.length) _fx.trail.shift();
    _fx.pops = _fx.pops.filter(p => (p.t += dt) < 0.8);
    Draw.draw(_ctx, _run, W, H, _cam, _fx);
    _hudPaint();
    if (_run.over) { _end(); return; }
    _raf = requestAnimationFrame(_frame);
}

function _events() {
    for (const e of _run.events) {
        if (e.type === 'coin') { _fx.pops.push({ x: e.x, y: e.y, t: 0, text: `+${e.v}` }); sfx('coin_gain'); }
        else if (e.type === 'can') { _fx.pops.push({ x: e.x, y: e.y, t: 0, text: 'FUEL!', c: '#ff8a7a' }); sfx('boost'); haptic([20]); }
        else if (e.type === 'flip') { _fx.pops.push({ x: _run.body.x, y: _run.body.y + 2.4, t: 0, text: `${e.n > 1 ? `${e.n}× ` : ''}FLIP +${e.v}`, c: '#9af0b8' }); sfx('star_fly'); haptic([30, 30, 30]); }
        else if (e.type === 'air') { _fx.pops.push({ x: _run.body.x, y: _run.body.y + 2.4, t: 0, text: `BIG AIR +${e.v}`, c: '#9fd2ff' }); sfx('land_good'); }
        else if (e.type === 'land' && e.hard > 9) { sfx('dice_land'); haptic([25]); }
    }
    _run.events.length = 0;
}

function _hudPaint() {
    const r = _run, f = Math.max(0, r.fuel / r.s.tank);
    _hud.fbar.style.transform = `scaleX(${f})`;
    _hud.fuel.classList.toggle('low', f < 0.22);
    _hud.c.textContent = `🪙 ${r.coins}`;
    _hud.m.textContent = `${Math.round(r.dist)} m`;
    _hud.prog.style.width = `${Math.min(100, (r.dist / r.stage.len) * 100)}%`;
    if (_hud.rkt) { _hud.rbar.style.transform = `scaleX(${r.s.boost ? r.boost / r.s.boost : 0})`; _hud.rkt.disabled = r.boost <= 0; }
}

function _end() {
    const r = _run;
    if (!r || r.banked) return;
    r.banked = true;
    cancelAnimationFrame(_raf); _raf = 0;
    const st = r.stage, dist = Math.round(Math.min(r.dist, st.len));
    let bonus = 0, opened = null;
    const prevBest = _save.best[st.id] || 0, newBest = dist > prevBest;
    if (newBest) _save.best[st.id] = dist;
    if (r.over === 'finish') {
        bonus = 250 * (r.si + 1);
        if (r.si + 1 < Sim.STAGES.length && _save.open < r.si + 2) { _save.open = r.si + 2; opened = Sim.STAGES[r.si + 1]; }
    }
    const earned = r.coins + bonus;
    _save.coins += earned;
    _store();
    SoloStats.record('potty', _total(_save));
    try { SoloStats.won(); } catch (e) {}
    if (opened) _si = r.si + 1;
    const head = { finish: 'Made it! 🏁', flip: 'Tipped over!', fuel: 'Out of fuel!', quit: 'Back to the garage' }[r.over] || 'Run over';
    sfx(r.over === 'finish' ? 'mg_win' : r.over === 'flip' ? 'mg_lose' : 'coin_loss');
    haptic(r.over === 'flip' ? [60, 40, 60] : [30]);
    if (!_wrap) return;
    // Let the crash sit on screen a moment, then the card.
    setTimeout(() => {
        if (!_wrap || _run !== r) return;
        const o = document.createElement('div');
        o.className = 'pr-over';
        o.innerHTML = `<div class="pr-card"><h2>${head}</h2>
            <p class="big">${dist} m of ${st.len} m</p>
            ${newBest && dist ? '<p class="new">New best on this stage!</p>' : ''}
            <p>🪙 ${r.coins} picked up${r.bonus ? ` (stunts ${r.bonus})` : ''}${bonus ? ` + ${bonus} for the flag` : ''}</p>
            ${opened ? `<p class="new">${opened.icon} ${opened.name} is open!</p>` : ''}
            <p>Bank: 🪙 ${_save.coins}</p>
            <div class="pr-row"><button class="b" type="button" data-a="garage">Garage</button><button class="a" type="button" data-a="again">${opened ? 'Next stage' : 'Again'}</button></div></div>`;
        o.addEventListener('click', e => {
            const a = e.target.closest('[data-a]')?.dataset.a;
            if (a === 'garage') _garage(); else if (a === 'again') _start();
        });
        _wrap.appendChild(o);
    }, r.over === 'quit' ? 0 : 700);
}

function _stopRun() {
    if (_raf) cancelAnimationFrame(_raf);
    _raf = 0; _run = null; _cv = null; _ctx = null; _hud = null;
    _inp = { gas: false, brake: false, rocket: false };
}

// ---- keys (desktop) ----------------------------------------------------------
const KEYMAP = { ArrowRight: 'gas', KeyD: 'gas', ArrowUp: 'gas', KeyW: 'gas', ArrowLeft: 'brake', KeyA: 'brake', ArrowDown: 'brake', KeyS: 'brake', Space: 'rocket', ShiftLeft: 'rocket' };
function _key(e) {
    const k = KEYMAP[e.code];
    if (!k || !_run) return;
    e.preventDefault();
    _keys[k] = e.type === 'keydown';
}

export function mount(el) {
    unmount();
    if (!document.getElementById('pr-css')) {
        const st = document.createElement('style'); st.id = 'pr-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    _save = _load();
    _si = Math.min(_save.open, Sim.STAGES.length) - 1;
    _wrap = document.createElement('div');
    _wrap.className = 'pr-wrap';
    const bar = document.querySelector('#scr-sologame .bar');
    _wrap.style.top = `${bar ? Math.round(bar.getBoundingClientRect().bottom) : 0}px`;
    el.appendChild(_wrap);
    _keys = {};
    window.addEventListener('keydown', _key); window.addEventListener('keyup', _key);
    window.addEventListener('resize', _resize);
    window.__potty = { run: () => _run, save: () => _save, stop: () => { if (_run && !_run.over) { _run.over = 'quit'; _end(); } }, start: si => { _si = si; _start(); } };
    _garage();
    if (window.__pottyAutoplay) _start();
}

export function unmount() {
    // Leaving mid-run still banks what was picked up.
    if (_run && !_run.banked) { _run.over = _run.over || 'quit'; const w = _wrap; _wrap = null; _end(); _wrap = w; }
    _stopRun();
    window.removeEventListener('keydown', _key); window.removeEventListener('keyup', _key);
    window.removeEventListener('resize', _resize);
    if (_wrap) { _wrap.remove(); _wrap = null; }
    _keys = null; _save = null;
    if (window.__potty) window.__potty = null;
}
