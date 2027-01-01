// ============================================================
// ROOM — Play Together's session: one phone per player, one room code.
//
// Host-authoritative. The host owns the roster and the round; everybody else
// only says hello, votes ready and reports scores. Messages ride claw-core's
// NetTransport (Trystero WebRTC; ?net=local for two tabs of one browser).
//
// A TV host (a laptop tab cast to the TV) takes no seat: it shows the wheel
// and the scores, and the first phone in is its captain. A phone host can sit
// out the same way (opts.watch): it runs the room and only the guests play. A phone may carry
// several players (pass the phone): it plays the round once for each of them.
//
//   client → host   HELLO  {names, pid, proto}   on joining, to every new peer, and every few s until seated
//   host   → one    REFUSE {reason}              'update' (another build), 'full', or 'removed' (by the host)
//   host   → one    WAIT   {reason}              'round': you're in from the next one
//   host   → all    ROSTER {seats, totals, tv, hostSeated, mode, rules, rid, proto, round, last, cap, skip}
//                                                cap: the captain's seat; skip: the last round called off
//   host   → all    ROUND  {type, seed, n, tv?, sat?}  a game is announced (and again to phones that lag);
//                                                tv: the TV will run it, for the seats in sat (left out: everybody),
//                                                and the last vote brings LIVE instead of GO
//   any    → host   READY  {n}                   my card is read (one per phone)
//   host   → all    GO     {n}                   the last vote landed (or the host started anyway)
//   any    → host   SCORE  {n, scores}           my players' games ended, in seat order
//   any    → host   SYNC   {n, scores}           "I sent my scores: where's the result?"
//   host   → all    RESULT {type, scores, pay, totals, n, drinks?, rules}
//   any    → all    BYE    {}                    leaving on purpose (a host's BYE closes the room)
//   captain → TV    CMD    {op, arg}            the captain's phone runs the room (TvHost's OPS): pick a game,
//                                                start, skip, settings, players, closing
//   TV     → captain CTL   {d}                  what the captain's phone should offer right now; sent on every
//                                                change and repeated each tick, to the captain's phone only
//   any    → TV     HAT    {}                   "I'll be captain": theirs at once if the captain's phone has
//                                                gone, else the captain is asked, and silence is a yes
//   TV     → one    NOTE   {m}                  a line for one phone to show
//   any    → TV     REACT  {e}                   an emoji, floated up the TV from the sender's row
//   TV     → all    LIVE   {n, type, seats}      the TV is running this game itself (DESIGN §13):
//                                                phones whose seats are listed become touchpads
//                                                (the rest watch: a game seating fewer than the room);
//                                                repeated each tick until the RESULT
//   TV     → phone  PING   {i, t0}              while the TV runs a game, every second; the phone answers
//   phone  → TV     PONG   {i, t0}              at once (TvLive holds who-tapped-first games to one lag)
//   TV     → phone  PRIV   {n, s, ver, title, items, note} what only seat s may see (its dice, its
//                                                code), shown on its phone's pad; ver counts up (not v,
//                                                the envelope's), newest wins; repeated each tick
//                                                ask: {id, choices} puts answer buttons on it
//   phone  → TV     ANS    {n, s, id, a}        seat s's answer a (a button's index) to ask id
//   phone  → TV     KEY    {n, s, k, d}         seat s's controller key k (KEYS) down (d 1) or up (d 0)
//   any    → TV     PAD    {n, s, k, x, y, a, f} a touchpad touch for seat s (finger f, 0 unless a second thumb): k down|move|up|ready,
//                                                x/y 0–1 across the pad, a = the pad's width/height
// A live round ends with the same RESULT as any other. HELLO's caps say what a
// build can do: the TV only deals a live game when every seated phone has 'live'.
//
// HELLO may carry chars and hues (each player's character and colour number,
// beside names: what they'd like), LOOK {i, char, hue} asks for another between
// rounds, and the host gives no two players the same. ROSTER's seats carry hue.
// HELLO may carry chars (each player's character, beside names) and ROSTER's
// seats then carry char: the TV draws faces. Both are optional, so a build
// without them still joins and is shown with a phone.
//   any    → host   PICK   {n, round, seat, right, ms}  a race's answer (Shell Game): right or
//                                                not, ms after that phone's cups stopped (-1: none)
//   host   → all    CALL   {n, round, winner, name, wins, done}  who answered first (fastest right
//                                                pick); repeated each tick until the next round
//   host   → phone  SIM    {n, d}               a live-room game (src/games/live/): what seat's phone should
//                                                show right now, about 15 a second. Each phone gets its own:
//                                                a secret (its word, its crew's pearl) goes to no other phone
//   phone  → host   SIN    {n, i}               that phone's stick, button or slider for the live-room game
//   any     → all   GHOST  {n, seat, s}          a racer's whereabouts, ~9 a second, during
//                                                a time trial (SoloArena ghosts); straight to
//                                                every phone, not through the host
//
// NOTHING IS SENT ONCE AND HOPED FOR. A phone drops off for a few seconds (a
// locked iPhone, a WiFi blip) and loses whatever was sent meanwhile, so every
// state can be recovered: the host repeats ROUND/GO to phones that haven't
// answered, a phone that scored asks for the RESULT until it has it, and a
// phone that comes back says HELLO with its player id (pid, kept for this
// browser tab) and gets its own seats back, points and all. A seat whose phone
// drops is AWAY, never deleted: it keeps its place and points, a round waits
// for it only briefly, and it's back the moment the phone is. Seats only ever
// go (a BYE) between rounds, so seat numbers never move while one is played.
//
// `v` is the envelope every build has read since the first and never changes;
// `proto` is the protocol inside it. A phone on another protocol is told to
// refresh instead of being ignored.
//
// Up to MAX_SEATS players: every game here is played alone on each phone and
// the scores compared, so a room scales past the four a shared screen seats.
// The host can switch drinking mode on and off at any time (setDrinking).
// ============================================================
import * as T from '../claw-core/net/NetTransport.js';
import * as Relay from './Relay.js';
import { soloRoundMs, MG_INFO, MG_PARALLEL, MG_SOLO_MS } from '../claw-core/config/MinigameRegistry.js';
import * as Drinks from '../arcade/Drinks.js';

export const MAX_SEATS = 12;
const V = 1;                  // the envelope: never change it
export const PROTO = 4;
export const REACTIONS = ['👏', '😂', '😱', '🔥', '😭', '🎉'];
const REACT_GAP_MS = 600;     // per phone: a held-down thumb can't flood the TV       // the protocol: bump on any change an older build would get wrong (3: races; 4: the captain's phone runs a TV room, and every game is announced)
const MSG = {
    HELLO: 'hello', REFUSE: 'refuse', WAIT: 'wait', ROSTER: 'roster', ROUND: 'round', READY: 'ready', GO: 'go',
    SCORE: 'score', SYNC: 'sync', RESULT: 'result', BYE: 'bye', CMD: 'cmd', GHOST: 'ghost', PICK: 'pick', CALL: 'call',
    REACT: 'react', LIVE: 'live', PAD: 'pad', PING: 'ping', PONG: 'pong', PRIV: 'priv', ANS: 'ans', KEY: 'key', SIM: 'sim', SIN: 'sin',
    CTL: 'ctl', HAT: 'hat', NOTE: 'note', LOOK: 'look',
};
const CAPS = ['live', 'priv', 'ask', 'keys', 'sim'];
/** The keys a phone's controller can press on the TV (KEY): a platformer's, and a parts tray's. */
export const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyE', 'Escape', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];
const SELF = 'self';
const TICK_MS = 3000;         // how often lagging phones are caught up
const AWAY_GRACE_MS = 20000;  // how long a round waits for a phone that dropped off mid-game
const STALL_MS = 20000;       // no progress this long: the host may start / finish without the rest
// How long a phone waits for a host that dropped off. After a whole room drops
// at once (the Wi-Fi blinks), 11 phones re-handshake through public matchmaking
// relays that rate-limit, and that took up to ~45 s in qa/netscale.js; 60 s sent
// phones home that were about to come back.
const RECONNECT_MS = 180000;
// Gap between fresh sign-ins while reconnecting, with a random spread per phone,
// so a dozen phones that lost the host together don't all hit the relays at once.
const REJOIN_FIRST_MS = [8000, 18000], REJOIN_EVERY_MS = [15000, 35000];
// A seated phone the host still shows away, after this long of saying hello, signs in afresh.
const STUCK_MS = 10000;
let _meAwaySince = 0;
const _spread = ([a, b]) => a + Math.random() * (b - a);
let _rejoinGap = _spread(REJOIN_FIRST_MS);
const SNAP_KEY = 'claw.room', PID_KEY = 'claw.pid', SNAP_MAX_AGE = 6 * 3600e3;

