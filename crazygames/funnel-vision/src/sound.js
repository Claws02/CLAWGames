// All sound is made here, no audio files. unlock() must run inside a tap or key press.
let ctx = null, out, sfx, mus, wind, windF, roar, roarF, eng, engF, engG, vol = { sfx: 1, music: 0.7 }, muted = false, held = false, noise, beatT = 0, beat = 0, tension = 0;
const on = () => ctx && ctx.state === 'running';
const set = (p, v, t = 0.08) => p.setTargetAtTime(v, ctx.currentTime, t);

export function unlock() {
    try {
        if (!ctx) build();
        if (ctx.state !== 'running' && !held) ctx.resume();
    } catch (e) { ctx = null; }
}
function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
    sfx = ctx.createGain(); mus = ctx.createGain(); sfx.connect(out); mus.connect(out); levels();
    const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let l = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = l * 0.96 + w * 0.04; d[i] = w * 0.35 + l * 2.2; }
    noise = b;
    const loop = (type, f, q) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(sfx); s.start(); return [g, fl]; };
    [wind, windF] = loop('bandpass', 500, 0.8); [roar, roarF] = loop('lowpass', 120, 1.2);
    eng = ctx.createOscillator(); eng.type = 'sawtooth'; engF = ctx.createBiquadFilter(); engF.type = 'lowpass'; engF.frequency.value = 300; engG = ctx.createGain(); engG.gain.value = 0; eng.connect(engF); engF.connect(engG); engG.connect(sfx); eng.start();
}
function levels() { if (!ctx) return; const k = muted ? 0 : 1; set(sfx.gain, vol.sfx * 0.9 * k, 0.03); set(mus.gain, vol.music * 0.5 * k, 0.03); }
export const setVolumes = (s, m) => { vol = { sfx: s, music: m }; levels(); };
export const setMuted = m => { muted = !!m; levels(); };
export function suspend(h) { held = h; if (ctx) { try { h ? ctx.suspend() : ctx.resume(); } catch (e) {} } }

function tone(f, d, { type = 'sine', v = 0.2, to = f, at = 0, bus = sfx, a = 0.005 } = {}) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(bus); o.start(t); o.stop(t + d + 0.02);
}
function hiss(d, { f = 800, to = f, q = 0.8, v = 0.3, at = 0, type = 'bandpass', bus = sfx } = {}) {
    const t = ctx.currentTime + at, s = ctx.createBufferSource(); s.buffer = noise; const fl = ctx.createBiquadFilter(), g = ctx.createGain(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(fl); fl.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + d + 0.02);
}
const S = {
    click: () => tone(620, 0.07, { type: 'triangle', v: 0.16, to: 860 }),
    no: () => tone(190, 0.16, { type: 'square', v: 0.07, to: 140 }),
    buy: () => { tone(520, 0.1, { type: 'triangle', v: 0.2 }); tone(780, 0.2, { type: 'triangle', v: 0.2, at: 0.07 }); hiss(0.12, { f: 3000, v: 0.12 }); },
    band: b => { tone([330, 392, 523, 698][b], 0.16, { type: 'triangle', v: 0.22 }); tone([495, 587, 784, 1046][b], 0.22, { type: 'triangle', v: 0.14, at: 0.05 }); },
    tick: k => tone(700 + 520 * k, 0.05, { type: 'triangle', v: 0.05 + 0.03 * k }),
    bank: k => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, { type: 'triangle', v: 0.19, at: i * 0.055 })); if (k > 1) hiss(0.5, { f: 5000, to: 9000, v: 0.08, at: 0.2 }); },
    film: () => { hiss(0.05, { f: 4200, v: 0.35, q: 2 }); hiss(0.05, { f: 2600, v: 0.3, q: 2, at: 0.07 }); tone(980, 0.16, { type: 'triangle', v: 0.13, at: 0.05 }); },
    moo: () => { for (const [k, v] of [[1, 0.17], [2, 0.09], [3.02, 0.05]]) { tone(150 * k, 0.32, { type: 'sawtooth', v: v * 0.7, to: 205 * k, a: 0.07 }); tone(205 * k, 0.55, { type: 'sawtooth', v: v * 0.7, to: 125 * k, at: 0.27, a: 0.05 }); } },
    smash: () => { hiss(0.16, { f: 1700, to: 500, v: 0.5 }); tone(190, 0.09, { type: 'square', v: 0.09, to: 80 }); },
    hit: () => { hiss(0.35, { f: 900, to: 130, v: 0.95 }); tone(120, 0.3, { type: 'square', v: 0.22, to: 40 }); },
    bump: () => { hiss(0.14, { f: 500, to: 160, v: 0.5 }); tone(95, 0.14, { v: 0.35, to: 45 }); },
    land: () => { hiss(0.4, { f: 380, to: 70, v: 0.75, type: 'lowpass' }); tone(75, 0.32, { v: 0.4, to: 34 }); },
    whoosh: () => hiss(0.8, { f: 380, to: 1500, v: 0.17, q: 1.6 }),
    crunch: () => { hiss(0.7, { f: 1300, to: 110, v: 0.8 }); for (let i = 0; i < 6; i++) hiss(0.07, { f: 900 + Math.random() * 1400, v: 0.4, at: 0.05 + i * 0.08 }); },
    warn: () => { for (let i = 0; i < 3; i++) tone(440, 0.42, { type: 'sawtooth', v: 0.09, to: 740, at: i * 0.5, a: 0.1 }); },
    surge: () => { hiss(1.6, { f: 90, to: 420, v: 0.9, type: 'lowpass' }); tone(55, 1.4, { type: 'sawtooth', v: 0.22, to: 82, a: 0.3 }); },
    probe: () => { tone(880, 0.07, { type: 'square', v: 0.07 }); tone(1175, 0.09, { type: 'square', v: 0.07, at: 0.09 }); tone(130, 0.12, { v: 0.35, to: 70 }); },
    probeIn: () => { [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.24, { type: 'square', v: 0.075, at: i * 0.06 })); hiss(0.6, { f: 700, to: 4000, v: 0.24 }); },
    toss: () => { tone(200, 2.0, { type: 'triangle', v: 0.2, to: 920, a: 0.1 }); hiss(2, { f: 300, to: 1700, v: 0.55 }); },
    crash: () => { S.hit(); S.crunch(); tone(60, 0.6, { v: 0.5, to: 28 }); },
    thunder: d => { const at = Math.min(1.2, d / 200); hiss(2.0, { f: 260, to: 42, v: 0.75 * (1 - Math.min(0.6, d / 300)), type: 'lowpass', at }); hiss(0.18, { f: 1500, to: 300, v: 0.28, at }); },
    star: () => [659, 831, 988, 1318].forEach((f, i) => tone(f, 0.35, { type: 'triangle', v: 0.17, at: i * 0.09 })),
    over: () => [392, 330, 262].forEach((f, i) => tone(f, 0.4, { type: 'triangle', v: 0.16, at: i * 0.14 })),
    win: () => [523, 523, 698, 880, 1046].forEach((f, i) => tone(f, 0.4, { type: 'triangle', v: 0.17, at: [0, 0.12, 0.24, 0.38, 0.54][i] })),
};
export const play = (n, k) => { if (on() && S[n]) try { S[n](k); } catch (e) {} };

