// ============================================================
// TV QUIZ — the frame for a quiz the TV runs (docs/TV_GAMES.md, PR 6).
//
// Trivia, Higher or Lower and Stop the Clock are otherwise played alone on
// each phone. On the TV the question, the card or the clock is on the big
// screen, a strip along the bottom shows every player (✓ once they've
// answered, never what), and each phone is its player's answer buttons
// (board/Secret.js: a card with ask { id, choices }, answered through Room).
//
//   const Q = quiz({ bg, onWin });   up to twelve players, from the manager's seats
//   Q.head(text) · Q.bar(0..1) · Q.chip(g, { mark, line, out })
//   await Q.ask({ id, choices, ms, who, title, note })   → Map g → { a, ms }
//   Q.tell(g, card)                  a card on one phone (no buttons)
//   Q.finish(scores)                 the final table, then onWin (highest wins)
// ============================================================
import { state } from '../../AppHost.js';
import { sfx } from '../../claw-core/engine/AudioManager.js';
import { registerMinigameCleanup, seatFor, slotCount, extendWatchdog } from '../../claw-core/minigames/MinigameManager.js';
import * as Secret from './Secret.js';

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function quiz({ bg, onWin }) {
    const n = Math.max(1, slotCount());
    const players = Array.from({ length: n }, (_, g) => {
        const p = state.players[seatFor(g)] || {};
        return { name: String(p.name || `P${g + 1}`).toUpperCase(), hex: p.hex || '#ffffff' };
    });
    let done = false, timers = [], raf = 0, release = null;
    const mg = document.getElementById('minigame-layer');
    const root = document.createElement('div');
    root.className = 'tv-quiz';
    root.style.cssText = 'position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;box-sizing:border-box;' +
        `padding:56px 32px 16px;gap:14px;background:${bg};color:#fff8ee;text-align:center;font-family:Nunito,system-ui,sans-serif;font-weight:800;overflow:hidden;`;
    mg.appendChild(root);
    const el = (css, parent = root, tag = 'div') => { const e = document.createElement(tag); e.style.cssText = css; parent.appendChild(e); return e; };
    const headEl = el('font-size:22px;letter-spacing:3px;opacity:.9;');
    const barEl = el('width:min(70%,900px);height:14px;border-radius:99px;background:rgba(255,255,255,.18);overflow:hidden;flex-shrink:0;');
    const fill = el('height:100%;width:100%;background:#ffd23f;', barEl);
    const main = el('flex:1;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;min-height:0;');
    const strip = el('display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%;flex-shrink:0;');
    const chips = players.map(p => {
        const c = el(`min-width:96px;padding:6px 12px;border-radius:14px;border:3px solid ${p.hex};background:rgba(0,0,0,.35);`, strip);
        const name = el(`font-size:17px;color:${p.hex};white-space:nowrap;`, c); name.textContent = p.name;
        const line = el('font-size:15px;min-height:1.2em;', c);
        return { c, line };
    });

    const api = {
        n, players, root, main, el, esc,
        get done() { return done; },
        head(text) { headEl.textContent = text; },
        bar(frac) { barEl.style.visibility = frac == null ? 'hidden' : 'visible'; if (frac != null) fill.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`; },
        chip(g, { line, out } = {}) {
            const k = chips[g]; if (!k) return;
            if (line != null) k.line.textContent = line;
            if (out != null) k.c.style.opacity = out ? '.35' : '1';
        },
        after(fn, ms) { timers.push(setTimeout(() => { if (!done) fn(); }, ms)); },
        wait(ms) { return new Promise(r => api.after(r, ms)); },
        tell(g, card) { Secret.show(g, card); },
        /**
         * Put question `id` to the players in `who`: buttons on their phones,
         * the bar counting down `ms` from t0. Resolves with who answered what,
         * when everyone has or the time is up; ms is from t0, less the phone's lag.
         */
        // quiet: no countdown bar and no ✓ as each answers (Stop the Clock: either would give the time away).
        ask({ id, choices, ms, who, title = '', note = '', t0 = performance.now(), mark = '…', quiet = false }) {
            // A quiz runs longer than a round's watchdog allows: each question buys its own time.
            try { extendWatchdog(ms + 30000); } catch (e) {}
            return new Promise(resolve => {
                const got = new Map();
                let over = false;
                const end = () => {
                    if (over) return; over = true;
                    cancelAnimationFrame(raf); off(); release = null;
                    resolve(got);
                };
                release = end;
                const off = Secret.onAnswer((g, qid, a, at) => {
                    if (over || qid !== id || !who.includes(g) || got.has(g)) return;
                    got.set(g, { a, ms: Math.max(0, at - t0) });
                    if (!quiet) { api.chip(g, { line: '✓' }); sfx('tick'); }
                    if (got.size === who.length) end();
                });
                who.forEach(g => { api.chip(g, { line: mark }); Secret.show(g, { title, items: [], note, ask: { id, choices } }); });
                const tick = () => {
                    if (done || over) return;
                    const left = 1 - (performance.now() - t0) / ms;
                    if (!quiet) api.bar(left);
                    if (left <= 0) return end();
                    raf = requestAnimationFrame(tick);
                };
                raf = requestAnimationFrame(tick);
            });
        },
        /** The final table (highest first) for a few seconds, then onWin. */
        finish(scores, fmt = v => `${v}`) {
            if (done) return;
            const order = players.map((_, g) => g).sort((a, b) => scores[b] - scores[a]);
            const top = Math.max(...scores), lead = scores.filter(v => v === top).length;
            const w = lead === 1 ? scores.indexOf(top) : -1;
            api.head('FINAL SCORES'); api.bar(null);
            main.innerHTML = '';
            const big = el('font-size:54px;font-family:"Bebas Neue",sans-serif;letter-spacing:2px;', main);
            big.textContent = w < 0 ? 'A TIE AT THE TOP!' : `${players[w].name} WINS!`;
            const list = el('display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;width:min(100%,1000px);', main);
            order.forEach((g, k) => {
                const r = el(`padding:8px 14px;border-radius:12px;background:rgba(0,0,0,.35);border:3px solid ${players[g].hex};font-size:22px;display:flex;justify-content:space-between;gap:10px;`, list);
                r.innerHTML = `<span style="color:${players[g].hex}">${k + 1}. ${esc(players[g].name)}</span><span>${esc(fmt(scores[g]))}</span>`;
            });
            players.forEach((_, g) => Secret.show(g, { title: g === w ? 'YOU WIN!' : `YOU FINISHED ${order.indexOf(g) + 1} OF ${n}`, items: [], note: `${fmt(scores[g])}` }));
            sfx('mg_win');
            api.after(() => { const cb = onWin; destroy(); cb?.(w, undefined, scores.slice()); }, 4200);
        },
    };
    function destroy() {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        timers.forEach(clearTimeout); timers = [];
        release?.();
        root.remove();
    }
    registerMinigameCleanup(destroy);
    return api;
}