let _role = null;           // 'host' | 'client' | null
let _name = ['Player'];
let _chars = [];            // this phone's players' characters, beside _name
let _hues = [];             // ...and their colour numbers
let _cast = [];             // the characters there are (setCast)
let _reactAt = new Map();   // host: peer → when it last reacted
let _tvGame = null;           // host: { type, n, seats: [seat index…] } while the TV runs a game; client: the last LIVE
const _privSeen = new Map();    // client: the newest PRIV version seen per seat
let _hostPeer = null;       // client: who the host is
let _rid = null;            // this room's id: a host that reloads keeps it, another room on the same code doesn't
let _seats = [];            // host: [{ peer, pid, name, away, awayAt, bye }]; client: [{ peer, name, away }] from ROSTER
let _round = null;          // host: { type, seed, n, ready:Set, scores:Map(seat), started, timer, progressAt, stalled }
let _last = null;           // host: the last RESULT, for phones that missed it
let _waiting = new Map();   // host: peer → { pid, names }, asked to join mid-round
let _banned = new Set();    // host: player ids the host removed (they can't come back to this room)
let _tv = false;            // the host is a TV: no seat of its own
let _hostSeated = true;     // the host's own players are seats 0.. (false for a TV or a watching phone)
let _mode = 'party';        // 'party' | 'drinking'
let _rules = [];            // drinking: [{ name, rule }] for the rest of the room
let _totals = [];
let _pass = null;           // the host's look for the room: { note, look } (src/biz/pass.js; every phone checks the note)
let _n = 0;
let _skip = 0;              // the last round called off (no result)
// Who runs a TV room from their phone. The first phone in, until they pass it on. If that phone goes quiet
// somebody else stands in (_acting), and it's theirs again when they're back.
let _cap = null, _acting = null, _capShown = -1, _wasCap = false;
let _ctl = null;            // host: what the captain's phone is offered; client (captain): the last one heard
let _hat = null;            // host: somebody asking to be captain: { pid, name, until }
const _pongAt = new Map();  // host: peer → when it last answered a ping
const CAP_AWAY_MS = 8000;   // the captain's phone dropped off this long ago: somebody stands in
const CAP_QUIET_MS = 10000; // ...or it is still linked but hasn't answered for this long (a locked phone)
const HAT_MS = 12000;       // how long the captain has to say no
let _tick = null;
let _collided = false;
// client
let _status = null;         // 'seeking' | 'waiting' | 'seated' | 'refused'
let _refusal = null;
let _cur = null;            // the round this phone was dealt: { type, seed, n }
let _readyN = 0, _goN = 0, _scoredN = 0, _resN = 0, _sent = [];
let _reconnect = null, _reconnectAt = 0, _kicked = 0;
const _subs = {};
const _offs = [];

export const on = (kind, fn) => { (_subs[kind] ||= []).push(fn); };
const _emit = (kind, ...a) => (_subs[kind] || []).forEach(fn => { try { fn(...a); } catch (e) { console.error('[room]', kind, e); } });

export const role = () => _role;
export const isHost = () => _role === 'host';
export const code = () => T.roomCode();
export const isTv = () => _tv;
/** Is seat 0 the host's own phone? (Not for a TV, or a phone host sitting out.) */
export const hostSeated = () => _hostSeated;
/** This phone hosts and sits out: it runs the room, the guests play. */
export const isWatching = () => _role === 'host' && !_tv && !_hostSeated;
export const mode = () => _mode;
const _modeOf = m => (m === 'drinking' && Drinks.allowed() ? 'drinking' : 'party');
/** A client's standing: 'seeking' | 'waiting' (for the next round) | 'seated' | 'refused'. */
export const status = () => (_role === 'host' ? 'seated' : _status);
/** A client lost its host and is trying to get it back. */
export const reconnecting = () => !!_reconnect;
/** Signaling health from claw-core: { strategy, open, total }. open 0 = no matchmaking relay reachable. */
export const signal = () => (typeof T.signal === 'function' ? T.signal() : { strategy: null, open: null, total: null });
/** Host: drinking mode on or off for the room, from the next result on. */
export function setDrinking(on) {
    if (!isHost()) return;
    _mode = on && Drinks.allowed() ? 'drinking' : 'party';
    _broadcastRoster();
}
export const rules = () => _rules.slice();
/** The room's look, as the host sent it: unchecked (PassRoom.js checks it). */
export const pass = () => _pass;
/** Host: how the room looks, or null. */
export function setPass(p) { if (isHost()) { _pass = p || null; _broadcastRoster(); _emit('pass', _pass); } }
function _setPass(p) { const was = JSON.stringify(_pass); _pass = p && typeof p === 'object' ? { note: String(p.note || '').slice(0, 600), look: p.look } : null; if (JSON.stringify(_pass) !== was) _emit('pass', _pass); }
const _isMe = s => s.peer === SELF || (!!s.peer && s.peer === T.selfId());
export const seats = () => _seats.map(s => ({ name: s.name, char: s.char || null, hue: s.hue ?? null, me: _isMe(s), away: !!s.away }));
export const mySeat = () => seats().findIndex(s => s.me);
export const mySeats = () => seats().map((s, i) => (s.me ? i : -1)).filter(i => i >= 0);
const _live = () => _seats.filter(s => !s.away);
const _meAway = () => _seats.some(s => _isMe(s) && s.away);
/** The seats on the same phone as seat i (itself included). */
export const phoneOf = i => (_seats[i] ? _seats.map((s, k) => (s.peer === _seats[i].peer ? k : -1)).filter(k => k >= 0) : []);
/** Does some phone carry more than one player (pass the phone)? */
export const sharedPhone = () => { const n = {}; return _seats.some(s => (n[s.peer] = (n[s.peer] || 0) + 1) > 1); };
const _livePeers = () => [...new Set(_live().map(s => s.peer))];
/** The seat that runs the room: a TV room's captain, or the phone that opened it (-1: nobody in). */
export const captainSeat = () => (_tv ? (_role === 'host' ? _capSeat() : _capShown) : _hostSeated && _seats.length ? 0 : -1);
/** Is this the captain's phone (a TV room)? */
export const isCaptain = () => _tv && _role === 'client' && mySeats().includes(_capShown);
export const totals = () => _totals.slice();
export const codeOk = raw => T.isValidCode(raw);

function _send(t, body, target) { return T.send({ t, v: V, ...body }, target); }
const _now = () => performance.now();
const _rand = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// This browser tab's player id. sessionStorage: it survives a reload and the
// phone being locked, and two tabs (or the QA's pages) are two players.
let _memPid = null;
function _pid() {
    try {
        let p = sessionStorage.getItem(PID_KEY);
        if (!p) { p = 'p-' + _rand(); sessionStorage.setItem(PID_KEY, p); }
        return p;
    } catch (e) { return (_memPid ||= 'p-' + _rand()); }
}

function _wire() {
    _offs.push(T.onMessage((m, peer) => { if (m && m.v === V) _onMsg(m, peer); }));
    _offs.push(T.onPeerJoin(peer => {
        // Only a host answers a HELLO, so saying it to every newcomer is how a
        // phone finds its host again after either of them dropped off.
        if (_role === 'client') _hello(peer);
        if (_role === 'host') _broadcastRoster();
    }));
    _offs.push(T.onPeerLeave(peer => {
        if (_role === 'client') { if (peer === _hostPeer) _lostHost(); return; }
        if (_role !== 'host') return;
        _waiting.delete(peer);
        const mine = _seats.filter(s => s.peer === peer && !s.away);
        if (!mine.length) return;
        // Away, not gone: a locked phone is back in a few seconds.
        mine.forEach(s => { s.away = true; s.awayAt = _now(); });
        _seatsChanged();
    }));
}

const _list = names => (Array.isArray(names) ? names : [names]).map(n => String(n || '').trim().slice(0, 16)).filter(Boolean);
const _char = c => (typeof c === 'string' && /^[a-z0-9_-]{1,24}$/i.test(c) ? c : null);
const _charList = (chars, n) => Array.from({ length: n }, (_, i) => _char(Array.isArray(chars) ? chars[i] : null));
const _hue = h => (Number.isInteger(h) && h >= 0 && h < MAX_SEATS ? h : null);
const _hueList = (hues, n) => Array.from({ length: n }, (_, i) => _hue(Array.isArray(hues) ? hues[i] : null));

// ---- who looks like what (arcade/Looks.js) --------------------------------------------
/** The characters a player can be, so the host can give out free ones. */
export function setCast(ids) { _cast = ids.slice(); }
// What a seat gets when it would like (char, hue): that, or a free one where somebody has it. others: the other seats.
function _freeLook(char, hue, others) {
    const chars = new Set(others.map(s => s.char)), hues = new Set(others.map(s => s.hue));
    const c = char && !chars.has(char) && (!_cast.length || _cast.includes(char)) ? char : _cast.find(x => !chars.has(x)) || char || null;
    const h = hue !== null && !hues.has(hue) ? hue : Array.from({ length: MAX_SEATS }, (_, k) => k).find(k => !hues.has(k)) ?? 0;
    return { char: c, hue: h };
}
/** Seat i (on this phone) would like to look like this. The roster says what it got. */
export function setLook(i, { char, hue } = {}) {
    if (!mySeats().includes(i)) return;
    if (_role === 'host') return _hostLook(SELF, { i, char, hue });
    if (_hostPeer) _send(MSG.LOOK, { i, char, hue }, _hostPeer);
    // A phone that reloads says hello with what it has now.
    const k = mySeats().indexOf(i);
    _chars[k] = _char(char); _hues[k] = _hue(hue);
}
// Between rounds only: mid-game the colours are on everybody's screen already. Taken ones stay whose they are.
function _hostLook(peer, m) {
    const s = _seats[m.i];
    if (!s || s.peer !== peer || s.away) return;
    if (!_round && !_tvGame) {
        const others = _seats.filter(o => o !== s), char = _char(m.char), hue = _hue(m.hue);
        if (char && (!_cast.length || _cast.includes(char)) && !others.some(o => o.char === char)) s.char = char;
        if (hue !== null && !others.some(o => o.hue === hue)) s.hue = hue;
    }
    _broadcastRoster();
}

// ---- host / join / leave -------------------------------------------------------

