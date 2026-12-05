// ============================================================
// ROOM — Play Together's session: one phone per player, one room code.
//
// Host-authoritative. The host owns the roster and the round; everybody else
// only says hello, votes ready and reports a score. Messages ride claw-core's
// NetTransport (Trystero WebRTC; ?net=local for two tabs of one browser).
//
//   client → host   HELLO  {name}           on every peer join, until seated
//   host   → all    ROSTER {seats}          whenever it changes
//   host   → one    WAIT   {reason}         'playing' (seated after this round) | 'full'
//   host   → all    ROUND  {type, seed, n}  a game is announced
//   any    → host   READY  {}               my card is read
//   host   → all    GO     {}               the last vote landed: play
//   any    → host   SCORE  {score}          my game ended
//   client → host   BYE    {}               I tapped leave (no reconnect wait)
//   host   → all    RESULT {type, scores, pay, totals, n}
//
// Phones drop off WebRTC for a few seconds all the time (a locked screen, a
// Wi-Fi to cellular hop), so a leave is not final straight away:
// - host side: the seat is kept for SEAT_GRACE_MS, marked away. Rounds don't
//   wait on an away seat; it scores 0 if the round ends without it.
// - guest side: a lost host gets HOST_GRACE_MS to come back before the room
//   is called closed.
// Trystero keeps the same peer id for the life of the page, so a phone that
// reconnects says HELLO with the id it had and gets its own seat back.
// ============================================================
import * as T from '../claw-core/net/NetTransport.js';
import { soloRoundMs } from '../claw-core/config/MinigameRegistry.js';
import { RELEASE } from '../AppHost.js';

export const MAX_SEATS = 4;
const V = 1;
const MSG = { HELLO: 'hello', ROSTER: 'roster', WAIT: 'wait', ROUND: 'round', READY: 'ready', GO: 'go', SCORE: 'score', RESULT: 'result', BYE: 'bye' };
const SELF = 'self';
export const SEAT_GRACE_MS = 30000;
export const HOST_GRACE_MS = 30000;

let _role = null;           // 'host' | 'client' | null
let _name = 'Player';
let _hostPeer = null;       // client: who the host is
let _hostLost = null;       // client: timer while the host is gone
let _seats = [];            // host: [{ peer, name, away? }]; client: mirror from ROSTER
let _queue = [];            // host: [{ peer, name }] said hello mid-round
let _round = null;          // host: { type, seed, n, ready:Set, scores:Map, timer }
let _totals = [];
let _n = 0;
const _subs = {};
const _offs = [];

export const on = (kind, fn) => { (_subs[kind] ||= []).push(fn); };
const _emit = (kind, ...a) => (_subs[kind] || []).forEach(fn => { try { fn(...a); } catch (e) { console.error('[room]', kind, e); } });

export const role = () => _role;
export const isHost = () => _role === 'host';
export const code = () => T.roomCode();
export const seats = () => _seats.map(s => ({ name: s.name, away: !!s.away, me: s.peer === SELF || s.peer === T.selfId() }));
export const mySeat = () => seats().findIndex(s => s.me);
export const totals = () => _totals.slice();
export const codeOk = raw => T.isValidCode(raw);
export const normalise = raw => T.normaliseCode(raw);

function _send(t, body, target) { return T.send({ t, v: V, ...body }, target); }
const _present = () => _seats.filter(s => !s.away);

function _wire() {
    _offs.push(T.onMessage((m, peer) => { if (m && m.v === V) _onMsg(m, peer); }));
    _offs.push(T.onPeerJoin(peer => {
        // Always: the host dedupes, other guests ignore it. Covers a first
        // join and a reconnect after a drop alike.
        if (_role === 'client') _send(MSG.HELLO, { name: _name }, peer);
        if (_role === 'host') _broadcastRoster();
    }));
    _offs.push(T.onPeerLeave(peer => {
        if (_role === 'client' && peer === _hostPeer) return _loseHost();
        if (_role !== 'host') return;
        _queue = _queue.filter(q => q.peer !== peer);
        const s = _seats.find(x => x.peer === peer);
        if (!s) return;
        s.away = true;
        clearTimeout(s.gone);
        s.gone = setTimeout(() => _dropSeat(peer), SEAT_GRACE_MS);
        if (_round) _checkReady(), _checkRound();
        _broadcastRoster();
    }));
}

