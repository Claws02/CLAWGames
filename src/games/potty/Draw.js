// ============================================================
// PORTA POTTY RACER: the art. Everything on the race canvas is drawn here, in
// code (no image files), so it stays crisp at any size.
//
//   draw(ctx, run, W, H, cam, fx)    one frame. cam {x, y, s}: the world point at
//                                    the screen anchor and pixels per metre.
//   newFx()                          the effects state a run keeps (particles, pops)
//   tickFx(fx, run, dt, inp, calm)   move particles, spawn dust/smoke/embers
//   burst(fx, run, e, calm)          effects for one Sim event (coin, can, land...)
//   drawCart(ctx, run|look, x, y, s, a, opts)   the cart alone (garage preview)
//   drawThumb(ctx, stageIndex, W, H) a stage postcard (garage cards)
//
// Screen anchor: 38% across, 56% down. World y is up, screen y is down.
// `calm` = reduced motion: no screen shake, fewer particles.
// ============================================================
import * as Sim from './Sim.js';

const AX = 0.38, AY = 0.56;
const TAU = Math.PI * 2;
const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;

// Per-stage palette beyond Sim's (shadows, details, ambient particles).
const LOOK = {
    field: { mtn: ['#7fb2c9', '#9cc8da'], sun: '#fff6c9', dirt: ['#8a5a36', '#5e3a20'], dot: '#6b4527', grass: '#3f9a3a', amb: null, cloud: 'rgba(255,255,255,.92)' },
    dunes: { mtn: ['#d98f55', '#e8ad73'], sun: '#fff3c4', dirt: ['#c98d4c', '#8f5b2b'], dot: '#a8723c', grass: '#d9a94f', amb: 'dust', cloud: 'rgba(255,240,220,.7)' },
    snow: { mtn: ['#8ea6c4', '#b4c6dd'], sun: '#ffffff', dirt: ['#7d8ea3', '#4f5d70'], dot: '#62728a', grass: '#e6eef8', amb: 'snow', cloud: 'rgba(255,255,255,.95)' },
    moon: { mtn: ['#1c2347', '#2b3461'], sun: '#cfe0ff', dirt: ['#5d6170', '#34363f'], dot: '#45474f', grass: '#9fa3b1', amb: null, cloud: null },
    volcano: { mtn: ['#3a1a1d', '#57261f'], sun: '#ffb46b', dirt: ['#3a2c2a', '#1d1414'], dot: '#4a3532', grass: '#b8381f', amb: 'ember', cloud: 'rgba(90,60,60,.55)' },
    beach: { mtn: ['#2f9fc4', '#59bcd9'], sun: '#fff8d6', dirt: ['#e3be82', '#b98d55'], dot: '#c9a067', grass: '#f3dda4', amb: null, cloud: 'rgba(255,255,255,.95)' },
    jungle: { mtn: ['#3e8a5b', '#5aa572'], sun: '#fffbe0', dirt: ['#6a4a2c', '#3b2716'], dot: '#4d3520', grass: '#2f9a3c', amb: 'leaf', cloud: 'rgba(255,255,255,.75)' },
    city: { mtn: ['#251b48', '#33275e'], sun: '#fff2c2', dirt: ['#4a4e5c', '#25272f'], dot: '#5d6272', grass: '#c9cfe0', amb: null, cloud: null, night: true },
    sky: { mtn: ['#9ec3f2', '#c3dbfa'], sun: '#fffaf0', dirt: ['#9a8aae', '#5f5272'], dot: '#7a6c8e', grass: '#7fd36a', amb: null, cloud: 'rgba(255,255,255,.97)' },
};
// Each vehicle's paint and parts (Sim.VEHICLES): the potty's colours and which wings, extras and wheels it wears.
const VLOOK = {
    classic: { body: '#2f78d0', dark: '#1f5ea8', light: '#5aa0ee', roof: '#e8f1fb', trim: '#d23b33', wings: 'biplane', rim: '#e0453a' },
    turbo: { body: '#e0453a', dark: '#a82a22', light: '#ff7a6b', roof: '#ffe1d8', trim: '#1b1d22', wings: 'delta', rim: '#ffd23f' },
    monster: { body: '#5c8f2f', dark: '#3e6820', light: '#86b84e', roof: '#eef4d8', trim: '#f2b632', wings: 'stub', rim: '#f2b632' },
    glider: { body: '#f2f4f7', dark: '#c4ccd8', light: '#ffffff', roof: '#ffd23f', trim: '#2fb39a', wings: 'glider', rim: '#2fb39a' },
};

export function newFx() { return { pops: [], trail: [], parts: [], shake: 0, t: 0, flash: 0 }; }

// ---- particles -------------------------------------------------------------
function _part(fx, p) { if (fx.parts.length < 260) fx.parts.push(p); }

/** Spawn effects for one Sim event. */
export function burst(fx, run, e, calm) {
    const st = run.stage, lk = LOOK[st.deco] || LOOK.field, b = run.body;
    const n = calm ? 0.4 : 1;
    if (e.type === 'coin') {
        for (let i = 0; i < 6 * n; i++) _part(fx, { k: 'spark', x: e.x, y: e.y, vx: Math.cos(i * 1.05) * 3, vy: Math.sin(i * 1.05) * 3 + 1, t: 0, life: 0.45, c: e.sky ? '#bfe6ff' : '#ffe27a', r: 0.12 });
        fx.pops.push({ x: e.x, y: e.y + 0.4, t: 0, text: `+${e.v}`, c: e.sky ? '#bfe6ff' : '#ffe27a', small: true });
    } else if (e.type === 'can') {
        for (let i = 0; i < 14 * n; i++) { const a = (i / 14) * TAU; _part(fx, { k: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, t: 0, life: 0.6, c: '#ff8a5c', r: 0.16 }); }
        fx.pops.push({ x: e.x, y: e.y + 1, t: 0, text: 'FUEL!', c: '#ff9a7a' });
    } else if (e.type === 'land') {
        const k = clamp(e.hard / 14, 0.3, 1);
        for (const w of run.wheels) for (let i = 0; i < 9 * n; i++) {
            const sgn = i % 2 ? 1 : -1;
            _part(fx, { k: 'dust', x: w.x + sgn * 0.3, y: w.y - Sim.R * 0.8, vx: sgn * (1.5 + hash(i + fx.t) * 4) * k, vy: 1 + hash(i * 3 + fx.t) * 2.5 * k, t: 0, life: 0.7 + k * 0.4, c: lk.grass, r: 0.25 + k * 0.35 });
        }
        if (!calm) fx.shake = Math.max(fx.shake, k * 0.5);
    } else if (e.type === 'flip' || e.type === 'flight' || e.type === 'air') {
        const text = e.type === 'flip' ? `${e.n > 1 ? `${e.n}× ` : ''}FLIP! +${e.v}` : e.type === 'flight' ? `FLIGHT ${Math.round(e.m)} m +${e.v}` : `BIG AIR +${e.v}`;
        fx.pops.push({ x: b.x, y: b.y + 2.6, t: 0, text, c: e.type === 'flip' ? '#9af0b8' : '#9fd2ff', big: true });
        for (let i = 0; i < 18 * n; i++) { const a = (i / 18) * TAU; _part(fx, { k: 'star', x: b.x, y: b.y + 1, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, t: 0, life: 0.7, c: i % 2 ? '#ffe27a' : '#ffffff', r: 0.18 }); }
    } else if (e.type === 'over' && e.why === 'flip') {
        for (let i = 0; i < 22 * n; i++) { const a = hash(i) * TAU; _part(fx, { k: 'dust', x: b.x, y: b.y + 0.6, vx: Math.cos(a) * 4, vy: Math.abs(Math.sin(a)) * 5, t: 0, life: 1, c: lk.grass, r: 0.4 }); }
        for (let i = 0; i < 8 * n; i++) _part(fx, { k: 'tp', x: b.x, y: b.y + 1.2, vx: (hash(i * 7) - 0.5) * 6, vy: 3 + hash(i * 11) * 4, t: 0, life: 1.6, c: '#ffffff', r: 0.2, spin: hash(i) * 6 });
        if (!calm) fx.shake = 0.8;
    }
}

/** Move particles; spawn wheel dust, exhaust, rocket smoke and the stage's air (snow, embers). */
export function tickFx(fx, run, dt, inp = {}, calm = false) {
    dt = Math.max(0, Math.min(0.1, dt || 0));
    fx.t += dt;
    const st = run.stage, lk = LOOK[st.deco] || LOOK.field, b = run.body, g = st.g;
    const ca = Math.cos(b.a), sa = Math.sin(b.a);
    const rate = calm ? 0.35 : 1;
    const sp = Math.hypot(b.vx, b.vy);
    // Wheel dust when the tyre spins on the ground.
    for (const w of run.wheels) {
        if (!w.ground) continue;
        const slip = Math.abs(w.spin * Sim.R) + sp * 0.3;
        if (slip > 4 && hash(fx.t * 97 + w.x) < 0.35 * rate) {
            _part(fx, { k: 'dust', x: w.x - 0.3, y: w.y - Sim.R * 0.7, vx: -1.5 - hash(fx.t) * 2, vy: 0.6 + hash(fx.t * 3) * 1.6, t: 0, life: 0.6, c: lk.grass, r: 0.18 + hash(w.x) * 0.2 });
        }
    }
    // Exhaust puffs from the back of the deck while the engine works.
    if ((inp.gas || run.prop) && run.fuel > 0 && hash(fx.t * 53) < 0.4 * rate) {
        const px = b.x - 1.25 * ca + 0.3 * sa, py = b.y - 1.25 * sa - 0.3 * ca;
        _part(fx, { k: 'smoke', x: px, y: py, vx: -ca * 1.5 - b.vx * 0.1, vy: 0.8, t: 0, life: 0.8, c: 'rgba(90,90,100,', r: 0.18 });
    }
    // Rocket smoke.
    if (run.boosting) for (let i = 0; i < (calm ? 1 : 3); i++) {
        const px = b.x - 1.9 * ca + 0.28 * sa, py = b.y - 1.9 * sa - 0.28 * ca;
        _part(fx, { k: 'smoke', x: px, y: py, vx: -ca * 6 + (hash(fx.t * 9 + i) - 0.5) * 2, vy: -sa * 6 + (hash(fx.t * 5 + i) - 0.5) * 2, t: 0, life: 0.9, c: 'rgba(200,200,210,', r: 0.3 });
        _part(fx, { k: 'spark', x: px, y: py, vx: -ca * 9, vy: -sa * 9 + (hash(fx.t + i) - 0.5) * 3, t: 0, life: 0.25, c: '#ffcf5a', r: 0.12 });
    }
    // Stage air: snowflakes, embers, desert dust.
    if (lk.amb && hash(fx.t * 31) < (lk.amb === 'snow' ? 0.6 : 0.3) * rate) {
        const x = b.x + (hash(fx.t * 7) - 0.3) * 30, y = b.y + 8 + hash(fx.t * 13) * 6;
        if (lk.amb === 'snow') _part(fx, { k: 'flake', x, y, vx: -0.6, vy: -1.2, t: 0, life: 6, c: '#ffffff', r: 0.06 + hash(x) * 0.08, amb: 1 });
        else if (lk.amb === 'leaf') _part(fx, { k: 'flake', x, y, vx: -0.8, vy: -1.0, t: 0, life: 6, c: hash(x) > 0.5 ? '#3fae4a' : '#9ad04a', r: 0.1 + hash(x) * 0.08, amb: 1 });
        else if (lk.amb === 'ember') _part(fx, { k: 'flake', x, y: y - 12, vx: 0.4, vy: 1.6, t: 0, life: 4, c: '#ff8a3a', r: 0.05 + hash(x) * 0.07, amb: 1 });
        else _part(fx, { k: 'flake', x, y: y - 6, vx: -3, vy: -0.2, t: 0, life: 4, c: 'rgba(255,230,190,.7)', r: 0.08, amb: 1 });
    }
    // TP streamer off the roof while it's fast or flying.
    const air = Sim.airborne(run);
    if (sp > 7 || air) {
        fx.trail.push([b.x - 0.5 * ca - 1.62 * sa, b.y - 0.5 * sa + 1.62 * ca]);
        if (fx.trail.length > 16) fx.trail.shift();
    } else if (fx.trail.length) fx.trail.shift();
    for (const p of fx.parts) {
        p.t += dt;
        const grav = p.k === 'dust' ? g * 0.35 : p.k === 'spark' || p.k === 'star' ? g * 0.4 : p.k === 'tp' ? g * 0.3 : 0;
        p.vy -= grav * dt;
        const drag = p.k === 'smoke' ? 2 : p.k === 'dust' ? 1.5 : 0.4;
        p.vx *= 1 - drag * dt; p.vy *= 1 - drag * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.k === 'flake') p.x += Math.sin(fx.t * 2 + p.r * 40) * dt * 0.5;
    }
    fx.parts = fx.parts.filter(p => p.t < p.life);
    fx.pops = fx.pops.filter(p => (p.t += dt) < (p.big ? 1.3 : 0.8));
    fx.shake = Math.max(0, fx.shake - dt * 2.2);
}