/** names: this phone's players (none for a TV). opts.tv: host on a TV; opts.watch: a phone host that sits out;
 *  opts.resume: a snapshot from resumable(), to reopen this tab's room after a reload. */
export async function host(names, opts = {}) {
    const snap = opts.resume || null;
    await _teardown(!snap);
    _role = 'host'; _tv = snap ? !!snap.tv : !!opts.tv; _hostSeated = snap ? !!snap.hostSeated : !_tv && !opts.watch;
    _last = null; _waiting = new Map();
    if (snap) {
        _rid = snap.rid; _cap = snap.cap || null; _mode = _modeOf(snap.mode); _rules = snap.rules || []; _n = snap.n || 0;
        // Everyone else is away until their phone says hello again.
        _seats = [];
        snap.seats.forEach(s => {
            const look = _freeLook(_char(s.char), _hue(s.hue), _seats);
            _seats.push(s.pid === SELF ? { peer: SELF, pid: SELF, name: s.name, ...look, away: false } : { peer: null, pid: s.pid, name: s.name, ...look, away: true, awayAt: -1e9 });
        });
        _totals = _seats.map((_, i) => Number(snap.totals[i]) || 0);
    } else {
        _rid = 'r-' + _rand(); _mode = Drinks.isOn() ? 'drinking' : 'party'; _rules = []; _n = 0; _banned = new Set();
        const own = _list(names), ch = _charList(opts.chars, own.length), hu = _hueList(opts.hues, own.length);
        _seats = [];
        if (_hostSeated) (own.length ? own : ['Host']).slice(0, MAX_SEATS).forEach((name, i) => _seats.push({ peer: SELF, pid: SELF, name, ..._freeLook(ch[i] || null, hu[i] ?? null, _seats), away: false }));
        _totals = _seats.map(() => 0);
    }
    _wire();
    await _connect(snap ? snap.code : T.makeRoomCode());
    _tick = setInterval(_hostTick, TICK_MS);
    _save();
    _emit('roster', seats());
    if (snap) _emit('resumed');
    return code();
}

export async function join(roomCode, names, opts = {}) {
    await _teardown(true);
    _role = 'client'; _name = _list(names).length ? _list(names) : ['Player'];
    _chars = _charList(opts.chars, _name.length); _hues = _hueList(opts.hues, _name.length);
    _status = 'seeking';
    _wire();
    await _connect(T.normaliseCode(roomCode));
    _hello();   // the host may already be here
    _tick = setInterval(_clientTick, TICK_MS);
}

// Every link goes through here: STUN, plus the Cloudflare relay when it's set up
// and has credit this month (Relay.js). The loopback transport needs neither.
async function _connect(code) {
    await T.connect(code, T.forcedStrategy() === 'local' ? {} : await Relay.connectOpts());
}
/** The relay's state for the room screen: 'on' | 'cap' | 'off' | 'error' | 'unknown'. */
export const relayState = () => Relay.state();

function _hello(target) { _send(MSG.HELLO, { names: _name, chars: _chars, hues: _hues, caps: CAPS, pid: _pid(), proto: PROTO }, target); }

/** An emoji for the TV (a seated phone in a TV room only). */
export function react(e) {
    if (_role === 'client' && _hostPeer && _tv && REACTIONS.includes(e)) _send(MSG.REACT, { e }, _hostPeer);
}

/** Captain → TV: do this (TvHost's OPS). */
export function command(op = 'next', arg = null) { if (isCaptain() && _hostPeer) _send(MSG.CMD, { op, arg }, _hostPeer); }
/** What the captain's phone may do right now (null on any other phone). */
export const control = () => (isCaptain() ? _ctl : null);
/** Ask to be captain. */
export function askHat() { if (_role === 'client' && _hostPeer && _tv && !isCaptain()) _send(MSG.HAT, {}, _hostPeer); }

// ---- TV: the captain ----------------------------------------------------------------
const _seatOf = pid => (pid ? _seats.findIndex(s => s.pid === pid && !s.bye) : -1);
function _here(pid) {
    const s = _seats[_seatOf(pid)];
    if (!s || !s.peer) return false;
    const now = _now();
    if (s.away) return now - (s.awayAt || 0) < CAP_AWAY_MS;
    return now - (_pongAt.get(s.peer) ?? now) < CAP_QUIET_MS;
}
function _capSeat() { const a = _seatOf(_acting); return a >= 0 ? a : _seatOf(_cap); }
// Keep the room in somebody's hands: on every change of seats, and every tick.
function _mindCaptain() {
    if (_role !== 'host' || !_tv) return;
    const was = _capSeat(), stand = not => _seats.find(s => s.pid !== not && !s.bye && !s.away && _here(s.pid))?.pid || null;
    if (_seatOf(_cap) < 0) { _cap = (_seatOf(_acting) >= 0 ? _acting : null) || stand(null) || _seats.find(s => !s.bye)?.pid || null; _acting = null; }
    else if (_here(_cap)) _acting = null;
    else if (!_acting || !_here(_acting)) _acting = stand(_cap);
    const at = _capSeat();
    if (at !== was || at !== _capShown) { _capShown = at; _hat = null; _emit('captain', at, at >= 0 ? _seats[at].name : '', !!_acting); return true; }
    return false;
}
/** TV: hand the room to seat i. */
export function makeCaptain(i) {
    const s = _seats[i];
    if (!isHost() || !_tv || !s || s.bye) return false;
    _cap = s.pid; _acting = null; _hat = null;
    _pongAt.set(s.peer, _now());
    _mindCaptain(); _broadcastRoster();
    return true;
}
/** TV: somebody asked to be captain: yes or no. */
export function answerHat(yes) {
    const h = _hat; _hat = null;
    if (!h) return;
    const i = _seatOf(h.pid);
    if (yes && i >= 0) makeCaptain(i);
    else { if (i >= 0 && _seats[i].peer) _send(MSG.NOTE, { m: 'The captain is keeping the job for now.' }, _seats[i].peer); _emit('hat', null); }
}
/** TV: who is asking to be captain: { name, left (seconds) }, or null. */
export const hat = () => (_hat ? { name: _hat.name, left: Math.max(0, Math.ceil((_hat.until - _now()) / 1000)) } : null);
function _onHat(peer) {
    const i = _seats.findIndex(s => s.peer === peer && !s.away && !s.bye);
    if (i < 0 || !_tv || i === _capSeat()) return;
    const c = _seats[_capSeat()];
    if (!c || c.away || !_here(c.pid)) { makeCaptain(i); return; }
    if (_hat) return;
    _hat = { pid: _seats[i].pid, name: _seats[i].name, until: _now() + HAT_MS };
    _send(MSG.NOTE, { m: `Asking ${c.name}…` }, peer);
    _emit('hat', hat());
}
/** TV: what the captain's phone should offer now. Kept, and sent again each tick. */
export function sendControl(d) { if (isHost() && _tv) { _ctl = d; _ctlTo(); } }
function _ctlTo() {
    const s = _seats[_capSeat()];
    if (_ctl && s && s.peer && !s.away) _send(MSG.CTL, { d: _ctl }, s.peer);
}
/** Host: every score back to nothing, and the house rules with them. */
export function resetScores() {
    if (!isHost()) return;
    _totals = _seats.map(() => 0); _rules = [];
    _broadcastRoster();
}

/** Leave on purpose: the room is told (a host's leaving closes it for everyone). */
export async function leave() {
    if (_role && T.isOpen()) {
        // Stop listening first: the room's answer to our BYE must not draw a HELLO back out of us.
        _offs.splice(0).forEach(off => { try { off(); } catch (e) {} });
        if (_tick) { clearInterval(_tick); _tick = null; }
        _send(MSG.BYE, {});
        await new Promise(r => setTimeout(r, 120));   // let it go out before the links close
    }
    await _teardown(true);
}

async function _teardown(forget) {
    if (_round && _round.timer) clearTimeout(_round.timer);
    if (_tick) clearInterval(_tick);
    if (_reconnect) clearTimeout(_reconnect);
    _pingStop(); _rtts.clear();
    if (forget && _role === 'host') forgetResumable();
    _tick = null; _reconnect = null; _kicked = 0; _meAwaySince = 0;
    _round = null; _last = null; _role = null; _hostPeer = null; _rid = null; _seats = []; _totals = []; _tv = false; _rules = [];
    if (_pass) { _pass = null; _emit('pass', null); }
    _cap = _acting = _ctl = _hat = null; _capShown = -1; _wasCap = false; _skip = 0; _pongAt.clear();
    _waiting = new Map(); _reactAt = new Map(); _tvGame = null; _status = null; _refusal = null; _cur = null; _readyN = _goN = _scoredN = _resN = 0; _sent = []; _collided = false;
    _ghosts.clear(); _ghostN = 0; _raceReset(0);
    _offs.splice(0).forEach(off => { try { off(); } catch (e) {} });
    if (T.isOpen()) await T.disconnect();
}

function _broadcastRoster() {
    if (_role !== 'host') return;
    _mindCaptain();
    const list = _seats.map(s => ({ name: s.name, char: s.char || null, hue: s.hue ?? null, away: !!s.away, peer: s.peer === SELF ? T.selfId() : s.peer }));
    _send(MSG.ROSTER, {
        seats: list, totals: _totals, tv: _tv, hostSeated: _hostSeated, mode: _mode, rules: _rules,
        ...(_pass ? { pass: _pass } : {}),
        rid: _rid, proto: PROTO, round: _round ? _round.n : _tvGame ? _tvGame.n : 0, last: _last ? _last.n : 0, skip: _skip,
        ...(_tv ? { cap: _capSeat() } : {}),
    });
    _save();
    _emit('roster', seats());
}

