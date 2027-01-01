// ============================================================
// KIT — put into a game's page before anything else of it runs, so a slow computer can make a smooth film WITH its sound.
// ============================================================
// Every clock the page can read is one clock (`t`, ms). Live, it goes with the real one, and about one picture a second is drawn.
// Filming, it stands still until film.step(ms): timers that fall due run in order, CSS animations move on by as much, one round of
// animation frames is drawn, and the sound is worked out for exactly that long.
// Sound: the game's AudioContext is an OfflineAudioContext stepped the same way, so what is recorded is the game's own sound, in step.
// ============================================================
(() => {
    const N = { now: performance.now.bind(performance), raf: window.requestAnimationFrame.bind(window), every: window.setInterval.bind(window), Date: window.Date };
    const epoch = N.Date.now(); let t = 0, real = N.now(), live = true, draw = true, id = 1, timers = new Map(), frames = new Map(), lastPic = -1e9, errors = [];
    const oops = e => { errors.push(String(e && e.stack || e).slice(0, 600)); console.error(e); };
    const tick = () => { if (live) { const r = N.now(); t += r - real; real = r; } return t; };
    // ---- the clock
    performance.now = () => tick();
    window.Date = class extends N.Date { constructor(...a) { if (a.length) super(...a); else super(epoch + tick()); } static now() { return Math.floor(epoch + tick()); } };
    try { Object.defineProperty(Event.prototype, 'timeStamp', { configurable: true, get() { if (!this.__t) { try { Object.defineProperty(this, '__t', { value: tick() }); } catch (e) { return tick(); } } return this.__t; } }); } catch (e) { /* real ones, then */ }
    const add = (f, ms, a, every) => { if (typeof f !== 'function') return 0; timers.set(++id, { f, a, at: tick() + Math.max(0, +ms || 0), every: every ? Math.max(1, +ms || 1) : 0 }); return id; };
    window.setTimeout = (f, ms, ...a) => add(f, ms, a, false); window.setInterval = (f, ms, ...a) => add(f, ms, a, true);
    window.clearTimeout = window.clearInterval = k => { timers.delete(k); };
    window.requestAnimationFrame = f => { frames.set(++id, f); return id; }; window.cancelAnimationFrame = k => { frames.delete(k); };
    const due = to => { for (let n = 0; n < 5000; n++) { let k = 0, b = null; for (const [i, q] of timers) if (q.at <= to && (!b || q.at < b.at)) { b = q; k = i; } if (!b) break; if (!live) t = Math.max(t, b.at); if (b.every) b.at = Math.max(b.at + b.every, live ? t : 0); else timers.delete(k); try { b.f(...b.a); } catch (e) { oops(e); } } if (!live) t = to; };
    const round = () => { const L = [...frames.values()]; frames.clear(); for (const f of L) { try { f(t); } catch (e) { oops(e); } } };
    // ---- pictures: what goes to the graphics chip can be left out
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { const P = C && C.prototype; if (P) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear', 'clearBufferfv', 'clearBufferiv', 'clearBufferuiv', 'clearBufferfi', 'blitFramebuffer']) { const go = P[k]; if (go) P[k] = function (...a) { if (draw) return go.apply(this, a); }; } }
    const loop = () => { N.raf(loop); if (!live) return; tick(); draw = t - lastPic > 1000; if (draw) lastPic = t; due(t); round(); draw = true; }; N.raf(loop); N.every(() => { if (live) { tick(); due(t); sound(); } }, 12);
    // ---- CSS animations
    const css = ms => { for (const a of document.getAnimations()) { try { if (a.playState === 'running' || a.playState === 'paused' && a.__ours) { if (!a.__ours) { a.pause(); a.__ours = true; } const end = a.effect ? a.effect.getComputedTiming().endTime : Infinity, c = (+a.currentTime || 0) + ms; if (c >= end) a.finish(); else a.currentTime = c; } } catch (e) { /* gone */ } } };
    // ---- sound
    const RATE = 48000, MOST = 240, Off = window.OfflineAudioContext, desks = [];
    const desk = () => {
        const c = new Off(2, RATE * MOST, RATE), D = { c, born: tick(), at: 0, busy: null, done: null, sus: c.suspend.bind(c), res: c.resume.bind(c) };
        for (const [k, v] of Object.entries({ resume: () => Promise.resolve(), suspend: () => Promise.resolve(), close: () => Promise.resolve() })) Object.defineProperty(c, k, { value: v, configurable: true });
        for (const [k, v] of Object.entries({ state: 'running', baseLatency: 0.01, outputLatency: 0.01 })) Object.defineProperty(c, k, { get: () => v, configurable: true });
        desks.push(D); return c;
    };
    const go = async (D, to) => { to = Math.min(to, MOST - 1); if (to < D.at + 0.006) return; const p = D.sus(to); if (!D.done) D.done = c0(D); else D.res(); await p; D.at = to; }, c0 = D => D.c.startRendering();
    async function sound() { for (const D of desks) { if (D.busy) { if (live) continue; await D.busy; } D.busy = go(D, (t - D.born) / 1000).catch(oops); await D.busy; D.busy = null; } }
    window.AudioContext = window.webkitAudioContext = function () { return desk(); };
    // ---- a thumb: where the made-up finger is
    let thumb = null, trail = [];
    const showThumb = () => { if (!thumb) return; const { e, on, x, y } = thumb; e.style.opacity = on ? 1 : 0; if (on) { trail.push([x, y]); if (trail.length > 16) trail.shift(); } else if (trail.length) trail.splice(0, 2); const q = e.firstChild, g = q.getContext('2d'); if (q.width !== innerWidth * 2) { q.width = innerWidth * 2; q.height = innerHeight * 2; } g.clearRect(0, 0, q.width, q.height); g.lineCap = 'round'; for (let i = 1; i < trail.length; i++) { g.strokeStyle = `rgba(255,255,255,${0.5 * i / trail.length})`; g.lineWidth = 2 + 26 * i / trail.length; g.beginPath(); g.moveTo(trail[i - 1][0] * 2, trail[i - 1][1] * 2); g.lineTo(trail[i][0] * 2, trail[i][1] * 2); g.stroke(); } if (on) { g.fillStyle = 'rgba(255,255,255,.55)'; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 6; g.beginPath(); g.arc(x * 2, y * 2, 50, 0, 7); g.fill(); g.stroke(); } e.style.opacity = 1; };
    let from = [];
    window.film = {
        errors, get t() { return t; },
        hold() { tick(); live = false; css(0); return t; },
        /** On by `ms`, in `n` even steps; only the last is drawn, and that only if `pic`. */
        async step(ms, n = 1, pic = true) { for (let i = 0; i < n; i++) { const to = t + ms / n; draw = pic && i === n - 1; due(to); css(ms / n); round(); draw = true; await sound(); } showThumb(); },
        thumb(x, y, on = true) { if (!thumb) { const e = document.createElement('div'); e.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none'; const c = document.createElement('canvas'); c.style.cssText = 'width:100%;height:100%;display:block'; e.append(c); document.documentElement.append(e); thumb = { e }; } Object.assign(thumb, { x, y, on }); },
        from() { from = desks.map(D => D.at); },
        /** What was heard since from(): 16-bit stereo, base64. */
        async heard(secs) {
            const n = Math.round(secs * RATE), L = new Float32Array(n), R = new Float32Array(n);
            for (let i = 0; i < desks.length; i++) { const D = desks[i]; if (!D.done) continue; D.res(); const b = await D.done, a0 = from[i] ?? 0, off = from[i] === undefined ? Math.round((t / 1000 - secs - D.born / 1000) * -RATE) : 0, s = Math.round(a0 * RATE), l = b.getChannelData(0), r = b.getChannelData(1); for (let k = Math.max(0, off); k < n; k++) { L[k] += l[s + k - off] || 0; R[k] += r[s + k - off] || 0; } }
            const B = new Uint8Array(n * 4), v = new DataView(B.buffer); let top = 0; for (let k = 0; k < n; k++) top = Math.max(top, Math.abs(L[k]), Math.abs(R[k])); const g = top > 1 ? 1 / top : 1;
            for (let k = 0; k < n; k++) { v.setInt16(k * 4, L[k] * g * 32767, true); v.setInt16(k * 4 + 2, R[k] * g * 32767, true); }
            let s = ''; for (let k = 0; k < B.length; k += 32768) s += String.fromCharCode(...B.subarray(k, k + 32768)); return { top, pcm: btoa(s) };
        },
    };
    // The same luck every time: a take can be looked at small first, and then made sharp.
    let seed = window.__seed || 7; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let q = Math.imul(seed ^ seed >>> 15, 1 | seed); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
})();
