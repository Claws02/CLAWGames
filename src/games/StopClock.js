// ============================================================
// STOP THE CLOCK — five targets, one STOP button, and the clock goes dark.
//
// Each round names a time (3.0–9.9 s). The clock starts, counts up in plain
// sight for a second or so, then goes dark: tap STOP when you think the target
// has come round. Every 0.002 s off costs a point from 1000 a round, so 0.25 s
// off scores 875 and two seconds scores nothing.
//
// Online (SoloArena): every phone gets the same five targets and the same
// moment the clock goes dark, from the round's seed. On the TV (board/TvQuiz.js)
// the target and the clock are on the screen and every phone is a STOP button;
// a press is timed from when the clock started, less that phone's lag.
// ============================================================
import * as Solo from '../claw-core/minigames/SoloArena.js';
import { registerMinigameCleanup } from '../claw-core/minigames/MinigameManager.js';
import { sfx, haptic } from '../claw-core/engine/AudioManager.js';
import { mount, button, neutral, finishSolo, notSolo } from './PhoneGame.js';
import * as Secret from './board/Secret.js';
import { quiz } from './board/TvQuiz.js';

const ROUNDS = 5;
const READY_MS = 1300, LATE_MS = 3000, RESULT_MS = 1600;

let _done = true, _ui = null, _raf = 0, _timers = [];
let _round = 0, _total = 0, _phase = '', _t0 = 0, _target = 0, _dark = 0;
let _clock = null, _big = null, _sub = null, _stop = null, _head = null;

/** What this phone has banked so far. */
export function soloScore() { return _total; }

export function start(isBot, onWin) {
    if (Secret.on()) return _startTv(onWin);
    if (notSolo(onWin)) return;
    _done = false; _round = 0; _total = 0; _timers = [];
    registerMinigameCleanup(_destroy);
    _ui = mount('radial-gradient(circle at 50% 35%, #3a1d5c, #160a26)');
    const { el, root } = _ui;
    _head = el('font-size:16px;letter-spacing:2px;opacity:.85;');
    _big = el('font-size:30px;line-height:1.1;', root);
    _big.className = 'bfont';
    _clock = el('font-size:min(30vw,150px);line-height:1;font-variant-numeric:tabular-nums;color:#ffd23f;text-shadow:0 6px 0 #2b1240;', root);
    _clock.className = 'bfont';
    _sub = el('font-size:18px;min-height:2.6em;');
    _stop = button(root, 'STOP', '#ff5fa2', _press);
    _stop.style.minWidth = '220px'; _stop.style.fontSize = '44px';
    _next();
}

function _destroy() {
    _done = true;
    cancelAnimationFrame(_raf);
    _timers.forEach(clearTimeout); _timers = [];
    _ui?.root.remove(); _ui = null;
}
const _after = (fn, ms) => _timers.push(setTimeout(() => { if (!_done) fn(); }, ms));

function _next() {
    _round++;
    if (_round > ROUNDS) return _end();
    // From the shared seed: the target, and when the clock goes dark.
    _target = 3 + Math.floor(Solo.draw(_round * 10) * 70) / 10;
    _dark = 0.9 + Solo.draw(_round * 10 + 1) * 0.9;
    _phase = 'ready';
    _head.textContent = `ROUND ${_round} OF ${ROUNDS} · ${_total} PTS`;
    _big.textContent = `STOP AT ${_target.toFixed(1)}s`;
    _clock.textContent = '0.00';
    _sub.textContent = 'Get ready…';
    _stop.disabled = true; _stop.style.opacity = '.45';
    neutral(`STOP AT ${_target.toFixed(1)}s`);
    sfx('countdown');
    _after(() => {
        _phase = 'run'; _t0 = performance.now();
        _stop.disabled = false; _stop.style.opacity = '1';
        _sub.textContent = 'The clock goes dark soon. Keep counting!';
        sfx('go');
        _raf = requestAnimationFrame(_tick);
    }, READY_MS);
}

function _tick() {
    if (_done || _phase !== 'run') return;
    const t = (performance.now() - _t0) / 1000;
    _clock.textContent = t < _dark ? t.toFixed(2) : '?.??';
    if (t > _target + LATE_MS / 1000) return _press();     // asleep: scored as the latest
    _raf = requestAnimationFrame(_tick);
}