// ---- the frame ---------------------------------------------------------------
export function draw(ctx, run, W, H, cam, fx = newFx()) {
    const st = run.stage, s = cam.s, lk = LOOK[st.deco] || LOOK.field;
    const shx = fx.shake ? (hash(fx.t * 61) - 0.5) * fx.shake * 18 : 0, shy = fx.shake ? (hash(fx.t * 43) - 0.5) * fx.shake * 18 : 0;
    const sx = x => (x - cam.x) * s + W * AX + shx, sy = y => H * AY - (y - cam.y) * s + shy;
    const x0 = cam.x - (W * AX) / s - 3, x1 = cam.x + (W * (1 - AX)) / s + 3;

    _sky(ctx, st, lk, W, H, cam, fx.t);
    _far(ctx, st, lk, W, H, cam);
    _mid(ctx, st, lk, W, H, cam);

    // Decorations planted on the hill behind the track.
    _props(ctx, run, sx, sy, s, x0, x1, fx.t);

    // The ground: a dirt body with a band of grass/sand/snow on top.
    const step = Math.max(0.25, 6 / s);
    ctx.beginPath(); ctx.moveTo(sx(x0), H + 20);
    for (let x = x0; x <= x1 + step; x += step) ctx.lineTo(sx(x), sy(Sim.terrain(st, x)));
    ctx.lineTo(sx(x1 + step), H + 20); ctx.closePath();
    const gtop = sy(Sim.terrain(st, cam.x));
    const gg = ctx.createLinearGradient(0, gtop, 0, gtop + Math.max(120, s * 7));
    gg.addColorStop(0, lk.dirt[0]); gg.addColorStop(1, lk.dirt[1]);
    ctx.fillStyle = gg; ctx.fill();
    // Pebbles and strata in the dirt.
    ctx.fillStyle = lk.dot;
    for (let k = Math.floor(x0 / 1.7); k * 1.7 < x1; k++) {
        const x = k * 1.7 + hash(k) * 1.2, d = 0.5 + hash(k * 3) * 3.5, r = (0.06 + hash(k * 5) * 0.12) * s;
        ctx.beginPath(); ctx.ellipse(sx(x), sy(Sim.terrain(st, x) - d), r * 1.4, r, 0, 0, TAU); ctx.fill();
    }
    ctx.beginPath();
    for (let x = x0; x <= x1 + step; x += step) ctx[x === x0 ? 'moveTo' : 'lineTo'](sx(x), sy(Sim.terrain(st, x)) + s * 0.16);
    ctx.lineWidth = s * 0.36; ctx.strokeStyle = st.top; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.strokeStyle = 'rgba(0,0,0,.18)';
    ctx.beginPath();
    for (let x = x0; x <= x1 + step; x += step) ctx[x === x0 ? 'moveTo' : 'lineTo'](sx(x), sy(Sim.terrain(st, x)) + s * 0.36);
    ctx.stroke();
    if (st.deco === 'field' || st.deco === 'dunes') {   // grass tufts / dry grass
        ctx.strokeStyle = lk.grass; ctx.lineWidth = Math.max(1, s * 0.05);
        for (let k = Math.floor(x0 / 0.9); k * 0.9 < x1; k++) {
            if (hash(k * 1.3) < 0.55) continue;
            const x = k * 0.9, gy = sy(Sim.terrain(st, x)) - s * 0.02, hh = s * (0.2 + hash(k) * 0.25);
            ctx.beginPath(); ctx.moveTo(sx(x) - s * 0.1, gy); ctx.lineTo(sx(x) - s * 0.15, gy - hh); ctx.moveTo(sx(x), gy); ctx.lineTo(sx(x) + s * 0.02, gy - hh * 1.2); ctx.moveTo(sx(x) + s * 0.1, gy); ctx.lineTo(sx(x) + s * 0.18, gy - hh * 0.9); ctx.stroke();
        }
    }
    if (st.deco === 'volcano') {   // glowing cracks
        ctx.strokeStyle = 'rgba(255,110,40,.75)'; ctx.lineWidth = Math.max(1.5, s * 0.07);
        for (let k = Math.floor(x0 / 6); k * 6 < x1; k++) {
            if (hash(k * 2.7) < 0.5) continue;
            const x = k * 6 + hash(k) * 3, y = Sim.terrain(st, x) - 0.6 - hash(k * 9) * 2;
            ctx.beginPath(); ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x + 0.6), sy(y - 0.4)); ctx.lineTo(sx(x + 1.4), sy(y - 0.2)); ctx.lineTo(sx(x + 2), sy(y - 0.7)); ctx.stroke();
        }
    }

    if (st.deco === 'city') {   // windows down the buildings, and the edges between them
        for (let k = Math.floor(x0 / 1.6); k * 1.6 < x1; k++) {
            const x = k * 1.6 + 0.3, top = Sim.terrain(st, x);
            for (let d = 1.2; d < 14; d += 1.8) {
                if (hash(k * 5.3 + d * 7) < 0.45) continue;
                ctx.fillStyle = hash(k + d * 3) > 0.35 ? 'rgba(255,214,120,.8)' : 'rgba(140,220,255,.6)';
                ctx.fillRect(sx(x), sy(top - d), Math.max(2, s * 0.45), Math.max(2, s * 0.6));
            }
        }
    }
    if (st.deco === 'beach') {   // shells and starfish in the sand
        for (let k = Math.floor(x0 / 4); k * 4 < x1; k++) {
            if (hash(k * 2.3) < 0.6) continue;
            const x = k * 4 + hash(k) * 2, y = sy(Sim.terrain(st, x)) + s * 0.08;
            ctx.fillStyle = hash(k * 5) > 0.5 ? '#ff9a7a' : '#fff4dc';
            if (hash(k * 7) > 0.5) { _star(ctx, sx(x), y, s * 0.16, 0); ctx.fill(); } else { ctx.beginPath(); ctx.arc(sx(x), y, s * 0.12, Math.PI, 0); ctx.fill(); }
        }
    }

    _pits(ctx, run, sx, sy, s, x0, x1, fx.t || 0);
    _startFinish(ctx, run, sx, sy, s, x0, x1);
    _ramps(ctx, run, sx, sy, s, x0, x1);
    _signs(ctx, run, sx, sy, s, x0, x1, fx.best);
    _pickups(ctx, run, sx, sy, s, x0, x1);

    // Particles behind the cart.
    _parts(ctx, fx, sx, sy, s, false);

    if (fx.trail && fx.trail.length > 1) {
        ctx.beginPath(); fx.trail.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](sx(x) - (fx.trail.length - i) * 0.6, sy(y) + Math.sin(fx.t * 14 + i) * s * 0.05 * i * 0.3));
        ctx.lineWidth = s * 0.17; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.lineWidth = s * 0.03; ctx.strokeStyle = 'rgba(170,180,195,.7)'; ctx.stroke();
    }

    drawCart(ctx, run, sx(run.body.x), sy(run.body.y), s, run.body.a, { t: fx.t });

    _parts(ctx, fx, sx, sy, s, true);

    // Floating pops: "+5", "FUEL!", "FLIGHT 32 m".
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of fx.pops) {
        const life = p.big ? 1.3 : 0.8, k = p.t / life, pop = p.big ? 1 + Math.max(0, 0.35 - p.t) * 1.2 : 1;
        ctx.globalAlpha = clamp((1 - k) * 2, 0, 1);
        const size = (p.big ? Math.max(20, s * 0.75) : Math.max(13, s * 0.45)) * pop;
        ctx.font = `900 ${size}px "Bebas Neue",Nunito,system-ui,sans-serif`;
        ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeStyle = 'rgba(20,24,40,.8)'; ctx.fillStyle = p.c || '#ffe27a';
        const py = sy(p.y) - k * s * (p.big ? 1 : 1.6);
        ctx.strokeText(p.text, sx(p.x), py); ctx.fillText(p.text, sx(p.x), py);
    }
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';

    // Speed streaks while boosting or diving fast.
    const sp = Math.hypot(run.body.vx, run.body.vy);
    if (run.boosting || sp > 16) {
        const a = clamp((sp - 12) / 10, 0.15, 0.55);
        ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 2;
        for (let i = 0; i < 9; i++) {
            const y = (hash(i * 3.3 + Math.floor(fx.t * 12)) * H), x = ((hash(i * 7.1) * W - fx.t * 1400 * (1 + i % 3)) % W + W) % W;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 40 + i * 6, y); ctx.stroke();
        }
    }
    if (fx.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.35, fx.flash)})`; ctx.fillRect(0, 0, W, H); fx.flash = Math.max(0, fx.flash - 0.04); }
}

// ---- sky and backdrops --------------------------------------------------------
function _sky(ctx, st, lk, W, H, cam, t) {
    const sk = ctx.createLinearGradient(0, 0, 0, H);
    sk.addColorStop(0, st.sky[0]); sk.addColorStop(0.75, st.sky[1]); sk.addColorStop(1, st.sky[1]);
    ctx.fillStyle = sk; ctx.fillRect(0, 0, W, H);
    const night = st.deco === 'moon' || !!lk.night, hot = st.deco === 'volcano';
    if (night || hot) {
        ctx.fillStyle = night ? 'rgba(255,255,255,.85)' : 'rgba(255,220,200,.35)';
        for (let i = 0; i < (night ? 70 : 25); i++) {
            const px = ((hash(i) * W * 1.5 - cam.x * 0.6) % W + W) % W, py = hash(i * 7) * H * 0.55, r = 0.6 + hash(i * 3) * 1.4;
            ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + i); ctx.fillRect(px, py, r, r);
        }
        ctx.globalAlpha = 1;
    }
    // Sun (or the Earth from the moon) with a soft glow.
    const cx = W * 0.8, cy = H * 0.16, R0 = Math.max(18, Math.min(W, H) * 0.06);
    const glow = ctx.createRadialGradient(cx, cy, R0 * 0.5, cx, cy, R0 * 4);
    glow.addColorStop(0, night ? 'rgba(120,170,255,.35)' : hot ? 'rgba(255,150,80,.5)' : 'rgba(255,250,220,.6)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(cx - R0 * 4, cy - R0 * 4, R0 * 8, R0 * 8);
    if (lk.night) {   // a crescent moon over the city
        ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R0, 0, TAU); ctx.clip();
        ctx.fillStyle = lk.sun; ctx.beginPath(); ctx.arc(cx, cy, R0, 0, TAU); ctx.arc(cx + R0 * 0.45, cy - R0 * 0.2, R0 * 0.85, 0, TAU); ctx.fill('evenodd');
        ctx.restore();
    } else if (night) {
        ctx.fillStyle = '#3d7be0'; ctx.beginPath(); ctx.arc(cx, cy, R0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5fbf6a';
        ctx.beginPath(); ctx.ellipse(cx - R0 * 0.3, cy - R0 * 0.2, R0 * 0.38, R0 * 0.5, 0.4, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + R0 * 0.45, cy + R0 * 0.35, R0 * 0.3, R0 * 0.22, -0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,20,.35)'; ctx.beginPath(); ctx.arc(cx + R0 * 0.35, cy + R0 * 0.1, R0, 0, TAU); ctx.arc(cx, cy, R0, 0, TAU, true); ctx.fill();
    } else {
        ctx.fillStyle = lk.sun; ctx.beginPath(); ctx.arc(cx, cy, R0, 0, TAU); ctx.fill();
    }
    // Clouds drifting slowly.
    if (lk.cloud) {
        ctx.fillStyle = lk.cloud;
        for (let i = 0; i < 5; i++) {
            const span = W + 260, px = ((hash(i * 9) * span - cam.x * 1.5 - t * (6 + i * 2)) % span + span) % span - 130, py = H * (0.08 + hash(i * 4) * 0.25), k = 0.7 + hash(i * 2) * 0.8;
            _cloud(ctx, px, py, 34 * k);
        }
    }
}
function _cloud(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.6, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(x + r * 0.6, y - r * 0.45, r * 0.65, Math.PI, Math.PI * 1.9);
    ctx.arc(x + r * 1.35, y - r * 0.2, r * 0.55, Math.PI * 1.3, Math.PI * 0.2);
    ctx.arc(x + r * 1.5, y + r * 0.05, r * 0.55, Math.PI * 1.7, Math.PI * 0.5);
    ctx.closePath(); ctx.fill();
}

// Far range: shapes per stage, moving at 10% of the ground.
function _far(ctx, st, lk, W, H, cam) {
    const off = cam.x * cam.s * 0.1, base = H * 0.5;
    const d = st.deco;
    ctx.fillStyle = lk.mtn[0];
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 10; x += 10) {
        const u = (x + off) * 0.004;
        let y;
        if (d === 'snow') y = base - 70 - 60 * Math.abs(((u * 1.3) % 2) - 1) - 22 * Math.abs(((u * 3.1 + 0.4) % 2) - 1);
        else if (d === 'dunes') y = base - 30 - 26 * Math.sin(u * 2.2) - 10 * Math.sin(u * 5.3 + 1);
        else if (d === 'moon') y = base - 40 - 30 * Math.sin(u * 1.6) - 10 * Math.abs(Math.sin(u * 7));
        else if (d === 'volcano') y = base - 50 - 40 * Math.sin(u * 1.2 + 0.5) - 14 * Math.sin(u * 4.1);
        else if (d === 'beach') y = base + 18 + 2 * Math.sin(u * 9 + cam.x * 0.02);   // the sea's horizon
        else if (d === 'city') { const b = Math.floor((x + off) / 26); y = base - 30 - hash(b * 1.7) * 110; }   // a skyline
        else if (d === 'sky') y = base + 60 - 10 * Math.sin(u * 2.4);   // a sea of cloud far below
        else y = base - 45 - 35 * Math.sin(u * 1.7 + 0.3) - 12 * Math.sin(u * 4.4 + 2);
        ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    if (d === 'snow') {   // snow caps
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        for (let x = 0; x <= W; x += 10) {
            const u = (x + off) * 0.004, y = base - 70 - 60 * Math.abs(((u * 1.3) % 2) - 1) - 22 * Math.abs(((u * 3.1 + 0.4) % 2) - 1);
            if (y < base - 115) ctx.fillRect(x, y, 10, (base - 115 - y) * 0.6 + 3);
        }
    }
    if (d === 'city') {   // lit windows in the skyline
        for (let x = 0; x <= W; x += 6) {
            const b = Math.floor((x + off) / 26), top = base - 30 - hash(b * 1.7) * 110, col = Math.floor((x + off) / 6);
            for (let y = top + 8; y < base + 40; y += 9) if (hash(col * 3.1 + y * 0.7) > 0.62) { ctx.fillStyle = hash(col + y) > 0.5 ? 'rgba(255,214,120,.7)' : 'rgba(140,220,255,.55)'; ctx.fillRect(x + 1, y, 3, 4); }
        }
    }
    if (d === 'sky') {   // cloud tops
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        for (let i = 0; i < 9; i++) { const px = ((i * 170 - off * 0.6) % (W + 200) + W + 200) % (W + 200) - 100; _cloud(ctx, px, base + 52 + (i % 3) * 8, 40 + (i % 4) * 10); }
    }
    // One landmark per screen-ish: a pyramid, a ferris wheel, a big volcano, a dome, a lighthouse, a waterfall, a tower, an island.
    const span = 900, k0 = Math.floor((off - 200) / span);
    for (let k = k0; k <= k0 + Math.ceil(W / span) + 1; k++) {
        const x = k * span - off + hash(k + st.seed) * 300, y = base - 40;
        if (d === 'dunes') { ctx.fillStyle = '#c87d45'; ctx.beginPath(); ctx.moveTo(x - 70, y + 20); ctx.lineTo(x, y - 60); ctx.lineTo(x + 70, y + 20); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath(); ctx.moveTo(x, y - 60); ctx.lineTo(x + 70, y + 20); ctx.lineTo(x + 10, y + 20); ctx.fill(); }
        else if (d === 'volcano') {
            ctx.fillStyle = '#2a1416'; ctx.beginPath(); ctx.moveTo(x - 130, y + 40); ctx.lineTo(x - 22, y - 90); ctx.lineTo(x + 22, y - 90); ctx.lineTo(x + 130, y + 40); ctx.fill();
            const lg = ctx.createRadialGradient(x, y - 95, 2, x, y - 95, 60); lg.addColorStop(0, 'rgba(255,140,50,.9)'); lg.addColorStop(1, 'rgba(255,80,30,0)');
            ctx.fillStyle = lg; ctx.fillRect(x - 60, y - 160, 120, 120);
            ctx.strokeStyle = '#ff6a2a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x - 8, y - 90); ctx.quadraticCurveTo(x - 20, y - 40, x - 40, y + 10); ctx.stroke();
        } else if (d === 'field') {
            const r = 46, cx = x, cy = y - 30;
            ctx.strokeStyle = 'rgba(80,110,140,.55)'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
            for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke(); }
            ctx.beginPath(); ctx.moveTo(cx - 24, y + 30); ctx.lineTo(cx, cy); ctx.lineTo(cx + 24, y + 30); ctx.stroke();
            ctx.fillStyle = 'rgba(230,80,80,.6)'; ctx.beginPath(); ctx.moveTo(x + 90, y + 20); ctx.lineTo(x + 115, y - 10); ctx.lineTo(x + 140, y + 20); ctx.fill();
        } else if (d === 'beach') {   // a lighthouse on rocks, and a sailing boat
            ctx.fillStyle = '#6e7b86'; ctx.beginPath(); ctx.ellipse(x, y + 60, 40, 14, 0, Math.PI, 0); ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - 11, y + 50); ctx.lineTo(x - 7, y - 30); ctx.lineTo(x + 7, y - 30); ctx.lineTo(x + 11, y + 50); ctx.fill();
            ctx.fillStyle = '#e0453a'; for (const q of [y + 30, y + 6, y - 18]) { ctx.beginPath(); ctx.moveTo(x - 10.2, q + 8); ctx.lineTo(x - 9, q); ctx.lineTo(x + 9, q); ctx.lineTo(x + 10.2, q + 8); ctx.fill(); }
            ctx.fillStyle = '#2b2f3a'; ctx.fillRect(x - 9, y - 42, 18, 12); ctx.fillStyle = '#ffe58a'; ctx.fillRect(x - 6, y - 40, 12, 8);
            ctx.fillStyle = '#7a5233'; ctx.beginPath(); ctx.moveTo(x + 150, y + 54); ctx.lineTo(x + 190, y + 54); ctx.lineTo(x + 182, y + 62); ctx.lineTo(x + 156, y + 62); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x + 170, y + 52); ctx.lineTo(x + 170, y + 16); ctx.lineTo(x + 188, y + 50); ctx.fill();
        } else if (d === 'jungle') {   // a cliff with a waterfall
            ctx.fillStyle = '#2f6e48'; ctx.beginPath(); ctx.moveTo(x - 90, y + 40); ctx.lineTo(x - 70, y - 70); ctx.lineTo(x + 60, y - 80); ctx.lineTo(x + 90, y + 40); ctx.fill();
            const wg = ctx.createLinearGradient(0, y - 75, 0, y + 40); wg.addColorStop(0, 'rgba(220,245,255,.95)'); wg.addColorStop(1, 'rgba(170,225,245,.6)');
            ctx.fillStyle = wg; ctx.fillRect(x - 6, y - 76, 18, 116);
            ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 40, 26, 7, 0, 0, TAU); ctx.fill();
        } else if (d === 'city') {   // a needle tower with a blinking light
            ctx.fillStyle = '#1a1336'; ctx.fillRect(x - 4, y - 120, 8, 170); ctx.beginPath(); ctx.ellipse(x, y - 95, 22, 8, 0, 0, TAU); ctx.fill();
            ctx.fillStyle = 'rgba(255,90,200,.85)'; ctx.fillRect(x - 20, y - 97, 40, 3);
            ctx.fillStyle = '#ff5d5d'; ctx.beginPath(); ctx.arc(x, y - 124, 3, 0, TAU); ctx.fill();
        } else if (d === 'sky') {   // a floating island with a little house and a waterfall off its edge
            ctx.fillStyle = '#7a6c8e'; ctx.beginPath(); ctx.moveTo(x - 60, y - 10); ctx.lineTo(x + 60, y - 10); ctx.lineTo(x + 20, y + 40); ctx.lineTo(x - 5, y + 60); ctx.lineTo(x - 30, y + 30); ctx.fill();
            ctx.fillStyle = '#7fd36a'; ctx.fillRect(x - 62, y - 16, 124, 8);
            ctx.fillStyle = '#fff4dc'; ctx.fillRect(x - 10, y - 34, 20, 18); ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.moveTo(x - 14, y - 34); ctx.lineTo(x, y - 46); ctx.lineTo(x + 14, y - 34); ctx.fill();
            ctx.fillStyle = 'rgba(200,235,255,.8)'; ctx.fillRect(x + 48, y - 10, 5, 70);
        } else if (d === 'moon') {
            ctx.fillStyle = '#c4cadb'; ctx.beginPath(); ctx.arc(x, y + 14, 26, Math.PI, 0); ctx.fill();
            ctx.fillStyle = '#8ec3ff'; ctx.fillRect(x - 6, y - 2, 12, 6);
            ctx.strokeStyle = '#c4cadb'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 40, y + 14); ctx.lineTo(x + 40, y - 30); ctx.stroke();
            ctx.fillStyle = '#ff5d5d'; ctx.beginPath(); ctx.arc(x + 40, y - 32, 3, 0, TAU); ctx.fill();
        }
    }
}

// Near hills at 30% with silhouettes.
function _mid(ctx, st, lk, W, H, cam) {
    const off = cam.x * cam.s * 0.3, base = H * 0.6, d = st.deco;
    ctx.fillStyle = st.far;
    ctx.beginPath(); ctx.moveTo(0, H);
    const hy = x => base - 30 * (0.6 * Math.sin((x + off) * 0.008) + 0.4 * Math.sin((x + off) * 0.019 + 1.7));
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, hy(x));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    // Silhouettes on that line.
    const gap = 70, k0 = Math.floor(off / gap);
    ctx.fillStyle = st.hill;
    for (let k = k0 - 1; k < k0 + W / gap + 2; k++) {
        if (hash(k * 1.7 + st.seed) < 0.45) continue;
        const x = k * gap - off + hash(k) * 40, y = hy(x) + 2, sc = 0.7 + hash(k * 5) * 0.6;
        _silhouette(ctx, d, x, y, sc);
    }
    ctx.fillStyle = st.hill;
    ctx.beginPath(); ctx.moveTo(0, H);
    const hy2 = x => base + 26 - 22 * (0.6 * Math.sin((x + off * 1.4) * 0.011 + 0.9) + 0.4 * Math.sin((x + off * 1.4) * 0.027));
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, hy2(x));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}
function _silhouette(ctx, d, x, y, k) {
    ctx.beginPath();
    if (d === 'field') { ctx.arc(x, y - 22 * k, 13 * k, 0, TAU); ctx.arc(x - 9 * k, y - 14 * k, 9 * k, 0, TAU); ctx.arc(x + 9 * k, y - 14 * k, 9 * k, 0, TAU); ctx.rect(x - 2 * k, y - 10 * k, 4 * k, 12 * k); }
    else if (d === 'dunes') { ctx.rect(x - 3 * k, y - 30 * k, 6 * k, 32 * k); ctx.rect(x - 12 * k, y - 20 * k, 4 * k, 10 * k); ctx.rect(x - 12 * k, y - 13 * k, 10 * k, 4 * k); ctx.rect(x + 8 * k, y - 24 * k, 4 * k, 12 * k); ctx.rect(x + 2 * k, y - 16 * k, 10 * k, 4 * k); }
    else if (d === 'snow') { ctx.moveTo(x, y - 36 * k); ctx.lineTo(x - 11 * k, y - 10 * k); ctx.lineTo(x + 11 * k, y - 10 * k); ctx.closePath(); ctx.moveTo(x, y - 26 * k); ctx.lineTo(x - 14 * k, y); ctx.lineTo(x + 14 * k, y); ctx.closePath(); }
    else if (d === 'moon') { ctx.ellipse(x, y, 18 * k, 5 * k, 0, 0, TAU); }
    else if (d === 'beach' || d === 'jungle') {   // palm trees
        ctx.rect(x - 2 * k, y - 34 * k, 4 * k, 36 * k);
        for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.55; ctx.moveTo(x, y - 34 * k); ctx.quadraticCurveTo(x + Math.cos(a) * 14 * k, y - 34 * k + Math.sin(a) * 14 * k - 4 * k, x + Math.cos(a) * 20 * k, y - 26 * k + Math.sin(a) * 8 * k); ctx.lineTo(x + Math.cos(a) * 12 * k, y - 32 * k); }
    }
    else if (d === 'city') { ctx.rect(x - 9 * k, y - 46 * k, 18 * k, 48 * k); ctx.rect(x - 1 * k, y - 58 * k, 2 * k, 12 * k); }
    else if (d === 'sky') { ctx.arc(x, y - 8 * k, 10 * k, 0, TAU); ctx.arc(x + 10 * k, y - 4 * k, 8 * k, 0, TAU); ctx.arc(x - 10 * k, y - 4 * k, 7 * k, 0, TAU); }
    else { ctx.moveTo(x - 10 * k, y); ctx.lineTo(x - 4 * k, y - 30 * k); ctx.lineTo(x + 2 * k, y - 18 * k); ctx.lineTo(x + 6 * k, y - 26 * k); ctx.lineTo(x + 12 * k, y); ctx.closePath(); }
    ctx.fill();
}

// Props on the track's hill, behind the cart: trees, cacti, pines, rocks, flags.
function _props(ctx, run, sx, sy, s, x0, x1, t) {
    const st = run.stage, d = st.deco, gap = 7;
    for (let k = Math.floor(x0 / gap) - 1; k * gap < x1 + gap; k++) {
        const hsh = hash(k * 3.1 + st.seed);
        if (hsh < 0.5) continue;
        const x = k * gap + hash(k * 1.9) * 3;
        if (Sim.rampAt(st, x) > 0 || Sim.rampAt(st, x + 2) > 0) continue;
        const gx = sx(x), gy = sy(Sim.terrain(st, x)) + s * 0.1, u = s * (0.7 + hash(k * 7) * 0.5);
        ctx.save(); ctx.translate(gx, gy);
        const kind = hash(k * 11);
        if (d === 'field') {
            if (kind < 0.55) {   // round tree
                ctx.fillStyle = '#6b4a2c'; ctx.fillRect(-u * 0.12, -u * 1.4, u * 0.24, u * 1.4);
                ctx.fillStyle = '#3f9a3a'; ctx.beginPath(); ctx.arc(0, -u * 1.9, u * 0.85, 0, TAU); ctx.fill();
                ctx.fillStyle = '#58b54a'; ctx.beginPath(); ctx.arc(-u * 0.25, -u * 2.1, u * 0.5, 0, TAU); ctx.fill();
            } else if (kind < 0.8) {   // bush with flowers
                ctx.fillStyle = '#4ea844'; ctx.beginPath(); ctx.arc(-u * 0.3, -u * 0.3, u * 0.42, 0, TAU); ctx.arc(u * 0.25, -u * 0.35, u * 0.48, 0, TAU); ctx.fill();
                ctx.fillStyle = '#ff7aa8'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc((hash(k + i) - 0.5) * u, -u * (0.25 + hash(k * i + 2) * 0.5), u * 0.08, 0, TAU); ctx.fill(); }
            } else {   // a balloon on a string
                const by = -u * (2.6 + Math.sin(t * 1.5 + k) * 0.15);
                ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, by); ctx.stroke();
                ctx.fillStyle = ['#ff5d5d', '#ffd23f', '#6ab8ff', '#b46bff'][k & 3]; ctx.beginPath(); ctx.ellipse(0, by - u * 0.35, u * 0.3, u * 0.38, 0, 0, TAU); ctx.fill();
            }
        } else if (d === 'dunes') {
            if (kind < 0.6) {   // saguaro
                ctx.fillStyle = '#3f8f4a'; _rr(ctx, -u * 0.18, -u * 2, u * 0.36, u * 2, u * 0.18); ctx.fill();
                _rr(ctx, -u * 0.62, -u * 1.45, u * 0.26, u * 0.7, u * 0.13); ctx.fill(); ctx.fillRect(-u * 0.5, -u * 0.9, u * 0.45, u * 0.22);
                _rr(ctx, u * 0.38, -u * 1.65, u * 0.24, u * 0.6, u * 0.12); ctx.fill(); ctx.fillRect(u * 0.1, -u * 1.15, u * 0.4, u * 0.2);
            } else { ctx.fillStyle = '#9b6a3c'; ctx.beginPath(); ctx.ellipse(0, -u * 0.25, u * 0.6, u * 0.35, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.ellipse(-u * 0.15, -u * 0.38, u * 0.3, u * 0.12, 0, 0, TAU); ctx.fill(); }
        } else if (d === 'snow') {
            if (kind < 0.65) {   // pine with snow
                ctx.fillStyle = '#5b3d26'; ctx.fillRect(-u * 0.1, -u * 0.5, u * 0.2, u * 0.5);
                for (let i = 0; i < 3; i++) {
                    const yb = -u * (0.4 + i * 0.6), w = u * (0.8 - i * 0.2);
                    ctx.fillStyle = '#2f6b4a'; ctx.beginPath(); ctx.moveTo(-w, yb); ctx.lineTo(0, yb - u * 0.9); ctx.lineTo(w, yb); ctx.fill();
                    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-w * 0.45, yb - u * 0.5); ctx.lineTo(0, yb - u * 0.9); ctx.lineTo(w * 0.45, yb - u * 0.5); ctx.fill();
                }
            } else {   // snowman
                ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -u * 0.4, u * 0.4, 0, TAU); ctx.arc(0, -u * 1.0, u * 0.28, 0, TAU); ctx.fill();
                ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.moveTo(u * 0.05, -u * 1.0); ctx.lineTo(u * 0.32, -u * 0.96); ctx.lineTo(u * 0.05, -u * 0.92); ctx.fill();
                ctx.fillStyle = '#222'; ctx.fillRect(-u * 0.2, -u * 1.38, u * 0.4, u * 0.1); ctx.fillRect(-u * 0.13, -u * 1.62, u * 0.26, u * 0.26);
            }
        } else if (d === 'moon') {
            if (kind < 0.7) { ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(0, u * 0.05, u * 0.9, u * 0.22, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -u * 0.02, u * 0.95, u * 0.25, 0, Math.PI, 0); ctx.stroke(); }
            else {   // a little flag
                ctx.strokeStyle = '#ddd'; ctx.lineWidth = Math.max(1.5, u * 0.06); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -u * 1.8); ctx.stroke();
                ctx.fillStyle = '#ff5d5d'; ctx.fillRect(0, -u * 1.8, u * 0.7, u * 0.4); ctx.fillStyle = '#fff'; ctx.fillRect(0, -u * 1.66, u * 0.7, u * 0.1);
            }
        } else if (d === 'beach') {
            if (kind < 0.45) {   // palm tree with coconuts
                ctx.strokeStyle = '#8a6136'; ctx.lineWidth = u * 0.22; ctx.lineCap = 'round';
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(u * 0.35, -u * 1.4, u * 0.15, -u * 2.6); ctx.stroke();
                ctx.fillStyle = '#3fae4a';
                for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.62; ctx.beginPath(); ctx.moveTo(u * 0.15, -u * 2.6); ctx.quadraticCurveTo(u * 0.15 + Math.cos(a) * u * 0.9, -u * 2.6 + Math.sin(a) * u * 0.9 - u * 0.2, u * 0.15 + Math.cos(a) * u * 1.4, -u * 2.3 + Math.sin(a) * u * 0.5); ctx.quadraticCurveTo(u * 0.15 + Math.cos(a) * u * 0.7, -u * 2.5 + Math.sin(a) * u * 0.6, u * 0.15, -u * 2.6); ctx.fill(); }
                ctx.fillStyle = '#6b4527'; ctx.beginPath(); ctx.arc(u * 0.05, -u * 2.45, u * 0.12, 0, TAU); ctx.arc(u * 0.28, -u * 2.45, u * 0.12, 0, TAU); ctx.fill();
            } else if (kind < 0.75) {   // beach umbrella and a towel
                ctx.strokeStyle = '#ddd'; ctx.lineWidth = Math.max(1.5, u * 0.07); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(u * 0.1, -u * 1.5); ctx.stroke();
                const c = ['#e0453a', '#2f78d0', '#ffd23f'][k % 3];
                ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-u * 0.8, -u * 1.3); ctx.quadraticCurveTo(u * 0.1, -u * 2.2, u * 1.0, -u * 1.5); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-u * 0.25, -u * 1.42); ctx.quadraticCurveTo(u * 0.1, -u * 2.0, u * 0.4, -u * 1.5); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#ff7aa8'; ctx.fillRect(-u * 0.9, -u * 0.06, u * 0.8, u * 0.08);
            } else {   // lifeguard chair
                ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, u * 0.08);
                ctx.beginPath(); ctx.moveTo(-u * 0.4, 0); ctx.lineTo(-u * 0.25, -u * 1.5); ctx.moveTo(u * 0.4, 0); ctx.lineTo(u * 0.25, -u * 1.5); ctx.moveTo(-u * 0.35, -u * 0.6); ctx.lineTo(u * 0.35, -u * 0.6); ctx.stroke();
                ctx.fillStyle = '#e0453a'; ctx.fillRect(-u * 0.35, -u * 1.6, u * 0.7, u * 0.14); ctx.fillRect(-u * 0.32, -u * 2.2, u * 0.12, u * 0.6);
            }
        } else if (d === 'jungle') {
            if (kind < 0.5) {   // a big jungle tree with vines
                ctx.fillStyle = '#5a3d26'; ctx.fillRect(-u * 0.18, -u * 2.4, u * 0.36, u * 2.4);
                ctx.fillStyle = '#1f6e35'; ctx.beginPath(); ctx.ellipse(0, -u * 2.7, u * 1.2, u * 0.7, 0, 0, TAU); ctx.fill();
                ctx.fillStyle = '#2f9a3c'; ctx.beginPath(); ctx.ellipse(-u * 0.35, -u * 2.95, u * 0.7, u * 0.4, 0, 0, TAU); ctx.fill();
                ctx.strokeStyle = '#2f7a46'; ctx.lineWidth = Math.max(1, u * 0.05);
                for (const vx of [-0.8, 0.5, 0.9]) { ctx.beginPath(); ctx.moveTo(u * vx, -u * 2.4); ctx.quadraticCurveTo(u * (vx + 0.1), -u * 1.6, u * vx, -u * (1.1 + hash(k + vx) * 0.5)); ctx.stroke(); }
            } else if (kind < 0.8) {   // ferns
                ctx.fillStyle = '#3fae4a';
                for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.45; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(a) * u * 0.6, Math.sin(a) * u * 0.9, Math.cos(a) * u * 1.0, Math.sin(a) * u * 0.6); ctx.quadraticCurveTo(Math.cos(a) * u * 0.4, Math.sin(a) * u * 0.5, 0, 0); ctx.fill(); }
            } else {   // a parrot on a post
                ctx.fillStyle = '#6b4527'; ctx.fillRect(-u * 0.07, -u * 1.2, u * 0.14, u * 1.2);
                ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.ellipse(0, -u * 1.45, u * 0.16, u * 0.26, 0.2, 0, TAU); ctx.fill();
                ctx.fillStyle = '#2f78d0'; ctx.beginPath(); ctx.ellipse(-u * 0.08, -u * 1.38, u * 0.08, u * 0.2, 0.4, 0, TAU); ctx.fill();
                ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(u * 0.12, -u * 1.62); ctx.lineTo(u * 0.25, -u * 1.56); ctx.lineTo(u * 0.12, -u * 1.52); ctx.fill();
            }
        } else if (d === 'city') {
            if (kind < 0.4) {   // a rooftop water tower
                ctx.strokeStyle = '#2b2f3a'; ctx.lineWidth = Math.max(1.5, u * 0.07);
                ctx.beginPath(); ctx.moveTo(-u * 0.35, 0); ctx.lineTo(-u * 0.3, -u * 0.9); ctx.moveTo(u * 0.35, 0); ctx.lineTo(u * 0.3, -u * 0.9); ctx.stroke();
                ctx.fillStyle = '#7a5233'; _rr(ctx, -u * 0.45, -u * 1.9, u * 0.9, u * 1.0, u * 0.12); ctx.fill();
                ctx.fillStyle = '#5e3a20'; ctx.beginPath(); ctx.moveTo(-u * 0.5, -u * 1.9); ctx.lineTo(0, -u * 2.3); ctx.lineTo(u * 0.5, -u * 1.9); ctx.fill();
            } else if (kind < 0.7) {   // a neon sign on legs
                const c = ['#ff4fd8', '#4fe3ff', '#ffe14f'][k % 3];
                ctx.strokeStyle = '#2b2f3a'; ctx.lineWidth = Math.max(1.5, u * 0.06); ctx.beginPath(); ctx.moveTo(-u * 0.5, 0); ctx.lineTo(-u * 0.5, -u * 1.2); ctx.moveTo(u * 0.5, 0); ctx.lineTo(u * 0.5, -u * 1.2); ctx.stroke();
                ctx.fillStyle = '#1a1336'; _rr(ctx, -u * 0.8, -u * 1.9, u * 1.6, u * 0.75, u * 0.1); ctx.fill();
                ctx.strokeStyle = c; ctx.lineWidth = Math.max(1.5, u * 0.07); ctx.shadowColor = c; ctx.shadowBlur = u * 0.4;
                ctx.font = `900 ${u * 0.5}px "Bebas Neue",Nunito,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = c;
                ctx.fillText(['EAT', 'WC', 'GO!', 'OPEN'][k & 3], 0, -u * 1.52); ctx.shadowBlur = 0; ctx.textBaseline = 'alphabetic';
            } else {   // air conditioner and an antenna
                ctx.fillStyle = '#9aa1b2'; ctx.fillRect(-u * 0.5, -u * 0.55, u * 0.8, u * 0.55);
                ctx.strokeStyle = '#6f7688'; ctx.lineWidth = Math.max(1, u * 0.04); ctx.beginPath(); ctx.arc(-u * 0.1, -u * 0.28, u * 0.18, 0, TAU); ctx.stroke();
                ctx.strokeStyle = '#c9cfe0'; ctx.beginPath(); ctx.moveTo(u * 0.5, 0); ctx.lineTo(u * 0.5, -u * 1.8); ctx.moveTo(u * 0.3, -u * 1.5); ctx.lineTo(u * 0.7, -u * 1.5); ctx.stroke();
                ctx.fillStyle = Math.sin(t * 3 + k) > 0 ? '#ff5d5d' : '#7a2d2d'; ctx.beginPath(); ctx.arc(u * 0.5, -u * 1.85, u * 0.06, 0, TAU); ctx.fill();
            }
        } else if (d === 'sky') {
            if (kind < 0.5) {   // a crystal
                const c = ['#9fe8ff', '#d3a6ff', '#ffb3de'][k % 3];
                ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, -u * 1.5); ctx.lineTo(u * 0.3, -u * 0.5); ctx.lineTo(0, 0); ctx.lineTo(-u * 0.3, -u * 0.5); ctx.closePath(); ctx.fill();
                ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.moveTo(0, -u * 1.5); ctx.lineTo(u * 0.1, -u * 0.6); ctx.lineTo(-u * 0.12, -u * 0.5); ctx.closePath(); ctx.fill();
            } else if (kind < 0.8) {   // round pink tree
                ctx.fillStyle = '#8a6136'; ctx.fillRect(-u * 0.1, -u * 1.1, u * 0.2, u * 1.1);
                ctx.fillStyle = '#ffb3de'; ctx.beginPath(); ctx.arc(0, -u * 1.5, u * 0.6, 0, TAU); ctx.fill();
                ctx.fillStyle = '#ffd3ec'; ctx.beginPath(); ctx.arc(-u * 0.2, -u * 1.65, u * 0.3, 0, TAU); ctx.fill();
            } else {   // a windsock
                ctx.strokeStyle = '#ddd'; ctx.lineWidth = Math.max(1.5, u * 0.06); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -u * 1.8); ctx.stroke();
                const fl = Math.sin(t * 4 + k) * u * 0.08;
                ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.moveTo(0, -u * 1.8); ctx.lineTo(u * 0.9, -u * 1.7 + fl); ctx.lineTo(u * 0.9, -u * 1.55 + fl); ctx.lineTo(0, -u * 1.5); ctx.fill();
                ctx.fillStyle = '#fff'; ctx.fillRect(u * 0.3, -u * 1.76 + fl * 0.4, u * 0.18, u * 0.26);
            }
        } else {
            if (kind < 0.6) { ctx.fillStyle = '#1e1416'; ctx.beginPath(); ctx.moveTo(-u * 0.6, 0); ctx.lineTo(-u * 0.25, -u * 1.5); ctx.lineTo(u * 0.1, -u * 0.9); ctx.lineTo(u * 0.3, -u * 1.3); ctx.lineTo(u * 0.6, 0); ctx.fill(); }
            else {   // bubbling lava pool
                const lg = ctx.createLinearGradient(0, -u * 0.2, 0, u * 0.1); lg.addColorStop(0, '#ffd04a'); lg.addColorStop(1, '#e2552c');
                ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(0, -u * 0.02, u * 0.9, u * 0.2, 0, 0, TAU); ctx.fill();
                ctx.fillStyle = '#ffe58a'; ctx.beginPath(); ctx.arc(u * 0.3 * Math.sin(t + k), -u * (0.1 + 0.08 * Math.abs(Math.sin(t * 3 + k))), u * 0.08, 0, TAU); ctx.fill();
            }
        }
        ctx.restore();
    }
}