// ---- host: the snapshot a reloaded tab reopens the room from ---------------------
function _save() {
    if (_role !== 'host') return;
    try {
        sessionStorage.setItem(SNAP_KEY, JSON.stringify({
            code: T.roomCode(), rid: _rid, tv: _tv, hostSeated: _hostSeated, mode: _mode, rules: _rules, n: _n, cap: _cap, at: Date.now(),
            seats: _seats.map(s => ({ pid: s.pid, name: s.name, char: s.char || null, hue: s.hue ?? null })), totals: _totals,
        }));
    } catch (e) { /* not kept: a reload starts afresh */ }
}

/** The room this tab was hosting before it was reloaded, if it's recent, or null. */
export function resumable() {
    if (_role) return null;
    try {
        const s = JSON.parse(sessionStorage.getItem(SNAP_KEY) || 'null');
        return s && s.code && T.isValidCode(s.code) && Date.now() - s.at < SNAP_MAX_AGE && Array.isArray(s.seats) ? s : null;
    } catch (e) { return null; }
}
export function forgetResumable() { try { sessionStorage.removeItem(SNAP_KEY); } catch (e) {} }

// ---- host: seats ------------------------------------------------------------------
function _onHello(m, peer) {
    if (m.proto !== PROTO) return _send(MSG.REFUSE, { reason: 'update', proto: PROTO }, peer);
    let pid = String(m.pid || '').slice(0, 40);
    if (!pid || pid === SELF) pid = 'peer-' + peer;
    if (_banned.has(pid)) return _send(MSG.REFUSE, { reason: 'removed' }, peer);
    const mine = _seats.filter(s => s.pid === pid);
    if (mine.length) {
        // Back again (a reload, a locked screen): the same seats and points.
        const moved = mine.some(s => s.peer !== peer || s.away);
        mine.forEach(s => { s.peer = peer; s.away = false; s.bye = false; if (Array.isArray(m.caps)) s.caps = m.caps.slice(0, 8); });
        _waiting.delete(peer);
        if (moved) { _seatsChanged(); _catchUp(peer); } else _broadcastRoster();
        return;
    }
    const want = _list(m.names || m.name), chars = _charList(m.chars, want.length), hues = _hueList(m.hues, want.length);
    // A phone whose tab was closed comes back as a stranger with the same names: if those players have dropped
    // off (or it's the captain, silent so long that somebody is standing in), it's them. (The captain's phone running out of battery is a captain who should get the job back.)
    const gone = _seats.filter(s => (s.away || (s.pid === _cap && _acting && !_here(_cap))) && !s.bye && s.peer !== SELF && !_banned.has(s.pid)), key = l => l.map(n => n.toLowerCase()).sort().join('\n');
    const old = want.length && gone.map(s => s.pid).find(p => key(_seats.filter(s => s.pid === p).map(s => s.name)) === key(want));
    if (old) {
        _seats.forEach(s => { if (s.pid === old) s.pid = pid; });
        if (_cap === old) _cap = pid;
        if (_acting === old) _acting = pid;
        return _onHello(m, peer);
    }
    const caps = Array.isArray(m.caps) ? m.caps.filter(c => typeof c === 'string').slice(0, 8) : [];
    if (_round || _tvGame) {
        _waiting.set(peer, { pid, names: want, chars, hues, caps });
        return _send(MSG.WAIT, { reason: 'round' }, peer);
    }
    if (_seats.length >= MAX_SEATS) return _send(MSG.REFUSE, { reason: 'full', max: MAX_SEATS }, peer);
    _seatNew(peer, pid, want, chars, caps, hues);
    _broadcastRoster();
}

function _seatNew(peer, pid, want, chars = [], caps = [], hues = []) {
    const room = MAX_SEATS - _seats.length;
    (want.length ? want : ['Player']).slice(0, room).forEach((name, i) => { _seats.push({ peer, pid, name, ..._freeLook(chars[i] || null, hues[i] ?? null, _seats), caps, away: false }); _totals.push(0); });
}

/** Host: take seat i out of the room, with everyone on the same phone. That
 *  phone is told, and can't rejoin this room. Mid-round the seats sit out the
 *  rest of it and go at the result (seat numbers never move during a round). */
export function remove(i) {
    const seat = _seats[i];
    if (!isHost() || !seat || seat.peer === SELF) return false;
    const mine = _seats.filter(s => s.peer === seat.peer);
    _banned.add(seat.pid);
    if (seat.peer && !seat.away) _send(MSG.REFUSE, { reason: 'removed' }, seat.peer);
    if (seat.peer) _waiting.delete(seat.peer);
    mine.forEach(s => { s.bye = true; s.away = true; s.awayAt = -1e9; s.peer = s.peer || null; });
    _seatsChanged();
    return true;
}

// Between rounds only (seat numbers stay put while one is played): drop the
// seats whose phones left on purpose, then let in whoever asked meanwhile.
function _settle() {
    if (_round || _tvGame) return;
    for (let i = _seats.length - 1; i >= 0; i--) if (_seats[i].bye && _seats[i].away) { _seats.splice(i, 1); _totals.splice(i, 1); }
    const peers = new Set(T.peerIds());
    for (const [peer, w] of _waiting) {
        if (!peers.has(peer)) continue;
        const mine = _seats.filter(s => s.pid === w.pid);
        if (mine.length) mine.forEach(s => { s.peer = peer; s.away = false; s.bye = false; });
        else if (_seats.length < MAX_SEATS) _seatNew(peer, w.pid, w.names, w.chars, w.caps, w.hues);
        else _send(MSG.REFUSE, { reason: 'full', max: MAX_SEATS }, peer);
    }
    _waiting.clear();
}

function _seatsChanged() {
    const r = _round;
    if (r) {
        if (r.started) { _checkRound(); setTimeout(_checkRound, AWAY_GRACE_MS + 100); }
        else _hostReady(null);
    } else _settle();
    _broadcastRoster();
}

// A phone that just came back: whatever round is on.
function _catchUp(peer) {
    if (_tvGame) { _send(MSG.LIVE, _liveMsg(), peer); _privTo(peer); }
    const r = _round;
    if (!r) return;
    _send(MSG.ROUND, _roundMsg(r), peer);
    if (r.started) _send(MSG.GO, { n: r.n }, peer);
}
// Does peer hold a player of this round? (A TV game can seat fewer than the room.)
const _plays = (r, peer) => !r.sat || r.sat.some(i => _seats[i]?.peer === peer);

// Every few seconds: a phone that hasn't answered the round gets it again.
function _hostTick() {
    if (_tv) {
        // Is the captain still there? A locked phone stays linked for a while: only silence tells.
        const s = _seats[_capSeat()], c = _seats[_seatOf(_cap)];
        // Only those two are asked, so only their silence means anything: a captain who passed it on can still stand in later.
        for (const q of _seats) if (q !== s && q !== c) _pongAt.delete(q.peer);
        for (const q of new Set([s, c])) if (q && q.peer && !q.away) { if (!_pongAt.has(q.peer)) _pongAt.set(q.peer, _now()); _send(MSG.PING, { i: 0, t0: _now() }, q.peer); }
        if (_hat && _now() > _hat.until) answerHat(true);
        if (_mindCaptain()) _broadcastRoster();
        _ctlTo();
    }
    if (_tvGame) { _send(MSG.LIVE, _liveMsg()); _privTo(); }
    const r = _round;
    if (!r) return;
    for (const p of _livePeers()) {
        if (p === SELF) continue;
        if (!r.started) { if (!r.ready.has(p)) _send(MSG.ROUND, _roundMsg(r), p); }
        else if (_seats.some(s => s.peer === p && !s.away && !r.scores.has(s))) _catchUp(p);
    }
    if (r.started && r.race) _repeatCalls();
    if (r.started) _checkRound();   // an away seat's grace may be up
    if (!_round) return;
    // Stuck on somebody: let the host go on without them.
    const missing = _missing(r);
    if (!r.stalled && missing.length && _now() - r.progressAt >= STALL_MS && (!r.started || r.scores.size > 0)) {
        r.stalled = true;
        _emit('stall', r.started ? 'score' : 'ready', missing);
    }
}

// Who the round is waiting for (one name per phone; 💤 for a phone that dropped off).
function _missing(r) {
    const out = [], seen = new Set();
    _seats.forEach(s => {
        if (seen.has(s.peer)) return;
        const waiting = r.started ? !r.scores.has(s) : !s.away && !r.ready.has(s.peer) && _plays(r, s.peer);
        if (waiting) { seen.add(s.peer); out.push(s.name + (s.away ? ' 💤' : '')); }
    });
    return out;
}

// ---- host: rounds ----------------------------------------------------------------
// How long a round may run before the host scores whoever answered.
export const ROUND_CAP_MS = 90000;
const GRACE_MS = 8000;