function _press() {
    if (_phase !== 'run') return;
    _phase = 'result';
    cancelAnimationFrame(_raf);
    const t = (performance.now() - _t0) / 1000;
    const off = Math.abs(t - _target);
    const pts = Math.max(0, 1000 - Math.round(off * 500));
    _total += pts;
    _stop.disabled = true; _stop.style.opacity = '.45';
    _clock.textContent = t.toFixed(2);
    _sub.innerHTML = `${off < 0.05 ? '🎯 BULLSEYE! ' : ''}Off by <b>${off.toFixed(2)}s</b> · <b style="color:#4ade80">+${pts}</b>`;
    _head.textContent = `ROUND ${_round} OF ${ROUNDS} · ${_total} PTS`;
    sfx(off < 0.25 ? 'land_good' : 'land_bad'); haptic([20]);
    _after(_next, RESULT_MS);
}

function _end() {
    _phase = 'over';
    _big.textContent = 'TIME!';
    _clock.textContent = String(_total);
    _sub.textContent = 'points';
    _stop.style.display = 'none';
    sfx('mg_win');
    finishSolo(_total, `${_total} POINTS`, _destroy);
}

export function _debugState() { return { round: _round, phase: _phase, target: _target, dark: _dark, total: _total }; }

// ── On the TV ─────────────────────────────────────────────────────────────────
const TV_READY_MS = 2600, TV_RESULT_MS = 3400;
let _tv = null;   // the TV's round now (probes)
/** Probes: the round's target and when its clock started (performance.now()). */
export function _tvState() { return _tv; }

async function _startTv(onWin) {
    const Q = quiz({ bg: 'radial-gradient(circle at 50% 35%, #3a1d5c, #160a26)', onWin });
    const all = [...Array(Q.n).keys()], total = Array(Q.n).fill(0);
    const big = Q.el('font-size:52px;font-family:"Bebas Neue",sans-serif;letter-spacing:2px;', Q.main);
    const clock = Q.el('font-size:min(22vw,220px);line-height:1;font-variant-numeric:tabular-nums;color:#ffd23f;text-shadow:0 8px 0 #2b1240;font-family:"Bebas Neue",sans-serif;', Q.main);
    const sub = Q.el('font-size:28px;min-height:1.3em;', Q.main);
    all.forEach(g => Q.chip(g, { line: '0' }));
    for (let round = 1; round <= ROUNDS; round++) {
        const target = 3 + Math.floor(Math.random() * 70) / 10, dark = 0.9 + Math.random() * 0.9;
        Q.head(`ROUND ${round} OF ${ROUNDS}`); Q.bar(null);
        big.textContent = `STOP AT ${target.toFixed(1)}s`;
        clock.textContent = '0.00';
        sub.textContent = 'Get ready…';
        all.forEach(g => Q.tell(g, { title: `STOP AT ${target.toFixed(1)}s`, items: [], note: 'Your STOP button comes up when the clock starts.' }));
        sfx('countdown');
        await Q.wait(TV_READY_MS);
        if (Q.done) return;
        const t0 = performance.now();
        _tv = { round, target, t0 };
        sub.textContent = 'The clock goes dark soon. Keep counting!';
        sfx('go');
        let ticking = true;
        const tick = () => { if (!ticking || Q.done) return; const t = (performance.now() - t0) / 1000; clock.textContent = t < dark ? t.toFixed(2) : '?.??'; requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        const got = await Q.ask({ id: round, t0, ms: (target * 1000) + LATE_MS, who: all, title: `STOP AT ${target.toFixed(1)}s`, note: 'Tap STOP when you think the time has come.',
            choices: ['STOP'], mark: '⏱', quiet: true });
        ticking = false;
        if (Q.done) return;
        Q.bar(null);
        let best = -1, bestOff = Infinity;
        all.forEach(g => {
            const ans = got.get(g), t = ans ? ans.ms / 1000 : target + LATE_MS / 1000, off = Math.abs(t - target);
            const pts = Math.max(0, 1000 - Math.round(off * 500));
            total[g] += pts;
            if (off < bestOff) { bestOff = off; best = g; }
            Q.chip(g, { line: `${ans ? t.toFixed(2) + 's' : 'no stop'} · +${pts}` });
            Q.tell(g, { title: ans ? `${t.toFixed(2)}s · OFF BY ${off.toFixed(2)}s` : 'NO STOP', items: [], note: `+${pts} · ${total[g]} points` });
        });
        clock.textContent = target.toFixed(2);
        sub.textContent = best >= 0 ? `Closest: ${Q.players[best].name}, off by ${bestOff.toFixed(2)}s` : '';
        sfx('land_good');
        await Q.wait(TV_RESULT_MS);
        if (Q.done) return;
    }
    Q.finish(total, v => `${v} PTS`);
}
