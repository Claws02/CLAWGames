// ============================================================
// LITTLE BIG CITY — one round on a canvas: the loop, the thumbs, the HUD.
// Used by the SOLO card (HubGame.js) and the arcade game (../HoleCity.js).
//
//   const r = createPlay(root, opts)    r.destroy()  r.pause(on)  r.world
//   opts: seed, players [{ name, color, bot?, skill? }], split (two halves,
//         the top one turned round for the far end of a flat phone),
//         seconds (60), sfx(name), haptic(pattern), onEnd({ sizes, scores, best })
//   solo extras: mods (City MODS), city (which CITIES look), maxR (how big a
//         hole can grow), growth (×how fast holes grow), arena, pvp and
//         rival (false: no Crimson Rival) (see City.createCity), onEvent(ev, world)
//         and onTick(world) for a
//         mission tracker, lines() → [{ text, done, failed }] drawn under the
//         size, coins() → a number shown top right, intro (a toast at the start).
//   r.toast(text) shows a line for everyone.
//
// Drag anywhere in your half: a thumbstick appears under your thumb. Keyboard:
// WASD (and the arrows, alone) or P1 WASD / P2 arrows in a split.
// ============================================================
import * as City from './City.js';
import * as Layout from '../../claw-core/config/MinigameLayout.js';

// On a TV (claw-core screen mode, CLAWGames TvLive) everybody watches from the front:
// player 2 is drawn upright too, and their touches are taken the right way up.
const _tv = () => !!Layout.isScreen?.();