/** opts.tv: the TV will run it (TvLive), for the room seats in opts.sat, or everybody. */
export function startRound(type, { tv = false, sat = null } = {}) {
    if (!isHost() || _seats.length < 2 || _round || _tvGame || (tv ? !_tv || !liveReady() : roomNeeds(type))) return false;
    const seats = tv && Array.isArray(sat) ? [...new Set(sat)].filter(i => Number.isInteger(i) && i >= 0 && i < _seats.length) : null;
    if (seats && seats.length < 2) return false;
    const seed = (Math.random() * 0xffffffff) >>> 0;
    _n++;
    const race = !tv && RACES.includes(type) && raceable();
    _round = { type, seed, n: _n, race, tv, sat: seats, ready: new Set(), scores: new Map(), started: false, progressAt: _now(), stalled: false };
    _send(MSG.ROUND, _roundMsg(_round));
    _ghosts.clear(); _ghostN = _n;
    _raceReset(_n);
    _emit('round', { type, seed, n: _n, race, tv, sat: seats });
    _hostReady(null);
    return true;
}
/** Host: call the round off, whatever it's doing: no result, no points. */
export function cancelRound() {
    if (!isHost() || (!_round && !_tvGame)) return false;
    if (_round?.timer) clearTimeout(_round.timer);
    _skip = (_round || _tvGame).n;
    _round = null; _tvGame = null; _pingStop();
    _settle();
    _emit('cancelled', _skip);
    _broadcastRoster();
    return true;
}
/** Host: the round on now: { type, n, tv, started }, or null. */
export const roundOn = () => (_round ? { type: _round.type, n: _round.n, tv: !!_round.tv, started: _round.started } : _tvGame ? { type: _tvGame.type, n: _tvGame.n, tv: true, started: true } : null);
/** Host: who has tapped ready in the round announced, by seat. */
export const readySeats = () => _seats.map(s => !!_round && (_round.started || _round.ready.has(s.peer)));

// ---- live-room games: one game on the host, every phone in it at once -------------
// Capture the Pearl and friends (src/games/live/) aren't a score each: the host (the
// TV, or the phone that opened the room) runs the one game, sends every phone what
// that player may see, and hears its stick and buttons back. The round itself is an
// ordinary one (ROUND, READY, GO, RESULT), so it needs no TV; only the scores come
// from the host (finishSim) instead of from the phones.
const _simGame = type => (MG_INFO[type] && MG_INFO[type].room) || null;

/** Why this room can't play a live-room game yet ('' if it can, or if `type` isn't one). */
export function roomNeeds(type) {
    const g = _simGame(type);
    if (!g) return '';
    const n = _seats.filter(s => !s.bye).length;
    if (n < g.min) return `Needs ${g.min} players`;
    if (n > g.max) return `Up to ${g.max} players`;
    if (sharedPhone()) return 'Needs a phone each';
    if (isHost() && !_seats.every(s => s.peer === SELF || (s.caps || []).includes('sim'))) return 'A phone needs a refresh';
    return '';
}
/** The live-room round being played: { type, seed, n }, or null. */
export const simRound = () => (_round && _round.started && _simGame(_round.type) ? { type: _round.type, seed: _round.seed, n: _round.n } : null);
/** Host: what seat's phone should show right now. */
export function sendSim(seat, d) {
    const r = _round, s = _seats[seat];
    if (!isHost() || !r || !r.started || !s || s.away) return;
    if (s.peer === SELF) _emit('sim', d);
    else _send(MSG.SIM, { n: r.n, d }, s.peer);
}
/** This phone's stick, button or slider. */
export function sendSimInput(i) {
    if (isHost()) { const k = mySeat(); if (k >= 0 && simRound()) _emit('simInput', k, i); return; }
    if (_cur && _hostPeer) _send(MSG.SIN, { n: _cur.n, i }, _hostPeer);
}
/** Host: the live-room game is over. scores: one per seat; extra: { title, won, crew } for the result screens. */
export function finishSim(scores, extra = {}) {
    const r = _round;
    if (!isHost() || !r || !r.started || !_simGame(r.type)) return false;
    if (r.timer) clearTimeout(r.timer);
    _round = null;
    const all = _seats.map((_, i) => _clamp(r.type, Math.round(Number(scores[i]) || 0)));
    const best = Math.max(...all), top = all.filter(x => x === best).length;
    _result(r, all, top === 1 ? all.indexOf(best) : -1, { title: String(extra.title || '').slice(0, 60), won: Array.isArray(extra.won) ? extra.won : [], crew: !!extra.crew });
    return true;
}

/** Host: start the round now, without the phones that haven't tapped ready (they're sent it anyway). */
export function startNow() { const r = _round; if (isHost() && r && !r.started) _go(r); }
/** Host: end the round now; whoever hasn't reported scores 0. */
export function finishNow() { const r = _round; if (isHost() && r && r.started) _finishRound(); }

export function ready() {
    if (isHost()) return _hostReady(SELF);
    if (!_cur) return;
    _readyN = _cur.n;
    _send(MSG.READY, { n: _cur.n }, _hostPeer);
}

/** scores: one per player on this phone, in seat order (a number for one). */
export function reportScore(scores) {
    const list = (Array.isArray(scores) ? scores : [scores]).map(x => Math.round(Number(x) || 0));
    if (isHost()) return _hostScore(SELF, list);
    if (!_cur) return;
    _scoredN = _cur.n; _sent = list;
    _send(MSG.SCORE, { n: _cur.n, scores: list }, _hostPeer);
}

// The most a game can honestly score, about twice over (a phone reporting more
// has been tampered with). Games whose top score can't be worked out from the
// code only get the sanity ceiling, so a real score is never cut.
const SCORE_MAX = {
    lootcatch: 60, treeclimb: 60,                          // capped at 30 in the game
    speedboat: 3000, riftdive: 3000, kartgp: 5000,         // 1000 + seconds left × 10
    stopclock: 10000, trivia: 4000,                        // 5 × 1000, 10 × 200
    higherlower: 1100, shellgame: 520, steadyhand: 2000,   // 51 calls, 25 shuffles, seconds × 10
};
const SCORE_CEILING = 100000;
const _clamp = (type, v) => Math.min(Math.max(0, Number(v) || 0), SCORE_MAX[type] || SCORE_CEILING);

// Passing the phone round takes a little longer than handing it over.
const PASS_MS = 15000;

function _hostReady(peer) {
    const r = _round;
    if (!r || r.started) return;
    if (peer) {
        if (!_live().some(s => s.peer === peer)) return;   // not one of ours (yet)
        if (!r.ready.has(peer)) r.progressAt = _now();
        r.ready.add(peer);
    }
    const peers = _livePeers().filter(p => _plays(r, p));
    _emit('readyCount', peers.filter(p => r.ready.has(p)).length, peers.length, _missing(r));
    if (peers.length && peers.every(p => r.ready.has(p))) _go(r);
}

function _go(r) {
    if (r.tv) {
        // The TV runs this one: its players' phones turn into pads, the rest watch.
        _round = null;
        _tvGame = { type: r.type, n: r.n, seats: r.sat || _seats.map((_, i) => i) };
        _send(MSG.LIVE, _liveMsg());
        _broadcastRoster();
        _pingStart();
        _emit('tvgo', live());
        return;
    }
    r.started = true; r.progressAt = _now(); r.stalled = false;
    _send(MSG.GO, { n: r.n });
    _emit('go', { type: r.type, seed: r.seed });
    const peers = [...new Set(_seats.map(s => s.peer))];
    const most = Math.max(1, ...peers.map(p => _seats.filter(s => s.peer === p).length));
    // golf brings a longer round; a passed phone plays it once per player; a 3D
    // time trial can take a slow phone a few seconds more just to load
    const grace = GRACE_MS + (MG_SOLO_MS[r.type] ? 7000 : 0);
    r.timer = setTimeout(() => _finishRound(), most * (soloRoundMs(r.type, ROUND_CAP_MS) + grace) + (most - 1) * PASS_MS);
}

function _hostScore(peer, list) {
    const r = _round;
    if (!r || !r.started) return;
    let k = 0, fresh = false;
    _seats.forEach(s => {
        if (s.peer !== peer) return;
        const v = _clamp(r.type, list[k++]);
        if (!r.scores.has(s)) fresh = true;
        r.scores.set(s, v);
    });
    if (!fresh) return;   // a repeat (SYNC): nothing new
    r.progressAt = _now(); r.stalled = false;
    _emit('scoreCount', _seats.filter(s => r.scores.has(s)).length, _seats.length, _missing(r));
    _checkRound();
}

function _checkRound() {
    const r = _round;
    if (!r || !r.started) return;
    if (!_seats.length) { if (r.timer) clearTimeout(r.timer); _round = null; return; }
    // A seat whose phone dropped off gets a grace period to come back and report.
    const now = _now();
    if (_seats.every(s => r.scores.has(s) || (s.away && now - s.awayAt >= AWAY_GRACE_MS))) _finishRound();
}

// Set by the arcade: (winnerId, scores, n) => points per seat.
let _scorer = null;
export function setScorer(fn) { _scorer = fn; }

function _finishRound() {
    const r = _round;
    if (!r) return;
    if (r.timer) clearTimeout(r.timer);
    _round = null;
    const scores = _seats.map(s => r.scores.get(s) || 0);
    const best = Math.max(...scores);
    const winners = scores.filter(x => x === best).length;
    _result(r, scores, winners === 1 ? scores.indexOf(best) : -1);
}