function _dropSeat(peer) {
    const i = _seats.findIndex(s => s.peer === peer);
    if (i < 0 || !_seats[i].away) return;
    _seats.splice(i, 1);
    _totals.splice(i, 1);
    if (_round) _checkRound();
    _broadcastRoster();
}

function _loseHost() {
    if (_hostLost) return;
    _emit('hostLost');
    _hostLost = setTimeout(() => { _hostLost = null; _emit('closed', 'Lost the host. Scan their code again to rejoin.'); leave(); }, HOST_GRACE_MS);
}

// ICE servers: public STUN, plus TURN when the release config names some.
// turnCredentialsUrl is fetched once per page (a Metered-style endpoint that
// answers with an iceServers array); a slow or failing fetch costs 4 s at
// most and falls back to STUN only.
let _ice = null;
async function _rtcConfig() {
    if (_ice) return _ice;
    const servers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] }, ...(RELEASE.turnServers || [])];
    if (RELEASE.turnCredentialsUrl && typeof fetch === 'function') {
        try {
            const ctl = new AbortController();
            const t = setTimeout(() => ctl.abort(), 4000);
            const r = await fetch(RELEASE.turnCredentialsUrl, { signal: ctl.signal });
            clearTimeout(t);
            const list = await r.json();
            if (Array.isArray(list)) servers.push(...list.filter(s => s && s.urls));
        } catch (e) { console.warn('[room] TURN credentials unavailable:', e && e.message); }
    }
    return (_ice = { iceServers: servers });
}
async function _connect(roomCode) {
    const opts = T.forcedStrategy() === 'local' ? {} : { rtcConfig: await _rtcConfig() };
    await T.connect(roomCode, opts);
}

export async function host(name) {
    await leave();
    _role = 'host'; _name = name || 'Host';
    _seats = [{ peer: SELF, name: _name }];
    _totals = [0]; _n = 0;
    _wire();
    await _connect(T.makeRoomCode());
    _emit('roster', seats());
    return code();
}

export async function join(roomCode, name) {
    await leave();
    _role = 'client'; _name = name || 'Player';
    _wire();
    await _connect(T.normaliseCode(roomCode));
    _send(MSG.HELLO, { name: _name });   // the host may already be here
}

export async function leave() {
    // Say goodbye so the host drops the seat now, not after the reconnect
    // wait; a moment for the data channel to flush before it closes.
    if (_role === 'client' && _hostPeer && T.isOpen() && _send(MSG.BYE, {}, _hostPeer)) await new Promise(r => setTimeout(r, 150));
    if (_round && _round.timer) clearTimeout(_round.timer);
    clearTimeout(_hostLost); _hostLost = null;
    _seats.forEach(s => clearTimeout(s.gone));
    _round = null; _role = null; _hostPeer = null; _seats = []; _queue = []; _totals = [];
    _offs.splice(0).forEach(off => { try { off(); } catch (e) {} });
    if (T.isOpen()) await T.disconnect();
}

/** Host: tell everyone the roster again (after the page comes back to the front). */
export function resync() { if (isHost()) _broadcastRoster(); }

function _broadcastRoster() {
    const list = _seats.map(s => ({ name: s.name, away: !!s.away, peer: s.peer === SELF ? T.selfId() : s.peer }));
    _send(MSG.ROSTER, { seats: list, totals: _totals });
    _emit('roster', seats());
}

// ---- host: rounds ----------------------------------------------------------------
// How long a round may run before the host scores whoever answered.
export const ROUND_CAP_MS = 90000;
const GRACE_MS = 8000;

export function startRound(type) {
    if (!isHost() || _present().length < 2) return false;
    const seed = (Math.random() * 0xffffffff) >>> 0;
    _n++;
    _round = { type, seed, n: _n, ready: new Set(), scores: new Map(), started: false };
    _send(MSG.ROUND, { type, seed, n: _n });
    _emit('round', { type, seed, n: _n });
    return true;
}

export function ready() {
    if (isHost()) _hostReady(SELF);
    else _send(MSG.READY, {}, _hostPeer);
}

export function reportScore(score) {
    if (isHost()) _hostScore(SELF, score);
    else _send(MSG.SCORE, { score: Math.round(Number(score) || 0) }, _hostPeer);
}

function _hostReady(peer) {
    const r = _round;
    if (!r || r.started) return;
    r.ready.add(peer);
    _checkReady();
}

