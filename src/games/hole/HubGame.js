// ============================================================
// LITTLE BIG CITY in the SOLO hub (src/arcade/SoloHub.js contract):
//   meta · mount(el) · unmount() · bestText()
// One hole, one minute, a new city every round: swallow your way up from
// hydrants to skyscrapers, and don't get eaten by the Crimson Rival. The best
// size is kept by SoloStats under 'hole' (size × 100).
// ============================================================
// Namespaces, not named imports: a phone with an older cached module still boots.
import * as SoloStats from '../../arcade/SoloStats.js';
import * as Audio from '../../claw-core/engine/AudioManager.js';
import * as Play from './Play.js';

export const meta = {
    id: 'hole', icon: '🕳️', title: 'Little Big City',
    blurb: 'You are a hole in the street. Drag to move and swallow anything smaller than you: hydrants, benches, cars, buses, shops, whole buildings. The more you eat, the bigger you get. One minute, a new city every time. Watch out for the Crimson Rival: it hunts holes it can eat, and runs from ones that can eat it.',
};

const sfx = n => { try { Audio.sfx(n); } catch (e) {} };
const haptic = p => { try { Audio.haptic?.(p); } catch (e) {} };
let _wrap = null, _play = null;

export function bestText() {
    const b = SoloStats.best('hole');
    return b ? `best ${(b / 100).toFixed(1)}×` : '';
}

const CSS = `
.hc-wrap{position:fixed;left:0;right:0;bottom:0;z-index:50;background:#dce9df;overflow:hidden;font-family:Nunito,system-ui,sans-serif;color:#18332f;user-select:none;-webkit-user-select:none}
.hc-over{position:absolute;inset:0;display:grid;place-items:center;padding:20px;background:linear-gradient(135deg,rgba(217,233,223,.86),rgba(245,243,232,.9));z-index:2}
.hc-card{width:min(400px,100%);background:#fff;border-radius:26px;padding:24px 20px 20px;text-align:center;box-shadow:0 24px 70px rgba(38,76,59,.18)}
.hc-logo{width:70px;height:70px;margin:0 auto 10px;display:grid;place-items:center;border-radius:22px;background:#e5f5eb;font-size:38px;transform:rotate(-6deg)}
.hc-card h2{margin:0 0 8px;font-size:30px;font-weight:900;letter-spacing:-.02em}
.hc-card p{margin:0 auto 16px;max-width:320px;color:#5e776f;line-height:1.45;font-size:14px;font-weight:700}
.hc-card .hc-best{font-weight:900;color:#1f9b72;margin-bottom:14px}
.hc-go{width:100%;border:0;border-radius:16px;background:linear-gradient(180deg,#24a87b,#1d926a);color:#fff;font:900 18px Nunito,system-ui,sans-serif;padding:15px;box-shadow:0 5px 0 #147553}
.hc-go:active{transform:translateY(3px);box-shadow:0 2px 0 #147553}
`;

function _panel(head, body, go) {
    const best = SoloStats.best('hole');
    const o = document.createElement('div');
    o.className = 'hc-over';
    o.innerHTML = `<div class="hc-card"><div class="hc-logo">🕳️</div><h2>${head}</h2><p>${body}</p>` +
        (best ? `<div class="hc-best">Best: ${(best / 100).toFixed(1)}×</div>` : '') +
        `<button class="hc-go" type="button">${go}</button></div>`;
    o.querySelector('.hc-go').addEventListener('click', () => { o.remove(); _start(); });
    _wrap.appendChild(o);
}

function _start() {
    if (_play) { _play.destroy(); _play = null; }
    _play = Play.createPlay(_wrap, {
        players: [{ name: 'YOU', color: '#219a70', glint: '#73e2b7', bot: !!window.__holeAutoplay, skill: 0.9 }],   // __holeAutoplay: the card clip
        seconds: 60, sfx, haptic,
        onEnd: r => {
            const size = r.sizes[0], val = Math.round(size * 100);
            const record = SoloStats.record('hole', val);
            sfx(record ? 'mg_win' : 'bell');
            try { SoloStats.won(); } catch (e) {}
            _panel(record ? 'New best!' : "Time's up!", `You grew to <b>${size.toFixed(1)}×</b> and swallowed <b>${r.scores[0]}</b> thing${r.scores[0] === 1 ? '' : 's'}.`, 'Play again');
        },
    });
    window.__holePlay = _play;   // qa/hole.js reads it
}

export function mount(el) {
    unmount();
    if (!document.getElementById('hc-css')) {
        const st = document.createElement('style'); st.id = 'hc-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    _wrap = document.createElement('div');
    _wrap.className = 'hc-wrap';
    const bar = document.querySelector('#scr-sologame .bar');
    _wrap.style.top = `${bar ? Math.round(bar.getBoundingClientRect().bottom) : 0}px`;
    el.appendChild(_wrap);
    _panel('Little Big City', 'Drag anywhere to move your hole. Swallow anything smaller than you and grow. You have one minute: how big can you get?', 'Play');
}

export function unmount() {
    if (_play) { _play.destroy(); _play = null; }
    if (_wrap) { _wrap.remove(); _wrap = null; }
    if (window.__holePlay) window.__holePlay = null;
}