function _result(r, scores, winner, extra = {}) {
    // extra.sat: only these seats played (a live game seating fewer than the room).
    // Points and drinks are worked out among them, as if the room were just them.
    const sat = Array.isArray(extra.sat) ? extra.sat : scores.map((_, i) => i);
    const sub = sat.map(i => scores[i]), subWin = sat.indexOf(winner);
    const subPay = _scorer ? _scorer(subWin, sub, sub.length) : sub.map(() => 0);
    const pay = scores.map(() => 0);
    sat.forEach((seat, i) => { pay[seat] = subPay[i] || 0; });
    pay.forEach((p, i) => { _totals[i] = (_totals[i] || 0) + p; });
    const names = _seats.map(s => s.name);
    let drinks = null;
    if (_mode === 'drinking' && sub.length >= 2) {
        const d = Drinks.sips(sub);
        drinks = { ...d, sips: scores.map(() => 0), give: d.give >= 0 ? sat[d.give] : -1 };
        sat.forEach((seat, i) => { drinks.sips[seat] = d.sips[i] || 0; });
        const rule = Drinks.drawRule(sub, _rules.map(x => x.rule));
        if (rule) { drinks.rule = { name: names[sat[rule.seat]], rule: rule.rule }; _rules.push(drinks.rule); }
    }
    const result = { type: r.type, n: r.n, scores, pay, totals: _totals.slice(), winner, names, drinks, rules: _rules.slice(), mode: _mode, ...extra };
    _last = result;
    _send(MSG.RESULT, result);
    _emit('result', result);
    _settle();
    _broadcastRoster();
}

// ---- live rounds: the TV runs the game, the phones are touchpads ------------------
// go: everyone has said they're ready already, so a pad opens ready to play.
const _liveMsg = () => ({ n: _tvGame.n, type: _tvGame.type, seats: _tvGame.seats, ...(_tvGame.asks ? {} : { go: 1 }) });

/** Does every seated phone understand live rounds? (An older build would sit there.) */
export const liveReady = () => _seats.length > 0 && _seats.every(s => s.peer === SELF || (s.caps || []).includes('live'));
/** Can every seated phone show what only its player may see (PRIV)? */
export const privReady = () => _seats.length > 0 && _seats.every(s => s.peer === SELF || (s.caps || []).includes('priv'));
/** Can every seated phone answer the TV's questions (PRIV ask, ANS)? */
export const askReady = () => _seats.length > 0 && _seats.every(s => s.peer === SELF || (s.caps || []).includes('ask'));
/** Can every seated phone be a controller (KEY)? */
export const keysReady = () => _seats.length > 0 && _seats.every(s => s.peer === SELF || (s.caps || []).includes('keys'));
/** Host: the live round on, or null. */
export const live = () => (_tvGame ? { ..._tvGame, seats: _tvGame.seats.slice() } : null);

/**
 * TV: start a game the TV runs itself, for every seat, or for `sat` (room seats,
 * at least two) when the game seats fewer than the room: the rest watch this one.
 * The game's players are `sat` in order (game player i is room seat sat[i]).
 */
export function startLive(type, sat = null) {
    if (!isHost() || !_tv || _round || _tvGame || _seats.length < 2 || !liveReady()) return false;
    const all = _seats.map((_, i) => i);
    const seats = Array.isArray(sat) ? [...new Set(sat)].filter(i => Number.isInteger(i) && i >= 0 && i < _seats.length) : all;
    if (seats.length < 2) return false;
    _n++;
    _tvGame = { type, n: _n, seats, asks: true };   // dealt cold (probes): each phone still taps READY
    _send(MSG.LIVE, _liveMsg());
    _broadcastRoster();
    _pingStart();
    return true;
}

// ---- TV: how far each phone is (round trips while the TV runs a game) ----------
// A live game that is judged on who tapped first holds every phone's touches to
// the same lag (TvLive's FAIR games), so it needs to know how late each phone's
// touches arrive: half the round trip, the least of the last eight, every second.
// An older phone doesn't answer, and counts as no lag.
const PING_MS = 1000, PING_KEEP = 8;
let _pingTimer = 0, _pingI = 0;
const _rtts = new Map();   // peer → [ms…]
function _pingStart() {
    clearInterval(_pingTimer);
    const ping = () => {
        if (!_tvGame || !isHost()) return _pingStop();
        const peers = new Set(_seats.filter(s => s.peer !== SELF && !s.away).map(s => s.peer));
        peers.forEach(peer => _send(MSG.PING, { i: ++_pingI, t0: _now() }, peer));
    };
    ping();
    _pingTimer = setInterval(ping, PING_MS);
}
function _pingStop() { clearInterval(_pingTimer); _pingTimer = 0; }
function _hostPong(peer, m) {
    const t0 = Number(m.t0), rtt = _now() - t0;
    if (!Number.isFinite(t0) || rtt < 0 || rtt > 5000) return;
    const list = _rtts.get(peer) || [];
    _pongAt.set(peer, _now());
    if (!m.i) return;   // only asking if the captain is there
    list.push(rtt); if (list.length > PING_KEEP) list.shift();
    _rtts.set(peer, list);
}
/** TV: how many ms after a touch on seat's phone it reaches the TV (null: not known yet). */
export function oneWay(seat) {
    const s = _seats[seat];
    if (!s) return null;
    if (s.peer === SELF) return 0;
    const list = _rtts.get(s.peer);
    return list && list.length ? Math.min(...list) / 2 : null;
}

// ---- TV: what only one player may see (PRIV) -----------------------------------
// A game with secrets (Liar's Dice's dice, Code Breaker's code) shows the table
// on the TV and each player's secret on their own phone only. The newest card
// per seat is kept and sent again each tick, so a phone that blinked off gets it.
const PRIV_ITEMS = 8;
let _privV = 0;
/** TV: show `card` ({ title, items: [{ t, c }], note }) on seat's phone only. */
export function sendPriv(seat, card) {
    const L = _tvGame;
    if (!isHost() || !L || !L.seats.includes(seat) || !_seats[seat]) return false;
    const items = Array.isArray(card?.items) ? card.items.slice(0, PRIV_ITEMS).map(i => ({ t: String(i?.t ?? '').slice(0, 4), c: String(i?.c ?? '').slice(0, 9) })) : [];
    const m = { n: L.n, s: seat, ver: ++_privV, title: String(card?.title ?? '').slice(0, 60), items, note: String(card?.note ?? '').slice(0, 140) };
    // Answer buttons (a quiz on the TV): up to four, short.
    const ask = card?.ask;
    if (ask && Number.isInteger(ask.id) && Array.isArray(ask.choices) && ask.choices.length)
        m.ask = { id: ask.id, choices: ask.choices.slice(0, 4).map(c => String(c ?? '').slice(0, 60)) };
    (L.priv || (L.priv = new Map())).set(seat, m);
    const peer = _seats[seat].peer;
    if (peer === SELF) _emit('priv', seat, m);
    else _send(MSG.PRIV, m, peer);
    return true;
}
// Every kept card again, to one peer or to each card's own phone.
function _privTo(only) {
    const L = _tvGame;
    if (!L || !L.priv) return;
    L.priv.forEach((m, seat) => {
        const peer = _seats[seat]?.peer;
        if (!peer || peer === SELF || (only && peer !== only)) return;
        _send(MSG.PRIV, m, peer);
    });
}

/**
 * TV: the live game is over. winner is a seat (−1: a draw); standings, if the
 * game gave them, are a score per seat. Pays out and sends the RESULT.
 */
export function endLive(winner, standings) {
    const L = _tvGame;
    if (!isHost() || !L) return null;
    _tvGame = null;
    _pingStop();
    // winner and standings are by game player; game player i is room seat L.seats[i].
    const sat = L.seats, k = sat.length;
    const ok = Array.isArray(standings) && standings.length >= k && standings.slice(0, k).every(v => Number.isFinite(Number(v)));
    // A game's standings can be anything ordered (survival times, a huge
    // number for "never fell"): keep only the order, as places. The best
    // standing scores k-1, the worst 0, ties share.
    const raw = ok ? standings.slice(0, k).map(Number) : sat.map((_, i) => (i === winner ? 1 : 0));
    const sub = raw.map(v => raw.filter(x => x < v).length);
    const w = Number.isInteger(winner) && winner >= 0 && winner < k ? sat[winner] : -1;
    if (k === _seats.length) { _result(L, sub, w, { live: true }); return _last; }
    // Some watched: they score nothing this round and sit below every player.
    const scores = _seats.map(() => -1);
    sat.forEach((seat, i) => { scores[seat] = sub[i]; });
    _result(L, scores, w, { live: true, sat: sat.slice() });
    return _last;
}

/** Phone: a touch on the pad for seat s (one of this phone's). */
export function sendPad(s, k, x, y, a, f = 0) {
    if (_role !== 'client' || !_hostPeer || !_tvGame) return;
    // f: which finger (0, or 1 for a two-thumb game's second thumb); left out when 0, as older builds send.
    _send(MSG.PAD, { n: _tvGame.n, s, k, x: +(+x).toFixed(4), y: +(+y).toFixed(4), a: +(+a).toFixed(3), ...(f ? { f: 1 } : {}) }, _hostPeer);
}

/** Phone: seat s's answer (a button's index) to the TV's question `id`. */
export function sendAns(s, id, a) {
    if (_role !== 'client' || !_hostPeer || !_tvGame) return;
    _send(MSG.ANS, { n: _tvGame.n, s, id, a }, _hostPeer);
}
function _hostAns(peer, m) {
    const L = _tvGame;
    if (!L || m.n !== L.n || !L.seats.includes(m.s) || !_seats[m.s] || _seats[m.s].peer !== peer) return;
    if (!Number.isInteger(m.id) || !Number.isInteger(m.a) || m.a < 0 || m.a > 3) return;
    _emit('ans', m.s, m.id, m.a);
}

/** Phone: seat s's controller key k down or up. */
export function sendKey(s, k, down) {
    if (_role !== 'client' || !_hostPeer || !_tvGame || !KEYS.includes(k)) return;
    _send(MSG.KEY, { n: _tvGame.n, s, k, d: down ? 1 : 0 }, _hostPeer);
}
function _hostKey(peer, m) {
    const L = _tvGame;
    if (!L || m.n !== L.n || !L.seats.includes(m.s) || !_seats[m.s] || _seats[m.s].peer !== peer || !KEYS.includes(m.k)) return;
    _emit('key', m.s, m.k, m.d === 1);
}