// Every frame: wind, engine, and the music, which tightens as you get closer.
export function mix(m, dt) {
    if (!on()) return;
    const near = m.active ? Math.exp(-Math.max(0, m.d) / 48) : 0.12;
    set(wind.gain, 0.04 + 0.34 * near + 0.12 * (m.surge || 0)); set(windF.frequency, 330 + 900 * near + 300 * (m.surge || 0));
    set(roar.gain, m.active ? 0.95 * near * near + 0.35 * (m.surge || 0) : 0.05); set(roarF.frequency, 70 + 150 * near);
    set(engG.gain, m.drive ? 0.035 + 0.03 * m.gas : 0); set(eng.frequency, 42 + m.v * 3.6 + 16 * m.gas); set(engF.frequency, 220 + m.v * 22 + 260 * m.gas);
    // a small driving loop: bass, tick, and a rising arpeggio with the money zone
    tension += ((m.active ? (m.band + 1) / 4 : 0.1) - tension) * Math.min(1, dt * 1.5);
    beatT -= dt; if (beatT > 0.12) return; if (beatT < -0.3) beatT = 0;
    const step = 60 / (m.active ? 112 + 24 * tension : 88) / 2, at = Math.max(0, beatT), i = beat++ % 32; beatT += step;
    const root = [55, 55, 65.4, 49][i >> 3], sc = [1, 1.2, 1.5, 1.8, 2, 2.4, 3, 3.6];
    if (i % 2 === 0 || tension > 0.6) tone(root * (i % 8 === 6 ? 1.5 : 1), step * 0.9, { type: 'sawtooth', v: 0.13 + 0.05 * tension, at, bus: mus, a: 0.01 });
    if (i % 4 === 0) tone(110, 0.11, { v: 0.42 * (0.4 + tension), to: 42, at, bus: mus });
    if (tension > 0.35 && i % 4 === 2) hiss(0.09, { f: 2300, v: 0.26 * tension, at, bus: mus, q: 0.7 });
    if (i % 2 === 1 || tension > 0.7) hiss(0.03, { f: 7500, v: 0.08 + 0.1 * tension, at, bus: mus, q: 1.5 });
    if (tension > 0.2 || !m.active) tone(root * 4 * sc[(i * 3 + (i >> 3)) % (3 + Math.round(5 * tension))], step * 1.4, { type: 'triangle', v: 0.05 + 0.055 * tension, at, bus: mus });
}
