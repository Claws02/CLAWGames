// ============================================================
// HOST — runs a live-room game for the whole room: on the TV if there is one,
// on the phone that opened the room if there isn't. One game, sixty steps a
// second; about fifteen times a second every phone is sent what its own player
// may see (Room.sendSim) and nothing else.
//
// Everyone starts together: nobody's game begins until every phone has the
// screen up (or WAIT_MS has passed), then the host names one moment for GO and
// every screen counts down to it on the host's clock.
//
// The round around it is an ordinary one (Room ROUND/READY/GO/RESULT).
// ============================================================
import * as Room from '../../net/Room.js';
import { DEFS } from './defs.js';
import { Screen } from './Screen.js';

const STEP = 1 / 60, SEND_MS = 66, WAIT_MS = 9000, COUNT_MS = 4300, END_MS = 4500;
let _g = null;    // the game on now

export const running = () => _g;

/** Room 'go' on the host: put the game on. */
export function begin() {
    const r = Room.simRound();
    if (!r || !Room.isHost()) return false;
    stop();
    const def = DEFS[r.type], seats = Room.seats(), n = seats.length;
    const g = _g = {
        n: r.n, type: r.type, def, seats: n, q: 0, st: 'wait', in: new Set(), t0: performance.now(), at: 0, last: performance.now(), acc: 0, sentAt: 0, away: seats.map(() => false),
        sim: def.create({ n, seed: r.seed, names: seats.map(s => s.name), quick: typeof window !== 'undefined' && !!window.__clawQuick }),
    };
    if (Room.isTv() || Room.isWatching()) {
        g.screen = new Screen({ type: r.type, big: true, def });
        g.screen.root.appendChild(_quit());
    }
    g.timer = setInterval(() => _tick(g), 16);
    return true;
}
export function stop() {
    const g = _g; if (!g) return;
    _g = null; clearInterval(g.timer); g.screen?.close();
}
Room.on('result', () => stop());
Room.on('closed', () => stop());
Room.on('simInput', (seat, m) => {
    const g = _g; if (!g || !m) return;
    if (m.k === 'in') { g.in.add(seat); return; }
    if (g.st === 'play') try { g.sim.input(seat, m); } catch (e) { console.warn('[live] input', e); }
});

function _tick(g) {
    const r = Room.simRound();
    if (_g !== g || !r || r.n !== g.n) { if (_g === g) stop(); return; }   // the room closed, or the round was ended
    const now = performance.now();
    // A tab in the background runs its timers about once a second: catch up a little, never a leap.
    const dt = Math.min(0.25, (now - g.last) / 1000); g.last = now;
    const seats = Room.seats();
    seats.forEach((s, i) => { if (!!s.away !== g.away[i]) { g.away[i] = !!s.away; g.sim.away(i, g.away[i]); } });
    const missing = seats.map((s, i) => (!s.away && !g.in.has(i) ? i : -1)).filter(i => i >= 0);
    if (g.st === 'wait' && (!missing.length || now - g.t0 > WAIT_MS)) { g.st = 'count'; g.at = now + COUNT_MS; }
    if (g.st === 'count' && now >= g.at && !(typeof document !== 'undefined' && document.hidden)) { g.st = 'play'; g.acc = 0; g.up0 = now; }
    // The host's screen is off or behind another app: the whole room pauses with it, and every phone says why.
    g.paused = typeof document !== 'undefined' && document.hidden;
    if (g.paused && g.st === 'count') g.at += dt * 1000;
    if (g.st === 'play' && !g.paused) {
        g.acc += dt;
        try { while (g.acc >= STEP && !g.sim.done) { g.sim.step(STEP); g.acc -= STEP; } }
        catch (e) { console.error('[live] step', e); g.res = g.sim.result(); g.st = 'end'; g.at = now + 1500; }
        if (g.sim.done && g.st === 'play') { g.res = g.sim.result(); g.st = 'end'; g.at = now + END_MS; }
    }
    if (g.st === 'end' && now >= g.at) { _finish(g); return; }
    const make = seat => {
        const d = { q: g.q, t: Math.round(now), st: g.st, v: g.sim.view(seat), b: g.sim.board() };
        if (g.st === 'wait') d.wait = missing;
        if (g.paused) d.paused = 1;
        if (g.st === 'count') d.at = Math.round(g.at);
        if (g.st === 'play') d.up = Math.round(now - g.up0);
        if (g.st === 'end') { d.end = g.res.title || _winner(g.res, seats); d.won = g.res.won; }
        return d;
    };
    g.q++;
    g.screen?.push(make(-1));
    if (now - g.sentAt >= SEND_MS) { g.sentAt = now; for (let i = 0; i < g.seats; i++) if (!g.away[i]) Room.sendSim(i, make(i)); }
}
const _winner = (res, seats) => { const w = res.won.map(i => seats[i].name.toUpperCase()); return w.length === 1 ? `${w[0]} WINS!` : w.length <= 3 && w.length ? `${w.slice(0, -1).join(', ')} AND ${w[w.length - 1]} WIN!` : 'A TIE!'; };
function _finish(g) {
    const res = g.res || g.sim.result(), crew = !!g.sim.board().teams, title = res.title || (res.won.length > 1 ? _winner(res, Room.seats()) : '');
    stop(); Room.finishSim(res.scores, { title, won: res.won, crew });
}

// The TV's way out of a game nobody wants to finish: two clicks, the scores so far count.
function _quit() {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'live-quit bfont'; b.textContent = 'END GAME';
    b.style.cssText = 'position:absolute;right:12px;bottom:12px;min-height:44px;padding:6px 14px;border:3px solid #2b1240;border-radius:14px;background:#fff8ee;color:#2b1240;font-size:20px;opacity:.55;cursor:pointer;';
    let armed = 0;
    b.addEventListener('click', () => {
        const g = _g; if (!g) return;
        if (Date.now() - armed > 3000) { armed = Date.now(); b.textContent = 'CLICK AGAIN TO END'; b.style.opacity = 1; setTimeout(() => { b.textContent = 'END GAME'; b.style.opacity = 0.55; }, 3000); return; }
        _finish(g);
    });
    return b;
}