function _startFinish(ctx, run, sx, sy, s, x0, x1) {
    const st = run.stage;
    const gate = (x, label, col) => {
        if (x < x0 - 6 || x > x1 + 6) return;
        const gy = sy(Sim.ground(st, x)), px = sx(x), w = s * 5.2, h = s * 4.4;
        ctx.fillStyle = '#5b6370'; ctx.fillRect(px - w / 2 - s * 0.15, gy - h, s * 0.3, h); ctx.fillRect(px + w / 2 - s * 0.15, gy - h, s * 0.3, h);
        _rr(ctx, px - w / 2 - s * 0.3, gy - h - s * 0.9, w + s * 0.6, s * 1.1, s * 0.2); ctx.fillStyle = col; ctx.fill();
        const c = s * 0.28;
        for (let q = 0; q < Math.floor((w + s * 0.6) / c); q++) { ctx.fillStyle = q % 2 ? '#222' : '#fff'; ctx.fillRect(px - w / 2 - s * 0.3 + q * c, gy - h + s * 0.2, c, c); }
        ctx.fillStyle = '#fff'; ctx.font = `900 ${s * 0.8}px "Bebas Neue",Nunito,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, px, gy - h - s * 0.33); ctx.textBaseline = 'alphabetic';
    };
    gate(run.x0 + 1, 'START', '#2f78d0');
    gate(run.x0 + st.len, 'FINISH', '#e0453a');
}

function _ramps(ctx, run, sx, sy, s, x0, x1) {
    const st = run.stage;
    for (const k of Sim.ramps(st)) {
        const lip = k.x + k.len;
        if (lip + 2 < x0 || k.x > x1) continue;
        // Support posts under the deck.
        ctx.fillStyle = '#6e4626';
        for (let u = 1.5; u < k.len; u += 2.2) {
            const x = k.x + u, top = sy(Sim.ground(st, x)), bot = sy(Sim.terrain(st, x));
            if (bot - top > 3) ctx.fillRect(sx(x) - s * 0.12, top, s * 0.24, bot - top);
        }
        // Cross braces.
        ctx.strokeStyle = 'rgba(80,50,25,.9)'; ctx.lineWidth = Math.max(1.5, s * 0.08);
        ctx.beginPath();
        for (let u = 1.5; u + 2.2 < k.len; u += 2.2) {
            const xa = k.x + u, xb = xa + 2.2;
            ctx.moveTo(sx(xa), sy(Sim.ground(st, xa))); ctx.lineTo(sx(xb), sy(Sim.terrain(st, xb)) - s * 0.1);
        }
        ctx.stroke();
        // The deck: a thick plank surface with plank seams.
        ctx.beginPath();
        for (let u = 0; u <= k.len; u += 0.3) { const x = k.x + u; ctx[u ? 'lineTo' : 'moveTo'](sx(x), sy(Sim.ground(st, x))); }
        for (let u = k.len; u >= 0; u -= 0.3) { const x = k.x + u; ctx.lineTo(sx(x), sy(Sim.ground(st, x)) + s * 0.32); }
        ctx.closePath(); ctx.fillStyle = '#c98a4b'; ctx.fill();
        ctx.lineWidth = Math.max(1, s * 0.04); ctx.strokeStyle = '#8a5a2c'; ctx.stroke();
        for (let u = 0.9; u < k.len; u += 0.9) { const x = k.x + u, y = sy(Sim.ground(st, x)); ctx.beginPath(); ctx.moveTo(sx(x), y); ctx.lineTo(sx(x), y + s * 0.32); ctx.stroke(); }
        // Lip: hazard stripes and a chevron sign.
        const ly = sy(k.h + Sim.terrain(st, lip));
        ctx.save(); ctx.beginPath(); ctx.rect(sx(lip) - s * 0.25, ly - s * 0.05, s * 0.5, sy(Sim.terrain(st, lip)) - ly + s * 0.1); ctx.clip();
        for (let i = -6; i < 20; i++) { ctx.fillStyle = i % 2 ? '#222' : '#f2b632'; ctx.beginPath(); const y = ly + i * s * 0.3; ctx.moveTo(sx(lip) - s * 0.3, y); ctx.lineTo(sx(lip) + s * 0.3, y - s * 0.3); ctx.lineTo(sx(lip) + s * 0.3, y); ctx.lineTo(sx(lip) - s * 0.3, y + s * 0.3); ctx.fill(); }
        ctx.restore();
        const sxp = sx(k.x - 1.5), syp = sy(Sim.terrain(st, k.x - 1.5));
        ctx.fillStyle = '#5b6370'; ctx.fillRect(sxp - s * 0.06, syp - s * 1.6, s * 0.12, s * 1.6);
        _rr(ctx, sxp - s * 0.55, syp - s * 2.3, s * 1.1, s * 0.75, s * 0.12); ctx.fillStyle = '#f2b632'; ctx.fill();
        ctx.strokeStyle = '#222'; ctx.lineWidth = Math.max(2, s * 0.1); ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(sxp - s * 0.3, syp - s * 2.1); ctx.lineTo(sxp - s * 0.05, syp - s * 1.92); ctx.lineTo(sxp - s * 0.3, syp - s * 1.74);
        ctx.moveTo(sxp + s * 0.05, syp - s * 2.1); ctx.lineTo(sxp + s * 0.3, syp - s * 1.92); ctx.lineTo(sxp + s * 0.05, syp - s * 1.74); ctx.stroke();
    }
}

// The gaps: what's down in each (a pond, quicksand, an ice crevasse, a crater, lava) up to the line where it ends a run,
// and a sign over the gap with how wide it is.
const PIT = {
    pond: { fill: '#3f9ad8', deep: '#1f5f9c', top: '#dff6ff' }, sand: { fill: '#d9a45e', deep: '#a8743a', top: '#f2cf86' },
    ice: { fill: '#bfe6f7', deep: '#7fb4d8', top: '#ffffff' }, crater: { fill: '#1a1d33', deep: '#0b0d1a', top: '#6e7399' },
    lava: { fill: '#ff5a1f', deep: '#b8240c', top: '#ffd23a' },
    sea: { fill: '#1fa3d8', deep: '#0c5f96', top: '#e6fbff' }, river: { fill: '#4b9a7a', deep: '#21543f', top: '#bff0d6' },
    street: { fill: '#2a2440', deep: '#0e0b1c', top: '#ff4fd8' }, cloud: { fill: '#ffffff', deep: '#d8e6ff', top: '#ffffff' },
};
function _pits(ctx, run, sx, sy, s, x0, x1, t) {
    const st = run.stage, look = PIT[st.pit] || PIT.pond;
    for (const g of Sim.gaps(st)) {
        if (g.x1 < x0 - 2 || g.x0 > x1 + 2) continue;
        const surf = g.rim - 2.5, bot = g.rim - Sim.PIT_D - 1;
        const gr = ctx.createLinearGradient(0, sy(surf), 0, sy(bot)); gr.addColorStop(0, look.fill); gr.addColorStop(1, look.deep);
        ctx.fillStyle = gr; ctx.fillRect(sx(g.x0 - 0.2), sy(surf), sx(g.x1 + 0.2) - sx(g.x0 - 0.2), sy(bot) - sy(surf));
        // the surface: waves (pond, lava), swirls (sand), cracks (ice), glints (crater)
        ctx.strokeStyle = look.top; ctx.lineWidth = Math.max(1.5, s * 0.08); ctx.beginPath();
        for (let x = g.x0; x <= g.x1; x += 0.5) { const y = surf + (st.pit === 'ice' || st.pit === 'crater' ? 0 : Math.sin(x * 1.3 + t * 2.4) * 0.12); ctx[x === g.x0 ? 'moveTo' : 'lineTo'](sx(x), sy(y)); }
        ctx.stroke();
        if (st.pit === 'lava') { ctx.fillStyle = 'rgba(255,210,58,.55)'; for (let k = 0; k < (g.x1 - g.x0) / 3; k++) { const x = g.x0 + 1.5 + k * 3 + Math.sin(k * 7.1) * 0.8, y = surf - 0.4 - (((t * 0.6 + k * 0.37) % 1) * 1.2); ctx.beginPath(); ctx.arc(sx(x), sy(y), s * 0.12, 0, TAU); ctx.fill(); } }
        if (st.pit === 'ice') { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = Math.max(1, s * 0.04); for (let k = 0; k < (g.x1 - g.x0) / 4; k++) { const x = g.x0 + 2 + k * 4; ctx.beginPath(); ctx.moveTo(sx(x), sy(surf)); ctx.lineTo(sx(x + 0.6), sy(surf - 1.2)); ctx.lineTo(sx(x + 0.2), sy(surf - 2.4)); ctx.stroke(); } }
        if (st.pit === 'river') {   // a crocodile's eyes and snout
            const cx = (g.x0 + g.x1) / 2 + Math.sin(t * 0.5) * (g.x1 - g.x0) * 0.25;
            ctx.fillStyle = '#2f6b3a'; ctx.beginPath(); ctx.ellipse(sx(cx), sy(surf), s * 1.2, s * 0.25, 0, Math.PI, 0); ctx.fill();
            ctx.fillStyle = '#ffe14f'; for (const ex of [-0.7, -0.3]) { ctx.beginPath(); ctx.arc(sx(cx + ex), sy(surf + 0.22), s * 0.12, 0, TAU); ctx.fill(); }
        }
        if (st.pit === 'street') {   // cars' lights far below
            for (let k = 0; k < (g.x1 - g.x0) / 7; k++) { const x = g.x0 + ((t * (k % 2 ? 6 : -5) + k * 9) % (g.x1 - g.x0) + (g.x1 - g.x0)) % (g.x1 - g.x0); ctx.fillStyle = k % 2 ? '#ffe58a' : '#ff5d5d'; ctx.fillRect(sx(x), sy(bot + 2), Math.max(3, s * 0.4), Math.max(2, s * 0.15)); }
        }
        if (st.pit === 'cloud') {   // puffy cloud tops instead of a flat surface
            ctx.fillStyle = '#ffffff'; for (let x = g.x0 + 1; x < g.x1; x += 3) { ctx.beginPath(); ctx.arc(sx(x), sy(surf + 0.2 + Math.sin(x + t) * 0.15), s * 1.6, 0, TAU); ctx.fill(); }
        }
        if (st.pit === 'crater') { ctx.fillStyle = 'rgba(190,200,255,.6)'; for (let k = 0; k < (g.x1 - g.x0) / 5; k++) { const x = g.x0 + 2 + k * 5 + Math.sin(k * 3.3), y = surf - 2 - Math.abs(Math.sin(k * 1.7)) * 6; ctx.fillRect(sx(x), sy(y), Math.max(2, s * 0.08), Math.max(2, s * 0.08)); } }
        // the sign: how wide, on a post at the near edge
        const px = sx(g.x0 - 0.4), py = sy(g.rim), w = s * 2.6, h = s * 0.9;
        ctx.fillStyle = '#7a5233'; ctx.fillRect(px - s * 0.06, py - s * 2.2, s * 0.12, s * 2.2);
        ctx.fillStyle = '#fff4dc'; ctx.strokeStyle = '#2b1d33'; ctx.lineWidth = Math.max(1.5, s * 0.06);
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px - w / 2, py - s * 2.9, w, h, s * 0.15) : ctx.rect(px - w / 2, py - s * 2.9, w, h); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2b1d33'; ctx.font = `bold ${Math.max(10, Math.round(s * 0.5))}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`↔ ${Math.round(g.x1 - g.x0)} m`, px, py - s * 2.9 + h / 2);
    }
}
function _signs(ctx, run, sx, sy, s, x0, x1, best) {
    const st = run.stage;
    ctx.font = `900 ${Math.max(11, s * 0.42)}px "Bebas Neue",Nunito,system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let m = Math.ceil((x0 - run.x0) / 50) * 50; m + run.x0 <= x1; m += 50) {
        if (m <= 0 || m >= st.len) continue;
        const x = m + run.x0;
        if (Sim.rampAt(st, x) > 0) continue;
        const gy = sy(Sim.ground(st, x));
        ctx.fillStyle = '#5b6370'; ctx.fillRect(sx(x) - s * 0.05, gy - s * 1.3, s * 0.1, s * 1.3);
        _rr(ctx, sx(x) - s * 0.62, gy - s * 1.85, s * 1.24, s * 0.58, s * 0.1); ctx.fillStyle = '#fff'; ctx.fill();
        ctx.fillStyle = '#1c2a38'; ctx.fillText(`${m} m`, sx(x), gy - s * 1.55);
    }
    // Your best on this stage: a dashed pole and a ribbon.
    if (best > 10 && best < st.len) {
        const x = run.x0 + best;
        if (x > x0 && x < x1) {
            const gy = sy(Sim.ground(st, x));
            ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(2, s * 0.08); ctx.setLineDash([s * 0.3, s * 0.2]);
            ctx.beginPath(); ctx.moveTo(sx(x), gy); ctx.lineTo(sx(x), gy - s * 3.2); ctx.stroke(); ctx.setLineDash([]);
            _rr(ctx, sx(x) - s * 0.9, gy - s * 3.8, s * 1.8, s * 0.62, s * 0.12); ctx.fillStyle = '#ffd23f'; ctx.fill();
            ctx.fillStyle = '#3a2a00'; ctx.fillText('BEST', sx(x), gy - s * 3.48);
        }
    }
    ctx.textBaseline = 'alphabetic';
}

function _pickups(ctx, run, sx, sy, s, x0, x1) {
    for (const c of run.cans) {
        if (c.got || c.x < x0 || c.x > x1) continue;
        const px = sx(c.x), py = sy(c.y + Math.sin(run.t * 3 + c.x) * 0.1), u = s * 0.42;
        const glow = ctx.createRadialGradient(px, py, u * 0.4, px, py, u * 2.4);
        glow.addColorStop(0, 'rgba(255,120,90,.45)'); glow.addColorStop(1, 'rgba(255,120,90,0)');
        ctx.fillStyle = glow; ctx.fillRect(px - u * 2.4, py - u * 2.4, u * 4.8, u * 4.8);
        ctx.fillStyle = '#c3281f'; _rr(ctx, px - u, py - u * 1.15, u * 2, u * 2.4, u * 0.3); ctx.fill();
        ctx.fillStyle = '#e94538'; _rr(ctx, px - u * 0.85, py - u * 1.0, u * 1.3, u * 2.1, u * 0.25); ctx.fill();
        ctx.strokeStyle = '#7a1f1a'; ctx.lineWidth = Math.max(2, u * 0.18);
        ctx.beginPath(); ctx.moveTo(px - u * 0.7, py - u * 1.2); ctx.lineTo(px - u * 0.7, py - u * 1.55); ctx.lineTo(px + u * 0.1, py - u * 1.55); ctx.lineTo(px + u * 0.1, py - u * 1.2); ctx.stroke();
        ctx.fillStyle = '#f2b632'; ctx.fillRect(px + u * 0.35, py - u * 1.6, u * 0.4, u * 0.45);
        ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(1.5, u * 0.12);
        ctx.beginPath(); ctx.moveTo(px - u * 0.6, py - u * 0.6); ctx.lineTo(px + u * 0.6, py + u * 0.8); ctx.moveTo(px + u * 0.6, py - u * 0.6); ctx.lineTo(px - u * 0.6, py + u * 0.8); ctx.stroke();
    }
    for (const c of run.coinsList) {
        if (c.got || c.x < x0 || c.x > x1) continue;
        const px = sx(c.x), py = sy(c.y + (c.sky ? Math.sin(run.t * 2 + c.x) * 0.12 : 0)), r = s * (c.sky ? 0.36 : 0.3), sq = Math.max(0.22, Math.abs(Math.cos(run.t * 3.5 + c.x * 0.7)));
        if (c.sky) { ctx.fillStyle = 'rgba(190,230,255,.35)'; ctx.beginPath(); ctx.arc(px, py, r * 1.6, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#b07812'; ctx.beginPath(); ctx.ellipse(px, py, r * sq, r, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffd34a'; ctx.beginPath(); ctx.ellipse(px - r * 0.06 * sq, py, r * 0.82 * sq, r * 0.82, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffeaa0'; ctx.beginPath(); ctx.ellipse(px - r * 0.25 * sq, py - r * 0.28, r * 0.22 * sq, r * 0.3, 0, 0, TAU); ctx.fill();
        if (sq > 0.5) { ctx.fillStyle = '#c8901a'; ctx.font = `900 ${r * 1.1}px Nunito,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', px, py + r * 0.05); ctx.textBaseline = 'alphabetic'; }
    }
}