function _hostPad(peer, m) {
    const L = _tvGame;
    if (!L || m.n !== L.n || !L.seats.includes(m.s) || !_seats[m.s] || _seats[m.s].peer !== peer) return;
    if (!['down', 'move', 'up', 'ready'].includes(m.k)) return;
    const x = Math.min(1, Math.max(0, Number(m.x) || 0)), y = Math.min(1, Math.max(0, Number(m.y) || 0));
    const a = Math.min(4, Math.max(0.2, Number(m.a) || 0.5));
    _emit('pad', m.s, m.k, x, y, a, m.f === 1 ? 1 : 0);
}

// ---- client: keeping up ---------------------------------------------------------
// Where this phone is in the round it was dealt.
function _phase() {
    const n = _cur ? _cur.n : 0;
    if (!_cur || _resN >= n) return 'idle';
    if (_scoredN === n) return 'scored';
    if (_goN === n) return 'playing';
    if (_readyN === n) return 'ready';
    return 'card';
}

function _clientTick() {
    if (_reconnect) {
        _hello();   // the host may be back under a new id (it reloaded)
        // Past ten seconds, sign in to the room afresh: the signaling may have dropped us too.
        if (_now() - Math.max(_reconnectAt, _kicked) > _rejoinGap) { _kicked = _now(); _rejoinGap = _spread(REJOIN_EVERY_MS); _rejoin(); }
        return;
    }
    // Not seated yet (looking, queued for the next round, or the room was full): keep asking.
    if (_status !== 'seated') {
        if (!(_status === 'refused' && _refusal !== 'full')) _hello(_hostPeer || undefined);
        return;
    }
    // Seated, but the link to the host is gone from this side without a leave (seen after a
    // relay outage: the host's link went from this phone's list and its rosters stopped):
    // treat it as losing the host, which signs in afresh if it doesn't come back.
    if (_hostPeer && !T.peerIds().includes(_hostPeer)) { _meAwaySince = 0; _lostHost(); return; }
    // Seated, but the host still shows this phone away: say hello again. If that doesn't
    // seat it within STUCK_MS, the link is one-way: sign in afresh as if the host were lost.
    if (_hostPeer && _meAway()) {
        _meAwaySince ||= _now();
        if (_now() - _meAwaySince > STUCK_MS) { _meAwaySince = 0; _lostHost(); return; }
        _hello(_hostPeer);
    } else _meAwaySince = 0;
    // Scored, and no result yet: ask (sending the scores again, in case they were lost).
    if (_hostPeer && _phase() === 'scored') _send(MSG.SYNC, { n: _cur.n, scores: _sent }, _hostPeer);
}

async function _rejoin() {
    if (typeof window !== 'undefined') window.__clawRejoins = (window.__clawRejoins || 0) + 1;   // qa/netscale.js reads it
    const c = T.roomCode();
    const was = _role, rid = _rid;
    if (!c || !was) return;
    // The room may be left while this is in flight: never reopen a link nobody wants.
    const gone = () => _role !== was || _rid !== rid;
    try {
        await T.disconnect();
        if (gone()) return;
        await _connect(c);
        if (gone()) { await T.disconnect(); return; }
        if (_role === 'client') _hello();
    } catch (e) { /* again on the next tick */ }
}

// Coming back to the page (screen unlocked, app switched back): if the links
// went while it was away, sign in to the room afresh rather than waiting.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
    if (document.hidden || !_role) return;
    setTimeout(() => {
        if (_role === 'client' && _reconnect) { _kicked = _now(); _rejoin(); }
        else if (_role === 'host' && !T.peerIds().length && _seats.some(s => s.away && !s.bye && s.peer !== SELF)) _rejoin();
    }, 1500);
});

function _lostHost() {
    if (_reconnect) return;
    _reconnectAt = _now(); _kicked = 0; _rejoinGap = _spread(REJOIN_FIRST_MS);   // first fresh sign-in at 8–18 s, then every 15–35 s
    _reconnect = setTimeout(() => { _emit('closed', 'Lost the host. The room has closed.'); _teardown(true); }, RECONNECT_MS);
    _emit('reconnecting');
}

function _onRoster(m, peer) {
    if (_hostPeer && peer !== _hostPeer) {
        // The host reloaded and reopened the room: same room id, new peer.
        if (_reconnect && m.rid && m.rid === _rid) _hostPeer = peer;
        else { if (!_collided) { _collided = true; _emit('collision'); } return; }
    }
    if (!_hostPeer) { _hostPeer = peer; _rid = m.rid || null; }
    _seats = (m.seats || []).map(s => ({ peer: s.peer, name: s.name, char: _char(s.char), hue: _hue(s.hue), away: !!s.away }));
    _totals = m.totals || [];
    _capShown = _tv || m.tv ? (Number.isInteger(m.cap) ? m.cap : 0) : -1;
    _tv = !!m.tv; _hostSeated = m.hostSeated ?? !_tv; _mode = _modeOf(m.mode); _rules = Drinks.allowed() ? m.rules || [] : []; _setPass(m.pass);
    if (_reconnect) { clearTimeout(_reconnect); _reconnect = null; _emit('reconnected'); }
    const seated = mySeat() >= 0;
    if (seated) _status = 'seated';
    else if (_status === 'seated') { _status = 'seeking'; _hello(_hostPeer); }
    // The host shows this phone away, yet this phone never lost the host: only the host's side
    // of the link dropped and came back under the same id (WebRTC can do that after a relay
    // outage), so nothing here said hello again. Say it now, or the seat stays away for good.
    if (seated && _meAway()) _hello(_hostPeer);
    if (isCaptain() !== _wasCap) { _wasCap = isCaptain(); if (!_wasCap) _ctl = null; _emit('captain', _capShown, _seats[_capShown]?.name || '', _wasCap); }
    // The captain called the round off: back to the room, nothing scored.
    if (m.skip > _resN && ((_cur && _cur.n === m.skip) || (_tvGame && _tvGame.n === m.skip))) {
        _resN = m.skip; _tvGame = null;
        _emit('dropped', { n: m.skip, skipped: true });
    }
    // The round this phone was in is gone (the host reloaded mid-round): back to the room.
    if (_cur && m.round !== undefined && ['card', 'ready', 'playing', 'scored'].includes(_phase())
        && m.round !== _cur.n && (m.last || 0) < _cur.n) {
        _resN = _cur.n; _tvGame = null;
        _emit('dropped', { ..._cur });
    }
    _emit('roster', seats());
}

// ---- ghosts: where everyone is in a time trial -----------------------------------
const _ghosts = new Map();   // seat index → { s, at }, this round only
const GHOST_MAX = 256;       // bytes of JSON: a kart's state is under 80
let _ghostN = 0;

/** This phone's racer (seat = which of its players is racing). */
export function sendGhost(seat, s) {
    if (!_role || !_ghostN) return;
    _send(MSG.GHOST, { n: _ghostN, seat, s });
}
/** Everyone heard from this round: [{ seat, s, at }]. */
export const ghosts = () => [..._ghosts].map(([seat, g]) => ({ seat, s: g.s, at: g.at }));

function _onGhost(m, peer) {
    // Only for the round in play, and only for a seat that phone really holds.
    if (m.n !== _ghostN || !_seats[m.seat] || _seats[m.seat].peer !== peer || !m.s || typeof m.s !== 'object') return;
    if (JSON.stringify(m.s).length > GHOST_MAX) return;   // a racer is a few numbers, never a payload
    _ghosts.set(m.seat, { s: m.s, at: _now() });
}

// ---- races: who answered first (Shell Game across phones) ------------------------
// A race is a parallel game where each round goes to the fastest RIGHT answer on
// any phone. Every phone plays the same shuffles and sends PICK with how long it
// took after ITS cups stopped, so the network can't make a fast hand slow. The
// host calls the round once everyone has picked, or RACE_GRACE_MS after the first
// right answer arrives (a slower link still gets heard), or RACE_WAIT_MS after the
// first pick at all (a phone that dropped off). Only when every phone holds one
// player: a passed-round phone can't race itself (that room plays it as before).
export const RACES = ['shellgame'];
export const RACE_TO = 3;
const RACE_GRACE_MS = 700, RACE_WAIT_MS = 7000;
let _raceN = 0, _wins = {};
const _calls = new Map(), _picks = new Map(), _raceTimers = [];

/** Can this room race? Two or more players, each on a phone of their own. */
export function raceable() {
    const per = new Map();
    for (const s of _seats) if (!s.bye) per.set(s.peer, (per.get(s.peer) || 0) + 1);
    return per.size >= 2 && [...per.values()].every(n => n === 1);
}
function _roundMsg(r) { return { type: r.type, seed: r.seed, n: r.n, ...(r.race ? { race: true } : {}), ...(r.tv ? { tv: 1, ...(r.sat ? { sat: r.sat } : {}) } : {}) }; }
function _raceReset(n) { _raceN = n; _wins = {}; _calls.clear(); _picks.clear(); _raceTimers.splice(0).forEach(clearTimeout); }

/** This phone's answer for round `round` of the race (seat: the player). ms < 0 or Infinity: no answer. */
export function sendPick(seat, round, right, ms) {
    if (!_role || !_raceN) return;
    const m = { n: _raceN, round, seat, right: !!right, ms: Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : -1 };
    if (isHost()) return _hostPick(SELF, m);
    _send(MSG.PICK, m, _hostPeer);
}
/** The call for round `round` (null until the host has made it). */
export const raceCall = round => _calls.get(round) || null;