function _checkReady() {
    const r = _round;
    if (!r || r.started) return;
    const here = _present();
    _emit('readyCount', here.filter(s => r.ready.has(s.peer)).length, here.length);
    if (here.length && here.every(s => r.ready.has(s.peer))) {
        r.started = true;
        r.players = new Set(here.map(s => s.peer));
        _send(MSG.GO, { n: r.n });
        _emit('go', { type: r.type, seed: r.seed });
        r.timer = setTimeout(() => _finishRound(), soloRoundMs(r.type, ROUND_CAP_MS) + GRACE_MS);   // golf brings a longer round
    }
}

function _hostScore(peer, score) {
    const r = _round;
    if (!r || !r.started) return;
    r.scores.set(peer, Math.max(0, Number(score) || 0));
    _checkRound();
}

// Done when every seat that started the round and is still here has scored.
function _checkRound() {
    const r = _round;
    if (r && r.started && _present().every(s => !r.players.has(s.peer) || r.scores.has(s.peer))) _finishRound();
}

// Set by the arcade: (winnerId, scores, n) => points per seat.
let _scorer = null;
export function setScorer(fn) { _scorer = fn; }

function _finishRound() {
    const r = _round;
    if (!r) return;
    if (r.timer) clearTimeout(r.timer);
    _round = null;
    const scores = _seats.map(s => r.scores.get(s.peer) || 0);
    const best = Math.max(...scores);
    const winners = scores.filter(x => x === best).length;
    const winner = winners === 1 ? scores.indexOf(best) : -1;
    const pay = _scorer ? _scorer(winner, scores, scores.length) : scores.map(() => 0);
    pay.forEach((p, i) => { _totals[i] = (_totals[i] || 0) + p; });
    const result = { type: r.type, n: r.n, scores, pay, totals: _totals.slice(), winner, names: _seats.map(s => s.name) };
    _send(MSG.RESULT, result);
    _emit('result', result);
    _admitQueue();
}

// Phones that knocked mid-round take their seats between rounds.
function _admitQueue() {
    let changed = false;
    while (_queue.length && _seats.length < MAX_SEATS) {
        const q = _queue.shift();
        _seats.push({ peer: q.peer, name: q.name });
        _totals.push(0);
        changed = true;
    }
    _queue.forEach(q => _send(MSG.WAIT, { reason: 'full' }, q.peer));
    _queue = [];
    if (changed) _broadcastRoster();
}

// ---- messages --------------------------------------------------------------------
function _onMsg(m, peer) {
    if (_role === 'host') {
        if (m.t === MSG.HELLO) {
            const name = String(m.name || 'Player').slice(0, 16);
            const mine = _seats.find(s => s.peer === peer);
            if (mine) {
                // A reconnect: same phone, same seat, same points.
                if (mine.away) { mine.away = false; clearTimeout(mine.gone); }
                return _broadcastRoster();
            }
            if (_round) {
                if (!_queue.some(q => q.peer === peer)) _queue.push({ peer, name });
                return _send(MSG.WAIT, { reason: 'playing' }, peer);
            }
            if (_seats.length >= MAX_SEATS) return _send(MSG.WAIT, { reason: 'full' }, peer);
            _seats.push({ peer, name });
            _totals.push(0);
            _broadcastRoster();
        } else if (m.t === MSG.READY) _hostReady(peer);
        else if (m.t === MSG.SCORE) _hostScore(peer, m.score);
        else if (m.t === MSG.BYE) {
            _queue = _queue.filter(q => q.peer !== peer);
            const s = _seats.find(x => x.peer === peer);
            if (s) { s.away = true; clearTimeout(s.gone); _dropSeat(peer); }
        }
        return;
    }
    if (_role !== 'client') return;
    // Only the host sends these; the first ROSTER names who that is.
    if (m.t === MSG.ROSTER) {
        _hostPeer = peer;
        if (_hostLost) { clearTimeout(_hostLost); _hostLost = null; _emit('hostBack'); }
        _seats = (m.seats || []).map(s => ({ peer: s.peer, name: s.name, away: !!s.away }));
        _totals = m.totals || [];
        _emit('roster', seats());
    } else if (m.t === MSG.WAIT) {
        _hostPeer = peer;
        _emit('wait', m.reason);
    } else if (peer !== _hostPeer || mySeat() < 0) {
        return;   // not the host, or not seated yet (waiting for the next round)
    } else if (m.t === MSG.ROUND) _emit('round', { type: m.type, seed: m.seed, n: m.n });
    else if (m.t === MSG.GO) _emit('go', {});
    else if (m.t === MSG.RESULT) { _totals = m.totals || _totals; _emit('result', m); }
}