function _parts(ctx, fx, sx, sy, s, front) {
    for (const p of fx.parts) {
        const isFront = p.k === 'spark' || p.k === 'star' || p.k === 'tp' || p.amb;
        if (!!isFront !== front) continue;
        const k = p.t / p.life, px = sx(p.x), py = sy(p.y);
        if (p.k === 'smoke') {
            ctx.fillStyle = `${p.c}${(0.45 * (1 - k)).toFixed(3)})`;
            ctx.beginPath(); ctx.arc(px, py, Math.max(0.5, s * p.r * (1 + k * 2.5)), 0, TAU); ctx.fill();
        } else if (p.k === 'dust') {
            ctx.globalAlpha = 0.7 * (1 - k); ctx.fillStyle = p.c;
            ctx.beginPath(); ctx.arc(px, py, Math.max(0.5, s * p.r * (0.6 + k)), 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
        } else if (p.k === 'tp') {
            ctx.save(); ctx.translate(px, py); ctx.rotate(p.t * (p.spin || 3));
            ctx.fillStyle = '#fff'; ctx.fillRect(-s * 0.18, -s * 0.12, s * 0.36, s * 0.24); ctx.fillStyle = '#c7ccd6'; ctx.beginPath(); ctx.arc(0, 0, s * 0.06, 0, TAU); ctx.fill();
            ctx.restore();
        } else if (p.k === 'star') {
            ctx.globalAlpha = 1 - k; ctx.fillStyle = p.c; _star(ctx, px, py, s * p.r * (1.2 - k * 0.5), p.t * 6); ctx.fill(); ctx.globalAlpha = 1;
        } else {
            ctx.globalAlpha = p.amb ? 0.9 : 1 - k; ctx.fillStyle = p.c;
            ctx.beginPath(); ctx.arc(px, py, Math.max(1, s * p.r), 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
        }
    }
}

function _star(ctx, x, y, r, a) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, q = a + (i / 10) * TAU; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(q) * rr, y + Math.sin(q) * rr); }
    ctx.closePath();
}