function _hostPick(peer, m) {
    const r = _round, seat = _seats[m.seat];
    if (!r || !r.race || m.n !== r.n || !seat || seat.peer !== peer || _calls.has(m.round)) return;
    let picks = _picks.get(m.round);
    if (!picks) { picks = new Map(); _picks.set(m.round, picks); _raceTimers.push(setTimeout(() => _judge(m.round, true), RACE_WAIT_MS)); }
    if (picks.has(m.seat)) return;
    picks.set(m.seat, { right: !!m.right && m.ms >= 0, ms: m.ms });
    if (m.right && m.ms >= 0 && !picks.rightAt) { picks.rightAt = _now(); _raceTimers.push(setTimeout(() => _judge(m.round, true), RACE_GRACE_MS)); }
    _judge(m.round, false);
}
function _judge(round, timeUp) {
    const picks = _picks.get(round);
    if (!picks || _calls.has(round) || !_round || _raceN !== _round.n) return;
    const racers = _seats.map((s, i) => i).filter(i => !_seats[i].away && !_seats[i].bye);
    const allIn = racers.every(i => picks.has(i));
    const graceUp = picks.rightAt && _now() - picks.rightAt >= RACE_GRACE_MS - 5;
    if (!allIn && !(timeUp && (graceUp || !picks.rightAt))) return;
    if (!allIn && timeUp && picks.rightAt && !graceUp) return;
    let winner = -1, best = Infinity;
    for (const [i, p] of picks) if (p.right && p.ms < best) { best = p.ms; winner = i; }
    if (winner >= 0) _wins[winner] = (_wins[winner] || 0) + 1;
    const call = { winner, name: winner >= 0 ? _seats[winner].name : '', wins: { ..._wins }, done: winner >= 0 && _wins[winner] >= RACE_TO };
    _calls.set(round, call);
    _send(MSG.CALL, { n: _raceN, round, ...call });
}
function _repeatCalls() {
    const rounds = [..._calls.keys()].sort((a, b) => b - a).slice(0, 3);
    for (const round of rounds) _send(MSG.CALL, { n: _raceN, round, ..._calls.get(round) });
}

// ---- messages --------------------------------------------------------------------
function _onMsg(m, peer) {
    if (m.t === MSG.GHOST) return _onGhost(m, peer);
    if (m.t === MSG.CALL) { if (_role === 'client' && peer === _hostPeer && m.n === _raceN && !_calls.has(m.round)) _calls.set(m.round, { winner: m.winner, name: m.name, wins: m.wins || {}, done: !!m.done }); return; }
    if (_role === 'host') return _hostMsg(m, peer);
    if (_role !== 'client') return;
    if (m.t === MSG.ROSTER) return _onRoster(m, peer);
    if (m.t === MSG.REFUSE) {
        // Taken out by the host: go, and say why.
        if (m.reason === 'removed' && _status === 'seated' && peer === _hostPeer) {
            _emit('closed', 'The host removed you from the room.');
            _teardown(true);
            return;
        }
        if (_status === 'seated') return;
        const again = _status === 'refused' && _refusal === m.reason;
        _status = 'refused'; _refusal = m.reason;
        if (!again) _emit('refused', m.reason, m);
        return;
    }
    // Only the host sends the rest.
    if (!_hostPeer || peer !== _hostPeer) return;
    if (m.t === MSG.BYE) { _emit('closed', 'The host closed the room.'); _teardown(true); return; }
    if (m.t === MSG.WAIT) { if (_status !== 'seated' && _status !== 'waiting') { _status = 'waiting'; _emit('waiting', m.reason); } return; }
    // The TV timing how far this phone is: answer at once.
    if (m.t === MSG.PING) { _send(MSG.PONG, { i: m.i, t0: m.t0 }, _hostPeer); return; }
    if (m.t === MSG.NOTE) { _emit('note', String(m.m || '').slice(0, 120)); return; }
    if (m.t === MSG.CTL) { if (isCaptain() && m.d && typeof m.d === 'object') { _ctl = m.d; _emit('ctl', _ctl); } return; }
    if (mySeat() < 0) return;   // not playing (yet): only the roster matters
    if (m.t === MSG.LIVE) {
        if (m.n <= _resN || (_tvGame && _tvGame.n === m.n)) return;
        _tvGame = { n: m.n, type: m.type, seats: Array.isArray(m.seats) ? m.seats : [] };
        _privSeen.clear();
        // This phone's players in it, or none: then it watches this one (watch: who plays).
        const mine = mySeats().filter(i => _tvGame.seats.includes(i));
        _emit('live', { n: m.n, type: m.type, seats: mine, go: !!m.go, ...(mine.length ? {} : { watch: _tvGame.seats.slice() }) });
        return;
    }
    if (m.t === MSG.PRIV) {
        // Only this round's, only for a seat on this phone, only newer than the last.
        if (!_tvGame || m.n !== _tvGame.n || !mySeats().includes(m.s)) return;
        if ((_privSeen.get(m.s) || 0) >= m.ver) return;
        _privSeen.set(m.s, m.ver);
        const ask = m.ask && Number.isInteger(m.ask.id) && Array.isArray(m.ask.choices) ? { id: m.ask.id, choices: m.ask.choices.slice(0, 4).map(String) } : null;
        _emit('priv', m.s, { n: m.n, title: m.title, items: Array.isArray(m.items) ? m.items : [], note: m.note, ask });
        return;
    }
    if (m.t === MSG.SIM) { if (_cur && m.n === _cur.n && _goN === m.n && _resN < m.n && m.d) _emit('sim', m.d); return; }
    if (m.t === MSG.ROUND) {
        if (!m.tv && !MG_PARALLEL.includes(m.type)) return;
        if (_cur && _cur.n === m.n) {
            // Sent again: this phone already has it. Repeat our READY if the host can't have heard it.
            if (_readyN === m.n && _goN !== m.n) _send(MSG.READY, { n: m.n }, _hostPeer);
            return;
        }
        if (_cur && m.n < _cur.n) return;
        _cur = { type: m.type, seed: m.seed, n: m.n, race: !!m.race, tv: !!m.tv, sat: Array.isArray(m.sat) ? m.sat : null };
        _ghosts.clear(); _ghostN = m.n;
        _raceReset(m.n);
        _emit('round', { ..._cur });
    } else if (m.t === MSG.GO) {
        if (!_cur || m.n !== _cur.n || _goN === m.n) return;
        _goN = m.n;
        _emit('go', {});
    } else if (m.t === MSG.RESULT) {
        if (!(m.n > _resN)) return;
        _resN = m.n;
        if (_tvGame && _tvGame.n <= m.n) _tvGame = null;
        _totals = m.totals || _totals; _rules = m.rules || _rules;
        if (!Drinks.allowed()) { m.drinks = null; m.rules = []; _rules = []; }
        _emit('result', m);
    }
}

function _hostMsg(m, peer) {
    if (m.t === MSG.HELLO) return _onHello(m, peer);
    // Another host on this code: two rooms are sharing it.
    if (m.t === MSG.ROSTER) { if (!_collided) { _collided = true; _emit('collision'); } return; }
    const r = _round;
    if (m.t === MSG.READY) { if (r && m.n === r.n) _hostReady(peer); }
    else if (m.t === MSG.SIN) {
        const seat = r && r.started && m.n === r.n && m.i && typeof m.i === 'object' ? _seats.findIndex(s => s.peer === peer && !s.away) : -1;
        if (seat >= 0) _emit('simInput', seat, m.i);
    } else if (m.t === MSG.PICK) { if (r && r.race && m.n === r.n) _hostPick(peer, m); }
    else if (m.t === MSG.SCORE) { if (r && m.n === r.n) _hostScore(peer, m.scores || []); }
    else if (m.t === MSG.SYNC) {
        if (r && r.n === m.n) _hostScore(peer, m.scores || []);              // their scores never arrived
        else if (_last && _last.n === m.n) _send(MSG.RESULT, _last, peer);   // the result never did
    } else if (m.t === MSG.BYE) {
        _waiting.delete(peer);
        const mine = _seats.filter(s => s.peer === peer);
        if (!mine.length) return;
        mine.forEach(s => { s.bye = true; s.away = true; s.awayAt = -1e9; });
        _seatsChanged();
    } // Only the captain's phone runs the room.
    else if (m.t === MSG.CMD) { const c = _tv ? _seats[_capSeat()] : null; if (c && !c.away && c.peer === peer) _emit('cmd', String(m.op || 'next').slice(0, 16), m.arg ?? null); }
    else if (m.t === MSG.HAT) _onHat(peer);
    else if (m.t === MSG.LOOK) _hostLook(peer, m);
    else if (m.t === MSG.PAD) _hostPad(peer, m);
    else if (m.t === MSG.ANS) _hostAns(peer, m);
    else if (m.t === MSG.KEY) _hostKey(peer, m);
    else if (m.t === MSG.PONG) _hostPong(peer, m);
    else if (m.t === MSG.REACT && _tv && REACTIONS.includes(m.e)) {
        const seat = _seats.findIndex(s => s.peer === peer && !s.away);
        const now = _now();
        if (seat < 0 || now - (_reactAt.get(peer) || -1e9) < REACT_GAP_MS) return;
        _reactAt.set(peer, now);
        _emit('react', seat, m.e);
    }
}