export function createPlay(root, opts = {}) {
    const seconds = opts.seconds ?? 60;
    const sfx = opts.sfx || (() => {}), haptic = opts.haptic || (() => {});
    const players = opts.players || [{ name: 'YOU', color: '#219a70' }];
    const w = City.createCity({ seed: opts.seed ?? (Math.random() * 1e9) | 0, players, mods: opts.mods || {}, city: opts.city || 0, maxR: opts.maxR, growth: opts.growth || 1, arena: opts.arena || null, pvp: !!opts.pvp, rival: opts.rival !== false });
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;';
    root.appendChild(cv);
    const ctx = cv.getContext('2d', { alpha: false });
    let W = 0, H = 0, dpr = 1, raf = 0, last = 0, left = seconds, lastSec = Math.ceil(seconds), paused = false, over = false, dead = false;
    const toasts = [];                     // { text, life, p (or -1 for everyone) }
    if (opts.intro) toasts.push({ text: opts.intro, life: 3, p: -1 });
    const sticks = players.map(() => ({ id: null, ox: 0, oy: 0, x: 0, y: 0, dx: 0, dy: 0 }));
    const keys = new Set();

    const views = () => opts.split
        ? [{ x: 0, y: H / 2, w: W, h: H / 2 }, { x: 0, y: 0, w: W, h: H / 2, flip: !_tv() }]
        : [{ x: 0, y: 0, w: W, h: H }];

    function resize() {
        const r = root.getBoundingClientRect();
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = Math.max(1, r.width); H = Math.max(1, r.height);
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    resize();
    const onResize = () => resize();
    window.addEventListener('resize', onResize);

    // ── Thumbs ──
    const viewAt = (x, y) => views().findIndex(v => x >= v.x && x < v.x + v.w && y >= v.y && y < v.y + v.h);
    const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    function down(e) {
        if (over || paused) return;
        e.preventDefault();
        const { x, y } = local(e), i = viewAt(x, y);
        if (i < 0 || players[i].bot || sticks[i].id !== null) return;
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
        Object.assign(sticks[i], { id: e.pointerId, ox: x, oy: y, x, y, dx: 0, dy: 0 });
    }
    function move(e) {
        const { x, y } = local(e);
        sticks.forEach((s, i) => {
            if (s.id !== e.pointerId) return;
            s.x = x; s.y = y;
            const dx = x - s.ox, dy = y - s.oy, d = Math.hypot(dx, dy), k = Math.min(d, 44) / 44;
            const flip = views()[i]?.flip ? -1 : 1;
            s.dx = d > 4 ? (dx / d) * k * flip : 0; s.dy = d > 4 ? (dy / d) * k * flip : 0;
        });
    }
    function up(e) { sticks.forEach(s => { if (s.id === e.pointerId) Object.assign(s, { id: null, dx: 0, dy: 0 }); }); }
    const kd = e => { const k = e.key.toLowerCase(); if (k.startsWith('arrow')) e.preventDefault(); keys.add(k); };
    const ku = e => keys.delete(e.key.toLowerCase());
    const blur = () => { keys.clear(); sticks.forEach(s => Object.assign(s, { id: null, dx: 0, dy: 0 })); };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);

    function keyInput(i) {
        const set = opts.split ? (i === 0 ? ['w', 'a', 's', 'd'] : ['arrowup', 'arrowleft', 'arrowdown', 'arrowright']) : null;
        const has = (k, alt) => keys.has(k) || (!set && keys.has(alt));
        const [U, L, D, R] = set || ['w', 'a', 's', 'd'];
        const dx = (has(R, 'arrowright') ? 1 : 0) - (has(L, 'arrowleft') ? 1 : 0), dy = (has(D, 'arrowdown') ? 1 : 0) - (has(U, 'arrowup') ? 1 : 0);
        return { dx, dy };
    }

    // ── Sounds and words for what happened ──
    function react(ev) {
        const name = i => w.players[i].name;
        if (ev.type === 'gulp') sfx(ev.tier >= 4 ? 'boom' : ev.tier === 3 ? 'coin_gain' : 'clack');
        else if (ev.type === 'ko') { sfx('slam'); haptic([30]); toasts.push({ text: `${name(ev.p)} swallowed ${name(ev.victim)}!`, life: 1.8, p: -1 }); }
        else if (ev.type === 'swallowed') { sfx('land_bad'); haptic([60]); if (ev.by === 'the Rival') toasts.push({ text: `The Rival swallowed ${name(ev.p)}!`, life: 1.8, p: -1 }); }
        else if (ev.type === 'rivalEaten') { sfx('star_fly'); haptic([20, 40, 20]); toasts.push({ text: `${name(ev.p)} ate the Rival! 🔥`, life: 1.8, p: -1 }); }
        else if (ev.type === 'shrink') { sfx('whistle'); haptic([30, 40, 30]); toasts.push({ text: '🚧 The walls are closing in!', life: 2.2, p: -1 }); }
        else if (ev.type === 'rival') { sfx('whistle'); toasts.push({ text: `😈 A ${ev.size.toFixed(1)}× Rival is hunting!`, life: 1.8, p: -1 }); }
    }

    // ── HUD (per view, in that view's own turn) ──
    function pill(x, y, text, bg, fg = '#fff', size = 16) {
        ctx.font = `900 ${size}px Nunito, system-ui, sans-serif`;
        const tw = ctx.measureText(text).width + 22, th = size + 14;
        ctx.fillStyle = bg; ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - tw / 2, y, tw, th, th / 2); else ctx.rect(x - tw / 2, y, tw, th);
        ctx.fill();
        ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + th / 2 + 1);
        ctx.textBaseline = 'alphabetic';
        return th;
    }
    function hud(i, v) {
        const p = w.players[i];
        ctx.save();
        ctx.translate(v.x, v.y);
        if (v.flip) { ctx.translate(v.w, v.h); ctx.rotate(Math.PI); }
        const top = opts.split ? 8 : 10;
        const s = Math.max(0, Math.ceil(left));
        pill(v.w / 2, top, `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`, s <= 10 && !over ? '#d62839' : '#18332f', '#fff', 18);
        ctx.font = '900 13px Nunito, system-ui, sans-serif';
        pill(58, top + 2, `${City.sizeOf(p).toFixed(1)}× · ${p.score}`, p.rim, '#fff', 14);
        if (opts.coins && players.length === 1) pill(v.w - 62 - (opts.coinsInset || 0), top + 2, `🪙 ${Math.floor(opts.coins()).toLocaleString('en-US')}`, 'rgba(255,255,255,.92)', '#7a5a00', 14);
        if (opts.lines && !opts.split) {   // missions, small, under the size
            const ls = opts.lines();
            ctx.font = '800 12px Nunito, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ls.forEach((l, k) => {
                const y = top + 42 + k * 25, txt = l.text;
                const tw = Math.min(v.w * 0.62, ctx.measureText(txt).width + 32);
                ctx.globalAlpha = l.failed ? 0.55 : 1;
                ctx.fillStyle = l.done ? 'rgba(31,155,114,.92)' : 'rgba(24,51,47,.72)';
                ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(8, y, tw, 21, 10.5); else ctx.rect(8, y, tw, 21); ctx.fill();
                ctx.fillStyle = '#fff';
                ctx.fillText(l.done ? '✓' : l.failed ? '✕' : '•', 16, y + 11);
                let t = txt;
                while (t.length > 4 && ctx.measureText(t).width > tw - 32) t = t.slice(0, -2);
                ctx.fillText(t === txt ? t : t + '…', 28, y + 11);
                ctx.globalAlpha = 1;
            });
            ctx.textBaseline = 'alphabetic';
        }
        if (players.length > 1) {   // the others' sizes, small, on the right
            const others = w.players.filter(q => q !== p).map(q => `${q.name.slice(0, 8)} ${City.sizeOf(q).toFixed(1)}×`).join('  ');
            pill(v.w - 70, top + 2, others, 'rgba(255,255,255,.9)', '#18332f', 12);
        }
        if (w.t < City.GRACE && players.length > 1) pill(v.w / 2, v.h * 0.72, `Holes can eat each other in ${Math.ceil(City.GRACE - w.t)}…`, 'rgba(24,51,47,.75)', '#fff', 13);
        const t = toasts.find(o => o.p === -1 || o.p === i);
        if (t) { ctx.globalAlpha = Math.min(1, t.life * 2); pill(v.w / 2, v.h * 0.3, t.text, '#183b32', '#fff', 14); ctx.globalAlpha = 1; }
        const st = sticks[i];
        if (st.id !== null) {   // the thumbstick, in screen space (undo the turn)
            ctx.restore(); ctx.save();
            const nx = st.ox + (st.x - st.ox) * Math.min(1, 44 / (Math.hypot(st.x - st.ox, st.y - st.oy) || 1)), ny = st.oy + (st.y - st.oy) * Math.min(1, 44 / (Math.hypot(st.x - st.ox, st.y - st.oy) || 1));
            ctx.beginPath(); ctx.arc(st.ox, st.oy, 44, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill();
            ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.stroke();
            ctx.beginPath(); ctx.arc(nx, ny, 20, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fill();
            ctx.strokeStyle = p.rim; ctx.lineWidth = 2.5; ctx.stroke();
        }
        ctx.restore();
    }

    function render() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const vs = views();
        vs.forEach((v, i) => { City.drawView(ctx, w, i, v); hud(i, v); });
        if (opts.split) { ctx.fillStyle = '#18332f'; ctx.fillRect(0, H / 2 - 2.5, W, 5); ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fillRect(0, H / 2 - 0.5, W, 1); }
    }

    function finish() {
        over = true;
        const sizes = w.players.map(City.sizeOf), scores = w.players.map(p => p.score);
        opts.onEnd?.({ sizes, scores, best: w.players.map(p => p.best), world: w });
    }

    function frame(now) {
        if (dead) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000 || 0));
        last = now;
        if (!paused && !over) {
            left = Math.max(0, left - dt);
            const sec = Math.ceil(left);
            if (sec < lastSec) { lastSec = sec; if (sec <= 10 && sec > 0) sfx('clack'); }
            const inputs = players.map((p, i) => {
                if (p.bot) return City.botInput(w, i, p.skill ?? 0.55);
                const s = sticks[i];
                return s.id !== null ? { dx: s.dx, dy: s.dy } : keyInput(i);
            });
            City.step(w, dt, inputs);
            w.events.splice(0).forEach(ev => { react(ev); try { opts.onEvent?.(ev, w); } catch (e) { console.error('[hole] onEvent', e); } });
            try { opts.onTick?.(w); } catch (e) { console.error('[hole] onTick', e); }
            if (toasts.length && (toasts[0].life -= dt) <= 0) toasts.shift();   // one at a time, in order
            if (toasts.length > 4) toasts.splice(1, toasts.length - 4);
            if (left <= 0) finish();
        }
        render();
    }
    last = performance.now();
    raf = requestAnimationFrame(frame);

    return {
        world: w,
        left: () => left,
        over: () => over,
        pause(on) { paused = !!on; last = performance.now(); if (paused) blur(); },
        paused: () => paused,
        toast(text, life = 2) { toasts.push({ text, life, p: -1 }); },
        /** Probes: end the round now. */
        endNow() { if (!over) { left = 0; finish(); } },
        destroy() {
            dead = true;
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', onResize);
            window.removeEventListener('keydown', kd);
            window.removeEventListener('keyup', ku);
            window.removeEventListener('blur', blur);
            cv.remove();
        },
    };
}