function _rr(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ---- the cart -------------------------------------------------------------------
/**
 * Draw the cart with its body centre at screen (px, py), s px per metre, tilted a (radians, CCW).
 * `run` may be a live run or a look { lv, wingOut, prop, boosting } (the garage preview,
 * which has no wheel physics: the wheels sit under the axles).
 */
export function drawCart(ctx, run, px, py, s, a, opts = {}) {
    const lv = run.lv || {}, st = Sim.stats(lv, run.veh), t = opts.t != null ? opts.t : (run.t || 0), vl = VLOOK[run.veh] || VLOOK.classic;
    const wingOut = run.wingOut != null ? run.wingOut : 0;
    const ca = Math.cos(a), sa = Math.sin(a);
    const live = !!run.body;
    // Where a body-frame point (metres) lands on screen.
    const P = (lx, ly) => [px + (lx * ca - ly * sa) * s, py - (lx * sa + ly * ca) * s];
    // Wheel positions: live physics, or straight under the anchors.
    const wpos = Sim.ANCH.map(([lx, ly], i) => {
        if (live) { const w = run.wheels[i]; return [px + (w.x - run.body.x) * s, py - (w.y - run.body.y) * s, w.ang]; }
        const [qx, qy] = P(lx, ly - 0.47);
        return [qx, qy, t * 3];
    });
    // Struts with coil springs.
    ctx.lineCap = 'round';
    Sim.ANCH.forEach(([lx, ly], i) => {
        const [ax, ay] = P(lx, ly);
        ctx.lineWidth = s * 0.16; ctx.strokeStyle = '#3b414c';
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(wpos[i][0], wpos[i][1]); ctx.stroke();
        ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.strokeStyle = '#f2b632';
        ctx.beginPath();
        for (let k = 0; k <= 8; k++) { const f = k / 8, x = mix(ax, wpos[i][0], f), y = mix(ay, wpos[i][1], f), off = (k % 2 ? 1 : -1) * s * 0.11; ctx[k ? 'lineTo' : 'moveTo'](x + off * ca, y + off * sa); }
        ctx.stroke();
    });

    ctx.save(); ctx.translate(px, py); ctx.rotate(-a); ctx.scale(s, -s);
    ctx.lineJoin = 'round';
    // Wings: they slide out to full length once the cart leaves the ground (the glider's are drawn at most 4 m a side).
    const half = Math.min(4, 0.55 + st.span * (0.35 + 0.65 * wingOut) * 0.8);
    if (vl.wings === 'glider') {
        // A long tail boom with a T-tail.
        ctx.fillStyle = '#c4ccd8'; _rr(ctx, -2.3, 0.9, 1.75, 0.14, 0.07); ctx.fill();
        ctx.fillStyle = vl.trim; ctx.beginPath(); ctx.moveTo(-2.25, 0.98); ctx.lineTo(-2.45, 1.75); ctx.lineTo(-2.15, 1.75); ctx.lineTo(-1.85, 1.0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff'; _rr(ctx, -2.75, 1.7, 0.95, 0.1, 0.05); ctx.fill();
    } else {
        // Tail fin on the back of the roof.
        ctx.fillStyle = vl.trim; ctx.beginPath(); ctx.moveTo(-0.55, 1.2); ctx.lineTo(-1.05, 1.95); ctx.lineTo(-0.78, 1.95); ctx.lineTo(-0.3, 1.25); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-0.84, 1.68); ctx.lineTo(-0.97, 1.86); ctx.lineTo(-0.83, 1.86); ctx.lineTo(-0.7, 1.68); ctx.closePath(); ctx.fill();
    }
    if (vl.wings === 'delta') {
        // A rear spoiler on two posts, and twin chrome exhausts.
        ctx.fillStyle = '#3b414c'; ctx.fillRect(-1.2, -0.12, 0.07, 0.55); ctx.fillRect(-0.95, -0.12, 0.07, 0.55);
        ctx.fillStyle = vl.dark; _rr(ctx, -1.45, 0.38, 0.75, 0.16, 0.06); ctx.fill();
        ctx.fillStyle = '#c7ced8'; _rr(ctx, -1.55, -0.36, 0.5, 0.1, 0.05); ctx.fill(); _rr(ctx, -1.55, -0.22, 0.5, 0.1, 0.05); ctx.fill();
    }
    if (vl.wings === 'stub') {
        // A roll cage over the potty and a bull bar on the nose.
        ctx.strokeStyle = '#3b414c'; ctx.lineWidth = 0.09; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-0.95, -0.1); ctx.lineTo(-0.85, 1.65); ctx.lineTo(0.85, 1.65); ctx.lineTo(0.95, -0.1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(1.2, -0.45); ctx.lineTo(1.42, -0.1); ctx.lineTo(1.3, 0.3); ctx.stroke();
    }
    // Rocket under the deck at the back.
    if (lv.rocket) {
        ctx.fillStyle = '#b9c0ca'; _rr(ctx, -1.85, -0.44, 0.95, 0.32, 0.12); ctx.fill();
        ctx.fillStyle = '#e04a3a'; ctx.beginPath(); ctx.moveTo(-0.9, -0.44); ctx.lineTo(-0.7, -0.28); ctx.lineTo(-0.9, -0.12); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-1.75, -0.12); ctx.lineTo(-1.95, 0.02); ctx.lineTo(-1.55, -0.12); ctx.fill();
        ctx.fillStyle = '#3b414c'; ctx.fillRect(-1.95, -0.4, 0.12, 0.24);
        if (run.boosting) {
            const f = 1.2 + Math.sin(t * 60) * 0.25;
            ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.moveTo(-1.95, -0.42); ctx.quadraticCurveTo(-1.95 - f * 0.7, -0.28, -1.95 - f * 1.4, -0.28); ctx.quadraticCurveTo(-1.95 - f * 0.7, -0.28, -1.95, -0.14); ctx.fill();
            ctx.fillStyle = '#fff3a8'; ctx.beginPath(); ctx.moveTo(-1.95, -0.36); ctx.quadraticCurveTo(-1.95 - f * 0.4, -0.28, -1.95 - f * 0.7, -0.28); ctx.quadraticCurveTo(-1.95 - f * 0.4, -0.28, -1.95, -0.2); ctx.fill();
        }
    }
    // The cart deck: steel with rivets and a hazard stripe.
    ctx.fillStyle = '#2f3540'; _rr(ctx, -1.3, -0.52, 2.6, 0.44, 0.12); ctx.fill();
    ctx.fillStyle = '#4a525f'; _rr(ctx, -1.3, -0.24, 2.6, 0.14, 0.06); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.rect(-1.25, -0.44, 2.5, 0.14); ctx.clip();
    for (let x = -1.4; x < 1.4; x += 0.24) { ctx.fillStyle = '#f2b632'; ctx.beginPath(); ctx.moveTo(x, -0.44); ctx.lineTo(x + 0.12, -0.44); ctx.lineTo(x + 0.26, -0.3); ctx.lineTo(x + 0.14, -0.3); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#8b94a3'; for (const x of [-1.15, -0.4, 0.4, 1.15]) { ctx.beginPath(); ctx.arc(x, -0.17, 0.035, 0, TAU); ctx.fill(); }
    // The potty: body, ribs, roof, door.
    const blue = vl.body, dark = vl.dark, light = vl.light;
    ctx.fillStyle = dark; _rr(ctx, -0.66, -0.1, 1.32, 1.6, 0.1); ctx.fill();
    ctx.fillStyle = blue; _rr(ctx, -0.6, -0.1, 1.2, 1.56, 0.08); ctx.fill();
    ctx.fillStyle = light; ctx.fillRect(-0.56, -0.06, 0.08, 1.46);
    ctx.fillStyle = 'rgba(0,0,0,.12)'; for (const x of [-0.42, 0.42]) ctx.fillRect(x - 0.025, -0.08, 0.05, 1.48);
    ctx.fillStyle = vl.roof; ctx.beginPath(); ctx.moveTo(-0.74, 1.44); ctx.lineTo(0.74, 1.44); ctx.quadraticCurveTo(0.6, 1.78, 0, 1.8); ctx.quadraticCurveTo(-0.6, 1.78, -0.74, 1.44); ctx.fill();
    ctx.fillStyle = '#c7d4e4'; ctx.fillRect(-0.74, 1.4, 1.48, 0.08);
    ctx.fillStyle = '#6f7f94'; ctx.fillRect(-0.12, 1.78, 0.24, 0.1);   // vent stack
    ctx.fillStyle = dark; _rr(ctx, -0.34, 0.0, 0.68, 1.28, 0.06); ctx.fill();
    ctx.fillStyle = blue; _rr(ctx, -0.3, 0.04, 0.6, 1.2, 0.05); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(0, 1.02, 0.12, 0, TAU); ctx.fill();   // moon vent
    ctx.fillStyle = blue; ctx.beginPath(); ctx.arc(0.06, 1.05, 0.11, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d7e7f8'; _rr(ctx, 0.17, 0.48, 0.07, 0.24, 0.03); ctx.fill();          // handle
    ctx.fillStyle = '#e0453a'; _rr(ctx, -0.22, 0.2, 0.3, 0.13, 0.03); ctx.fill();          // OCCUPIED tag
    ctx.fillStyle = '#fff'; ctx.fillRect(-0.18, 0.25, 0.22, 0.03);
    // The driver in the side window: leather cap, goggles, a red scarf.
    ctx.fillStyle = '#16365e'; _rr(ctx, 0.44, 0.7, 0.36, 0.42, 0.08); ctx.fill();
    ctx.fillStyle = '#ffd2a8'; ctx.beginPath(); ctx.arc(0.64, 0.9, 0.19, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7a4a24'; ctx.beginPath(); ctx.arc(0.62, 0.95, 0.2, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#9fd2ff'; ctx.strokeStyle = '#3b414c'; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.arc(0.72, 0.94, 0.07, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0.74, 0.96, 0.025, 0, TAU); ctx.fill();
    const flap = Math.sin(t * 18) * 0.06 * (live ? Math.min(1, Math.hypot(run.body.vx, run.body.vy) / 8) : 0.4);
    ctx.fillStyle = '#e0453a';
    ctx.beginPath(); ctx.moveTo(0.5, 0.74); ctx.lineTo(0.8, 0.74); ctx.lineTo(0.78, 0.66); ctx.lineTo(0.5, 0.68); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0.5, 0.74); ctx.quadraticCurveTo(0.2, 0.78 + flap, -0.05, 0.7 + flap * 2); ctx.lineTo(0.0, 0.62 + flap); ctx.quadraticCurveTo(0.22, 0.68, 0.5, 0.68); ctx.fill();
    // Nose cone and propeller on the front.
    ctx.fillStyle = vl.trim; ctx.beginPath(); ctx.moveTo(0.6, 0.38); ctx.quadraticCurveTo(0.98, 0.48, 1.0, 0.56); ctx.quadraticCurveTo(0.98, 0.64, 0.6, 0.74); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(1.0, 0.56, 0.06, 0, TAU); ctx.fill();
    if (run.prop || opts.spin) { ctx.fillStyle = 'rgba(220,225,235,.45)'; ctx.beginPath(); ctx.ellipse(1.04, 0.56, 0.06, 0.46, 0, 0, TAU); ctx.fill(); }
    else { const l = 0.42 * Math.cos(t * 2); ctx.fillStyle = '#4a525f'; _rr(ctx, 1.01, 0.56 - Math.abs(l) - 0.01, 0.06, Math.abs(l) * 2 + 0.02, 0.03); ctx.fill(); }
    if (vl.wings === 'delta') {
        // Flame decal down the potty's side.
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-0.58, 0.12); ctx.quadraticCurveTo(-0.2, 0.2, 0.0, 0.45); ctx.quadraticCurveTo(-0.15, 0.3, -0.3, 0.32); ctx.quadraticCurveTo(-0.1, 0.55, 0.1, 0.62); ctx.quadraticCurveTo(-0.35, 0.6, -0.58, 0.45); ctx.closePath(); ctx.fill();
    }
    if (vl.wings === 'biplane') _wings(ctx, half, wingOut);
    else _wingsOf(ctx, vl, half, wingOut);
    ctx.restore();

    // Wheels: tyre with tread, rim, spokes that turn.
    for (const [wx, wy, ang] of wpos) {
        const r = Sim.R * s;
        ctx.fillStyle = '#1b1d22'; ctx.beginPath(); ctx.arc(wx, wy, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#30343c'; ctx.lineWidth = Math.max(1.5, r * 0.16);
        for (let k = 0; k < 10; k++) { const q = -ang + (k / 10) * TAU; ctx.beginPath(); ctx.moveTo(wx + Math.cos(q) * r * 0.78, wy + Math.sin(q) * r * 0.78); ctx.lineTo(wx + Math.cos(q) * r * 0.98, wy + Math.sin(q) * r * 0.98); ctx.stroke(); }
        ctx.fillStyle = '#c7ced8'; ctx.beginPath(); ctx.arc(wx, wy, r * 0.58, 0, TAU); ctx.fill();
        ctx.fillStyle = vl.rim; ctx.beginPath(); ctx.arc(wx, wy, r * 0.42, 0, TAU); ctx.fill();
        if (vl.wings === 'stub') {   // chunky mud tyre lugs
            ctx.fillStyle = '#30343c';
            for (let k = 0; k < 8; k++) { const q = -ang + (k / 8) * TAU; ctx.beginPath(); ctx.arc(wx + Math.cos(q) * r * 0.96, wy + Math.sin(q) * r * 0.96, r * 0.13, 0, TAU); ctx.fill(); }
        }
        ctx.strokeStyle = '#c7ced8'; ctx.lineWidth = Math.max(1.5, r * 0.12);
        for (let k = 0; k < 5; k++) { const q = -ang + (k / 5) * TAU; ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(q) * r * 0.45, wy + Math.sin(q) * r * 0.45); ctx.stroke(); }
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(wx, wy, r * 0.13, 0, TAU); ctx.fill();
    }
}

// Biplane wings in body frame (metres): a top wing over the roof on struts and a lower
// wing across the deck. `half` is half the wing's drawn length; it grows with the
// Wings upgrade and when the wings slide out in the air.
function _wings(ctx, half, out) {
    const foil = (cx, y, L, th, light) => {
        const x0 = cx - L, x1 = cx + L;
        ctx.fillStyle = light ? '#f6f6f2' : '#d9dcd8';
        ctx.beginPath();
        ctx.moveTo(x0, y + th * 0.15);
        ctx.quadraticCurveTo(x0 + L * 0.2, y + th, cx + L * 0.4, y + th * 0.95);
        ctx.quadraticCurveTo(x1 + th * 0.6, y + th * 0.8, x1, y);
        ctx.quadraticCurveTo(x1 - th * 0.2, y - th * 0.35, cx, y - th * 0.3);
        ctx.lineTo(x0, y - th * 0.1);
        ctx.closePath(); ctx.fill();
        ctx.save(); ctx.clip();
        ctx.fillStyle = '#e0453a';
        for (let k = -2; k <= 2; k++) ctx.fillRect(cx + k * L * 0.38 - 0.05, y - th, 0.1, th * 3);
        ctx.restore();
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.035; ctx.stroke();
    };
    const top = 1.98, low = 0.28;
    // Struts: two pairs between the wings, outside the potty.
    ctx.strokeStyle = '#4a525f'; ctx.lineWidth = 0.06; ctx.lineCap = 'round';
    for (const sx of [-1, 1]) {
        const x = sx * Math.min(half * 0.72, 0.6 + half * 0.4);
        ctx.beginPath(); ctx.moveTo(x, low + 0.05); ctx.lineTo(x + sx * 0.04, top - 0.02); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, low + 0.05); ctx.lineTo(sx * 0.62, top - 0.4); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-0.3, 1.8); ctx.lineTo(-0.3, top); ctx.moveTo(0.3, 1.8); ctx.lineTo(0.3, top); ctx.stroke();
    foil(0.05, low, half * 0.92, 0.17, false);
    foil(0.05, top, half, 0.2, true);
    // Roundel on the top wing once it is out.
    if (out > 0.3) {
        const cx = 0.05 + half * 0.55, r = 0.15;
        ctx.fillStyle = '#2f78d0'; ctx.beginPath(); ctx.ellipse(cx, top + 0.04, r * 1.2, r * 0.55, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(cx, top + 0.04, r * 0.8, r * 0.37, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.ellipse(cx, top + 0.04, r * 0.4, r * 0.18, 0, 0, TAU); ctx.fill();
    }
}

// The other vehicles' wings, body frame (metres). delta: small swept fins low on the deck. stub: short, thick biplane stubs.
// glider: one long slender wing over the roof (a sailplane's).
function _wingsOf(ctx, vl, half, out) {
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.035; ctx.lineJoin = 'round';
    if (vl.wings === 'delta') {
        const L = half * 0.9;
        ctx.fillStyle = '#2a2e36';
        ctx.beginPath(); ctx.moveTo(0.55, 0.05); ctx.lineTo(-0.4 - L * 0.5, -0.02); ctx.lineTo(-0.55 - L * 0.55, 0.28); ctx.lineTo(0.2, 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = vl.rim; ctx.fillRect(-0.3 - L * 0.4, 0.1, L * 0.5, 0.06);
    } else if (vl.wings === 'stub') {
        for (const [y, k] of [[1.95, 1], [0.3, 0.85]]) {
            const L = half * 0.7 * k;
            ctx.fillStyle = y > 1 ? '#e9e3c8' : '#cfc8a8'; _rr(ctx, 0.05 - L, y - 0.13, L * 2, 0.26, 0.12); ctx.fill(); ctx.stroke();
            ctx.fillStyle = vl.dark; ctx.fillRect(0.05 - L + 0.1, y - 0.04, 0.3, 0.08); ctx.fillRect(0.05 + L - 0.4, y - 0.04, 0.3, 0.08);
        }
        ctx.strokeStyle = '#3b414c'; ctx.lineWidth = 0.07;
        for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0.05 + sx * half * 0.45, 0.4); ctx.lineTo(0.05 + sx * half * 0.45, 1.85); ctx.stroke(); }
    } else {
        // Glider: a pylon to a slim wing; the far half is drawn shorter (it points away), the near half full length.
        const y = 2.1, L = half;
        ctx.fillStyle = '#c4ccd8'; ctx.fillRect(-0.08, 1.75, 0.16, 0.36);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(0.25, y + 0.1); ctx.lineTo(0.25 + L, y + 0.03); ctx.quadraticCurveTo(0.35 + L, y, 0.25 + L, y - 0.04); ctx.lineTo(-0.2, y - 0.08);
        ctx.lineTo(-0.2 - L * 0.95, y - 0.04); ctx.quadraticCurveTo(-0.3 - L * 0.95, y, -0.2 - L * 0.95, y + 0.03); ctx.lineTo(-0.2, y + 0.12); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = vl.trim; ctx.fillRect(0.25 + L - 0.45, y - 0.03, 0.4, 0.07); ctx.fillRect(-0.2 - L * 0.95 + 0.05, y - 0.02, 0.4, 0.06);
        if (out > 0.3) { ctx.fillStyle = vl.trim; ctx.beginPath(); ctx.ellipse(0.25 + L * 0.5, y + 0.02, 0.16, 0.06, 0, 0, TAU); ctx.fill(); }
    }
}

// ---- a stage postcard for the garage --------------------------------------------
export function drawThumb(ctx, si, W, H, opts = {}) {
    const st = Sim.STAGES[si], lk = LOOK[st.deco] || LOOK.field;
    // Frame the second ramp of the stage, or its first.
    const rl = Sim.ramps(st), k = rl[1] || rl[0];
    const cx = k ? k.x + k.len - 2 : st.len / 2, s = H / 9;
    const cam = { x: cx, y: Sim.ground(st, cx) + 2.2, s };
    const sx = x => (x - cam.x) * s + W * 0.45, sy = y => H * 0.62 - (y - cam.y) * s;
    _sky(ctx, st, lk, W, H, cam, 1.2);
    _far(ctx, st, lk, W, H, cam);
    _mid(ctx, st, lk, W, H, cam);
    const x0 = cam.x - (W * 0.45) / s - 2, x1 = cam.x + (W * 0.55) / s + 2;
    const fakeRun = { stage: st, x0: 6, t: 1, cans: [], coinsList: [] };
    _props(ctx, fakeRun, sx, sy, s, x0, x1, 1);
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = x0; x <= x1; x += 0.25) ctx.lineTo(sx(x), sy(Sim.terrain(st, x)));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = lk.dirt[0]; ctx.fill();
    ctx.beginPath();
    for (let x = x0; x <= x1; x += 0.25) ctx[x === x0 ? 'moveTo' : 'lineTo'](sx(x), sy(Sim.terrain(st, x)) + s * 0.16);
    ctx.lineWidth = s * 0.36; ctx.strokeStyle = st.top; ctx.stroke();
    _ramps(ctx, fakeRun, sx, sy, s, x0, x1);
    // A cart in mid-flight with its wings out.
    if (k && opts.cart !== false) {
        const lx = k.x + k.len + 3.5;
        drawCart(ctx, { lv: { wings: 2 }, wingOut: 1, prop: true }, sx(lx), sy(Sim.ground(st, k.x + k.len) + 1.6), s * 0.85, 0.15, { t: 0.3 });
    }
}
