// ============================================================
// TOGETHER — the Play Together screens: host/join, the room, the round card,
// the solo game itself and the results.
//
// Every phone plays the SAME seeded challenge at the same moment, alone, and
// the scores are compared: claw-core's "parallel" games (MG_PARALLEL). The
// live-room games (src/games/live/) are the exception: one game everyone is in,
// run by the host; the round around it is the same.
//
// A phone can carry several players: it plays each round once per player,
// with a "pass the phone" card between them. In a TV room (TvHost.js) the
// phones are controllers only; the TV tab runs the room, so these screens
// stand down there.
// ============================================================
import * as Room from '../net/Room.js';
import * as SoloArena from '../claw-core/minigames/SoloArena.js';
import { MG_INFO, MG_PARALLEL } from '../claw-core/config/MinigameRegistry.js';
import { pointsFor } from './Party.js';
import { state } from '../host/ArcadeState.js';
import * as Looks from './Looks.js';
import * as LookPicker from './LookPicker.js';
import { chipCss } from '../claw-core/engine/Ink.js';
import * as DrinkCard from './DrinkCard.js';
import * as Drinks from './Drinks.js';
import * as Biz from './Biz.js';
import * as Store from './Store.js';
import * as Profiles from './Profiles.js';
import * as Toast from './Toast.js';
import * as Confirm from './Confirm.js';
import * as Stats from './Stats.js';
import * as Trophies from './Trophies.js';
import * as Pad from './Pad.js';
import * as Captain from './Captain.js';
import * as Intro from './Intro.js';
import * as JoinQr from './JoinQr.js';
import * as Share from './Share.js';
import * as HomeScreenTip from './HomeScreenTip.js';

const $ = id => document.getElementById(id);
const MEDALS = ['🥇', '🥈', '🥉', '4️⃣'];
let _show = null, _home = null;
let _pending = null;       // the announced round: { type, seed, n }
let _playing = false;
const MAX_LOCAL = 4;
export { NET_COLORS } from './Looks.js';   // (a phone on a cached older build still asks here)
const color = i => Looks.colorOf(i);      // a player's own (they pick it: LookPicker.js)
let _handoff = null;       // pass the phone: the next player's game, on the card's button
// The TV tab hosts the room; its screens are TvHost's, not these.
const _tvHere = () => Room.isHost() && Room.isTv();

// The name used last time; failing that, the first player made on this phone.
export function prefill() {
    $('scr-together').classList.remove('invited');   // (followInvite puts it back for a scanned code)
    const el = $('net-name');
    if (!el.value) el.value = Store.load('netName', '') || Profiles.list()[0]?.name || '';
    _paintResume();
}

// A tab that was hosting and got reloaded can reopen its room: same code,
// same players and points, everyone back as their phones say hello.
function _paintResume() {
    const b = $('btn-net-resume');
    if (!b) return;
    const snap = Room.resumable();
    b.hidden = !snap;
    if (snap) b.textContent = `↻ REOPEN ROOM ${snap.code} (${snap.seats.length} players)`;
}

// The strip across the top while this phone has lost its host.
function _banner(text) {
    let el = $('net-banner');
    if (!text) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'net-banner'; el.className = 'net-banner bfont'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = text;
}

// Matchmaking health. With every signaling relay unreachable, phones already
// linked keep playing, but no new phone can find this room (and a joining phone
// can't find its host). Say so once it has lasted a few seconds, and why.
const SIGNAL_LOST_MS = 8000;
let _sigDownSince = 0;
function _watchSignal() {
    // Only on the room screen: mid-game the banner would sit over the controls.
    const onRoom = !!document.getElementById('scr-room') && !document.getElementById('scr-room').hidden;
    const sig = Room.role() && onRoom ? Room.signal() : null;
    const down = !!sig && sig.open === 0;
    if (!down) { _sigDownSince = 0; return _signalBanner(null); }
    _sigDownSince ||= Date.now();
    if (Date.now() - _sigDownSince < SIGNAL_LOST_MS) return;
    _signalBanner(Room.isHost()
        ? "📡 This network can't reach the matchmaking servers. Players already in stay in; new phones can't join until it's back. Switching between Wi-Fi and cellular can help."
        : "📡 This phone can't reach the matchmaking servers. Try switching between Wi-Fi and cellular, then join again.");
}
function _signalBanner(text) {
    let el = $('net-signal');
    if (!text) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'net-signal'; el.className = 'net-banner bfont'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = text;
}

export function init(show, goHome) {
    setInterval(_watchSignal, 2000);
    _show = (name, push) => { show(name, push); Captain.moved(); };
    _home = goHome;
    Captain.init({ surprise, memorable: _memorable, color, close: () => { leave(); goHome(); } });
    Room.setScorer(pointsFor);
    prefill();
    // A join link (?join=ABCD) is followed by followInvite(), called by main.js
    // once the home screen is up.
    $('btn-net-add').addEventListener('click', () => _addName());

    // Whether the hosting phone plays too, or just runs the room (kept between visits).
    const plays = $('btn-net-plays');
    const paintPlays = () => {
        const on = Store.load('hostPlays', true);
        plays.textContent = on ? '🎮 HOST PLAYS TOO: ON' : '🎮 HOST PLAYS TOO: OFF · just runs the room';
        plays.classList.toggle('on', on);
        plays.setAttribute('aria-pressed', String(on));
    };
    plays.addEventListener('click', () => { Store.save('hostPlays', !Store.load('hostPlays', true)); paintPlays(); });
    paintPlays();
    $('btn-net-host').addEventListener('click', async () => {
        _hint('Opening a room…');
        try { await Room.host(_names(), { watch: !Store.load('hostPlays', true), ...Looks.wanted(_names()) }); Biz.mark('room'); _show('room'); _paintRoom(); _hint(''); LookPicker.welcome(); }
        catch (e) { _hint("Couldn't open a room. Check your connection and try again."); }
    });
    $('btn-net-join').addEventListener('click', _join);
    $('btn-room-share').addEventListener('click', () => {
        const code = Room.code();
        if (code) Share.share(`🦀 Join my CLAW Games room ${code}: ${JoinQr.joinUrl(code)}`);
    });

    let seated = false;
    Room.on('roster', () => { if (!seated && Room.role() === 'client' && Room.status() === 'seated') { seated = true; Biz.mark('join'); } if (!_tvHere()) { _paintRoom(); LookPicker.repaint(); _meet(); } });
    Room.on('round', r => { if (!_tvHere()) { _pending = r; Pad.close?.(); LookPicker.close(); _showCard(); } });
    Room.on('readyCount', (k, n, missing = []) => {
        if (_tvHere() || (!Room.isWatching() && !$('btn-nc-ready').disabled)) return;
        $('nc-wait').textContent = `${k} of ${n} phones ready${missing.length ? ` · waiting for ${_few(missing)}` : ''}…`;
    });
    // A live-room game: this device runs it for the room if it's the host (the TV or this phone).
    Room.on('go', () => { if (Room.isHost() && Room.simRound?.()) import('../games/live/Host.js').then(H => H.begin()).catch(e => { console.error('[live] host', e); Room.finishSim([]); }); });
    Room.on('go', () => { Biz.mark('first'); if (Room.isHost() && Room.isTv()) return; });
    Room.on('go', () => {
        if (_tvHere()) return;
        Intro.stop();
        if (Room.isWatching()) { $('nc-wait').textContent = '🎮 PLAYING… look at the other phones!'; return; }
        _play();
    });
    Room.on('scoreCount', (k, n, missing = []) => {
        if (_tvHere()) return;
        const t = `${k} of ${n} scores in${missing.length && k ? ` · waiting for ${_few(missing)}` : ''}`;
        if (Room.isWatching()) $('nc-wait').textContent = `🎮 PLAYING… ${t}`;
        else if (!_playing && !$('scr-netresult').hidden && _waiting) $('nr-wait').textContent = t;
        _paintFinish();
    });
    Room.on('result', r => { if (!_tvHere()) { Pad.close?.(); _showResult(r); } });
    // The TV runs this one itself: this phone is a touchpad for its players (DESIGN §13).
    Room.on('live', L => { if (_tvHere()) return; _abortGame(); Intro.stop(); LookPicker.close(); Pad.open?.(L, Room.seats().map(s => s.name), Looks.colors(), i => Looks.faceHTML(i)); });
    Room.on('priv', (seat, card) => { if (!_tvHere()) Pad.secret?.(seat, card); });
    // The room is over (the host closed it): a reload mustn't go looking for it.
    Room.on('closed', msg => { _forgetInvite(); HomeScreenTip.hideArrow(); Pad.close?.(); LookPicker.close(); _banner(null); Toast.show(msg); _abortGame(); _home(); });
    Room.on('reconnecting', () => _banner('📡 Lost the host. Reconnecting… keep this screen on'));
    Room.on('reconnected', () => { _banner(null); Toast.show('Back in the room!'); if (!_tvHere()) _paintRoom(); });
    Room.on('waiting', () => _paintRoom());
    Room.on('refused', () => _paintRoom());
    Room.on('collision', () => Toast.show(Room.isHost()
        ? `Another room is using ${Room.code()}. Close this one and host a new room.`
        : 'Two rooms are using this code. Ask your host to open a new room.', '#ef4444'));
    // The round is off: the captain skipped it, or the host lost it (it reloaded mid-game). Back to the room.
    const dropped = msg => { _pending = null; _abortGame(); Pad.close?.(); Captain.closeSheet(); _show('room'); _paintRoom(); if (msg) Toast.show(msg); };
    Room.on('dropped', ({ skipped } = {}) => dropped(!skipped ? 'That round was lost when the host dropped out. Next one!' : Room.isCaptain() ? '' : 'Called off. The captain is picking another.'));
    Room.on('cancelled', () => { if (!_tvHere()) dropped(''); });
    Room.on('note', m => Toast.show(m));
    Room.on('captain', (i, name, mine) => {
        if (_tvHere()) return;
        if (Room.isCaptain()) { if (_wasCaptain !== true && Room.seats().length > 1) Toast.show("👑 You're the captain now: you pick the games."); }
        else { Captain.closeSheet(); if (_wasCaptain && name) Toast.show(`👑 ${name} is the captain now`); }
        _wasCaptain = Room.isCaptain();
        _paintRoom();
    });
    Room.on('resumed', () => { if (!Room.isTv()) { _show('room'); _paintRoom(); } });
    $('btn-net-resume')?.addEventListener('click', async () => {
        const snap = Room.resumable();
        if (!snap) return _paintResume();
        _hint('Reopening the room…');
        try { await Room.host([], { resume: snap }); _hint(''); }
        catch (e) { _hint("Couldn't reopen the room. Check your connection and try again."); }
    });
    $('btn-nc-force').addEventListener('click', () => Captain.op('start'));
    $('btn-nc-skip').addEventListener('click', () => Captain.op('skip'));
    $('btn-nr-finish').addEventListener('click', () => Captain.op('end'));
    $('btn-room-hat').addEventListener('click', () => { Room.askHat(); $('btn-room-hat').disabled = true; setTimeout(() => { $('btn-room-hat').disabled = false; }, 4000); });
    $('btn-room-refresh')?.addEventListener('click', () => location.reload());

    $('btn-nc-ready').addEventListener('click', () => {
        if (_handoff) { const go = _handoff; _handoff = null; return go(); }
        $('btn-nc-ready').disabled = true;
        $('nc-wait').textContent = 'Waiting for everyone…';
        Room.ready();
    });
    // The captain picks the next game right on the results. This is the way back to the code and the players.
    $('btn-nr-next').addEventListener('click', () => { Captain.choosing(); _show('room'); _paintRoom(); });
    $('btn-room-drink').addEventListener('click', () => Room.setDrinking(Room.mode() !== 'drinking'));
}

function _name() {
    const n = $('net-name').value.trim().slice(0, 16) || 'Player';
    Store.save('netName', n);
    return n;
}
// Everyone playing on this phone: you, then anyone added below.
function _names() {
    const more = [...document.querySelectorAll('#net-more input')].map(el => el.value.trim().slice(0, 16)).filter(Boolean);
    return [_name(), ...more].slice(0, MAX_LOCAL);
}
function _addName() {
    const host = $('net-more');
    if (host.children.length >= MAX_LOCAL - 1) return;
    const row = document.createElement('div');
    row.className = 'join-row';
    row.innerHTML = `<input class="field" maxlength="16" autocomplete="off" placeholder="Player ${host.children.length + 2}"><button class="veto-btn bfont" aria-label="Remove">✕</button>`;
    row.querySelector('button').addEventListener('click', () => row.remove());
    host.appendChild(row);
    row.querySelector('input').focus();
}
// First time in this room: who are you? (Asked on the room screen, never over a game.)
function _meet() {
    if (!$('scr-room') || $('scr-room').hidden || Room.status() !== 'seated') return;
    LookPicker.welcome();
}
const _hint = t => { $('net-hint').textContent = t; };

// ---- reactions (TV rooms) ----------------------------------------------------------
// One row of emoji, moved into whichever room screen is up. Built here rather
// than in index.html so a phone with a cached page still gets it.
let _reactBar = null, _reactAt = 0;
function _paintReacts() {
    const list = Room.REACTIONS || [];
    if (!_reactBar && list.length) {
        _reactBar = document.createElement('div');
        _reactBar.className = 'net-reacts';
        _reactBar.id = 'net-reacts';
        _reactBar.innerHTML = list.map(e => `<button class="react-btn" data-e="${e}" aria-label="Send ${e} to the TV">${e}</button>`).join('');
        _reactBar.addEventListener('click', ev => {
            const b = ev.target.closest('.react-btn');
            if (!b || Date.now() - _reactAt < 700) return;
            _reactAt = Date.now();
            Room.react?.(b.dataset.e);
            b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
            try { navigator.vibrate?.(15); } catch (e) {}
        });
    }
    if (!_reactBar) return;
    const on = Room.isTv() && !Room.isHost() && Room.mySeats().length > 0;
    _reactBar.hidden = !on;
    const scr = ['room', 'netcard', 'netresult'].map(n => $('scr-' + n)).find(el => el && !el.hidden);
    if (on && scr && _reactBar.parentElement !== scr) scr.appendChild(_reactBar);
}

// Three names, then how many more: twelve of them won't fit a phone.
const _few = list => (list.length > 3 ? `${list.slice(0, 2).join(', ')} and ${list.length - 2} more` : list.join(', '));

// The captain's way past a phone that hasn't finished (theirs has).
let _waiting = false, _wasCaptain = null;
function _paintFinish() {
    const b = $('btn-nr-finish'), w = Captain.waiting();
    b.hidden = !(_waiting && Captain.isMe() && w.length);
    b.textContent = w.length && w.length < 3 ? `⏹ FINISH WITHOUT ${w.join(' AND ').toUpperCase()}` : '⏹ FINISH WITHOUT THEM';
}

/** Leaving any Play Together screen leaves the room. */
export async function leave() {
    _abortGame(); Intro.stop(); Captain.closeSheet(); Pad.close?.(); LookPicker.close();
    _waiting = false; _wasCaptain = null;
    HomeScreenTip.hideArrow();
    _forgetInvite();   // left on purpose: a reload mustn't rejoin
    JoinQr.paint($('room-qr'), '');
    await Room.leave();
}

async function _join() {
    $('btn-net-join').classList.remove('invite-go');
    const code = $('net-code').value.trim().toUpperCase();
    if (!Room.codeOk(code)) return _hint('Room codes are 4 letters.');
    _hint('Joining…');
    try {
        await Room.join(code, _names(), Looks.wanted(_names()));
        _show('room'); _paintRoom(); _meet();
        // Nobody answering is the common failure: wrong code, or the host's
        // network can't be reached peer-to-peer.
        setTimeout(() => {
            if (Room.role() !== 'client' || Room.status() !== 'seeking') return;
            $('room-hint').textContent = Room.relayState() === 'cap'
                ? "Still looking for that room. The relay that links phones on different networks is used up for this month, so join the host's Wi-Fi if you can."
                : Room.relayState() === 'error'
                ? "Still looking for that room. We're very busy today, so phones on different networks may not find each other. Join the host's Wi-Fi if you can. Everything on one phone still works."
                : "Still looking for that room. Is the host's screen on? Check the code, or refresh this page and join again.";
        }, 12000);
    } catch (e) { _hint("Couldn't join. Check the code and your connection."); }
}

// ---- invites: a scanned QR or a tapped link, ?join=ABCD ---------------------------
// The code comes out of the address bar (a Home Screen icon made from this
// page mustn't carry an old room) into this tab's sessionStorage, so a reload
// mid-game still finds its way back. With a name on this phone it joins
// straight away; otherwise it's the name, then one tap.
const INVITE_KEY = 'claw.invite';
const _forgetInvite = () => { $('scr-together')?.classList.remove('invited'); try { sessionStorage.removeItem(INVITE_KEY); } catch (e) {} };

/** At boot: follow a join link. True when it took the phone to Play Together. */
export function followInvite() {
    const q = new URLSearchParams(location.search);
    let code = (q.get('join') || '').trim().toUpperCase();
    const fresh = !!code;
    if (code) {
        try { sessionStorage.setItem(INVITE_KEY, code); } catch (e) {}
        q.delete('join');
        const rest = q.toString();
        try { history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (e) {}
    } else {
        try { code = sessionStorage.getItem(INVITE_KEY) || ''; } catch (e) {}
    }
    if (!Room.codeOk(code)) { _forgetInvite(); return false; }
    _show('together');
    $('scr-together').classList.add('invited');   // scanned: your name, JOIN, and nothing in the way
    $('net-code').value = code;
    // A fresh scan stops for one tap: the name may be someone else's (a
    // borrowed phone), and pass-the-phone players are added before joining.
    // A reload of a tab that was already in the room goes straight back.
    if (!fresh && $('net-name').value.trim()) return _join(), true;
    $('btn-net-join').classList.add('invite-go');
    if ($('net-name').value.trim()) _hint(`Room ${code}: check your name and tap JOIN.`);
    else { $('net-name').focus(); _hint(`Room ${code}: type your name, then tap JOIN.`); }
    return true;
}


// ---- room --------------------------------------------------------------------------
function _rows(host, names, extra, away = []) {
    host.innerHTML = names.map((name, i) =>
        `<div class="st-row${away[i] ? ' away' : ''}"><span class="st-place">${extra ? extra.place[i] : ''}</span>` +
        `<span class="st-dot" style="background:${color(i)}">${away[i] ? '💤' : Looks.faceHTML(i)}</span>` +
        `<span class="st-name"><b class="who-chip" style="${chipCss(color(i))}">${_esc(name)}</b>${Room.mySeats().includes(i) ? ' <small>you</small>' : ''}${i === Room.captainSeat() ? ' 👑' : ''}${away[i] ? ' <small>away</small>' : ''}</span>` +
        `<span class="st-bar"><i style="width:${extra ? extra.bar[i] : 0}%;background:${color(i)}"></i></span>` +
        `<span class="st-pts bfont">${extra ? extra.pts[i] : (Room.totals()[i] || 0)}</span></div>`).join('');
}

const _esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** The house rules in play, for a drinking room. */
export function rulesHTML(list) {
    return list.length ? `<div class="panel-h bfont">🍺 House rules</div>` +
        list.map(x => `<div class="rule-row"><b>${_esc(x.name)}</b> ${_esc(x.rule)}</div>`).join('') : '';
}

/** One game the whole room is in at once (src/games/live/), not a score each. */
export const isRoomGame = t => !!(MG_INFO[t] && MG_INFO[t].room);

// Pass the phone plays the same seed in turn, so in a game you can remember
// (Trivia's answers, the shells' shuffles, the balloons' limits) whoever plays
// second has watched the answers. With a shared phone in the room those games
// are kept out of SURPRISE ME (and the TV's wheel) and marked on the picker.
const _memorable = t => !!(MG_INFO[t] && MG_INFO[t].memorable);
/** The games SURPRISE ME (and the TV's wheel) draws from, right now. */
export function fairPool(all = MG_PARALLEL) {
    // A live-room game only when this room can play it (enough players, a phone each).
    const list = all.filter(t => !Room.roomNeeds?.(t));
    if (!Room.sharedPhone()) return list.slice();
    const fair = list.filter(t => !_memorable(t));
    return fair.length ? fair : list.slice();
}
export function surprise() { const pool = fairPool(); return pool[Math.floor(Math.random() * pool.length)]; }

// The host taps a player to take them out of the room (and everyone on their phone).
async function _askRemove(i) {
    const seats = Room.seats(), s = seats[i];
    if (!Room.isHost() || !s || s.me) return;
    const mates = Room.phoneOf(i).map(k => seats[k].name).filter(n => n !== s.name);
    const ok = await Confirm.ask(`Remove ${s.name}${mates.length ? ` (and ${mates.join(', ')} on the same phone)` : ''} from the room?`, 'REMOVE');
    if (ok) Room.remove(i);
}

function _paintRoom() {
    if (!$('scr-room') || $('scr-room').hidden) return;
    $('room-code').textContent = Room.code() || '····';
    // The join QR: on the host's phone, and on any seated guest's, so whoever
    // is nearest can show it. (A TV room shows its own, big, on the TV.)
    const inviting = !!Room.code() && !Room.isTv() && (Room.isHost() || Room.status() === 'seated');
    JoinQr.paint($('room-qr'), inviting ? Room.code() : '');
    $('room-qr-k').hidden = !inviting;
    $('room-code-k').textContent = inviting ? 'OR TYPE THE CODE' : 'ROOM CODE';
    $('btn-room-share').hidden = !inviting;
    HomeScreenTip.showArrow();   // iPhone: point at Share while there's time to spare
    const seats = Room.seats();
    _rows($('room-seats'), seats.map(s => s.name), null, seats.map(s => s.away));
    const host = Room.isHost(), tv = Room.isTv(), seated = Room.role() === 'client' && Room.status() === 'seated', captain = Captain.isMe();
    const room = $('scr-room');
    room.classList.toggle('with-tv', tv); room.classList.toggle('going', seats.length > 1);
    // With a big screen: a guest's phone says who they are and who's choosing, and that's all it needs to.
    const me = seats.find(s => s.me), cap = seats[Room.captainSeat()];
    const you = $('room-you');
    you.hidden = !(tv && seated && me) || captain;   // (the captain's panel says it all)
    if (me) {
        you.style.setProperty('--c', color(seats.indexOf(me)));
        $('room-you-name').textContent = `YOU'RE IN, ${seats.filter(s => s.me).map(s => s.name).join(' & ').toUpperCase()}`;
        $('room-you-say').textContent = cap ? `👑 ${cap.name} is picking the game. Watch the big screen.` : 'Watch the big screen.';
    }
    _paintLooks(seats);
    $('btn-room-hat').hidden = !(tv && seated && !captain);
    // The host's way to take somebody out: tap their row. (With a big screen it's in the captain's ⚙ ROOM.)
    $('room-seats').querySelectorAll('.st-row').forEach((row, i) => {
        if (!host || seats[i].me) return;
        row.classList.add('tappable');
        row.title = 'Tap to remove from the room';
        row.addEventListener('click', () => _askRemove(i));
    });
    // A guest sees drinking mode but can't change it: say whose call it is.
    const note = $('room-drink-note');
    if (note) {
        note.hidden = host || captain || !seated || !Drinks.allowed();
        note.textContent = `🍺 Drinking mode is ${tv ? "the captain's" : "the host's"} call: ${Room.mode() === 'drinking' ? 'ON' : 'OFF'}`;
    }
    $('room-host-panel').hidden = !host;
    paintDrinkToggle($('btn-room-drink'));
    const rules = $('room-rules');
    rules.innerHTML = Room.mode() === 'drinking' ? rulesHTML(Room.rules()) : '';
    rules.hidden = !rules.innerHTML;
    Captain.moved();
    const st = Room.status(), refused = Room.role() === 'client' && st === 'refused';
    $('btn-room-refresh') && ($('btn-room-refresh').hidden = !(refused && _refusal() === 'update'));
    $('room-hint').textContent = refused
        ? (_refusal() === 'update' ? 'This phone has a different version of CLAW Games from the host. Refresh to update, then join again.'
            : _refusal() === 'removed' ? 'The host removed you from this room.'
            : 'This room is full (12 players). You will be let in if a seat comes free.')
        : Room.role() === 'client' && st === 'waiting' ? "A round is on right now. You're in from the next one!"
        : Room.role() === 'client' && st === 'seeking' ? 'Connecting to the host…'
        : tv
        ? (seats.length < 2 && !captain ? 'Waiting for more players…' : '')
        : seats.length < 2
        ? (host ? `Friends: scan the QR with your camera (or tap Play Together and JOIN with ${Room.code()}). Keep this phone on: the room lives here.` : 'Connecting to the host…')
        : (host ? `${seats.length} players in. Pick a game! Keep this phone on: the room lives here.${Room.sharedPhone() ? ' A phone is shared: games marked ⚠ show the answers to whoever plays second, so SURPRISE ME skips them.' : ''} Tap a player to remove them.` : 'Waiting for the host to pick a game…');
    _paintReacts();
}
// Who you are in this room, on your own phone: your face, your colour, your name, and a way to change them.
function _paintLooks(seats) {
    let box = $('room-look');
    if (!box) {
        box = document.createElement('div'); box.id = 'room-look'; box.className = 'room-look';
        $('room-you').after(box);
        box.addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (b) LookPicker.open([+b.dataset.look]); });
    }
    const mine = Room.mySeats().filter(i => Number.isInteger(seats[i]?.hue));
    box.hidden = !mine.length;
    const html = mine.map(i => `<button class="look-card" data-look="${i}" style="--c:${color(i)}" aria-label="${_esc(seats[i].name)}, you're the ${_esc(Looks.title(i))}. Change">` +
        `<span class="look-face">${Looks.faceHTML(i)}</span><span><b class="who-chip" style="${chipCss(color(i))}">${_esc(seats[i].name)}</b><small>${_esc(Looks.title(i))}</small></span><em class="bfont">CHANGE</em></button>`).join('');
    if (box._html !== html) { box._html = html; box.innerHTML = html; }
}
let _lastRefusal = null;
Room.on('refused', reason => { _lastRefusal = reason; if (reason === 'removed') _forgetInvite(); });
const _refusal = () => _lastRefusal;

// ---- round -------------------------------------------------------------------------
function _showCard() {
    const r = _pending, tv = Room.isTv(), room = isRoomGame(r.type);
    HomeScreenTip.hideArrow();
    _waiting = false;
    _show('netcard', false);
    $('nc-round').textContent = `ROUND ${r.n}`;
    $('nc-turn').hidden = true; $('nc-intro').hidden = false;
    // Who plays, where the game seats fewer than the room.
    const names = Room.seats().map(s => s.name), sat = r.sat, mine = Room.mySeats(), watch = !!sat && !mine.some(i => sat.includes(i));
    // The film is on the big screen. With no big screen, it's here.
    Intro.paint($('nc-intro'), r.type, { phones: !r.tv && !room, film: !tv, who: sat ? `${sat.map(i => names[i]).join(' and ')} play this one${watch ? '. You watch, and play one of the next.' : '. The others watch.'}` : '' });
    $('btn-nc-ready').disabled = false;
    _handoff = null; $('btn-nc-ready').textContent = "I'M READY";
    _paintReacts();
    // A host sitting out, or a player whose turn it isn't: no ready, no game.
    $('btn-nc-ready').hidden = Room.isWatching() || watch;
    if (Room.isWatching()) { $('nc-wait').textContent = "You're running the room: the other phones play. Waiting for them to get ready…"; return; }
    $('nc-wait').textContent = watch ? '👀 Watch the big screen!'
        : r.tv ? 'Play it on the big screen. This phone is your controller.'
        : room ? 'Everyone is in this one together, and starts at the same moment.'
        : mine.length > 1
        ? 'Everyone plays the same challenge. This phone gets passed round its players. Top score wins.'
        : 'Everyone plays the same challenge at once, on their own phone. Top score wins.';
}

// Each player on this phone plays the same seed in turn; one report at the end.
function _play() {
    const r = _pending;
    if (!r || _playing) return;
    _playing = true;
    const mine = Room.mySeats().map(i => Room.seats()[i].name);
    const scores = [];
    const next = () => {
        if (!_playing) return;
        if (scores.length >= mine.length) {
            _playing = false;
            _show('netresult', false);
            $('nr-title').textContent = mine.length > 1 ? 'All played!' : `You scored ${Math.round(scores[0] || 0)}`;
            $('nr-game').textContent = mine.length > 1 ? mine.map((n, i) => `${n} ${Math.round(scores[i])}`).join(' · ') : 'Waiting for the other phones…';
            $('nr-rows').innerHTML = '';
            $('btn-nr-next').hidden = true;
            _waiting = true; _paintFinish();
            $('nr-wait').textContent = mine.length > 1 ? 'Waiting for the other phones…' : '';
            Room.reportScore(scores);
            return;
        }
        const go = () => {
            $('arcade').hidden = true;
            _ghostLink(Room.mySeats()[scores.length]);
            _raceLink(r.race ? Room.mySeats()[scores.length] : -1);
            _dress(Room.mySeats()[scores.length]);
            SoloArena.play(r.type, r.seed, score => {
                SoloArena.setGhostLink?.(null);
                SoloArena.setRaceLink?.(null);
                SoloArena.reset();
                $('arcade').hidden = false;
                scores.push(score);
                next();
            }, Room.ROUND_CAP_MS);
        };
        if (mine.length < 2) return go();
        _passTo(mine[scores.length], go);
    };
    next();
}

// Whoever plays next on this phone, as they look in the room: the game's own player is them.
function _dress(i) {
    const s = Room.seats()[i], p = state.players[0]; if (!s || !p) return;
    p.name = s.name; p.hex = color(i); p.color = Looks.num(p.hex); if (s.char) p.charType = s.char;
}

// "Pass the phone to Bob": the netcard again, with its button as the handoff.
function _passTo(name, go) {
    _show('netcard', false);
    $('nc-round').textContent = `ROUND ${_pending.n}`;
    Intro.stop();
    $('nc-intro').hidden = true; $('nc-turn').hidden = false;
    $('nc-title').textContent = `📱 ${name}'s turn`;
    $('nc-desc').textContent = `Pass the phone to ${name}.`;
    const b = $('btn-nc-ready');
    b.hidden = false; b.disabled = false; b.textContent = `I'M ${name.toUpperCase()}, GO!`;
    $('nc-wait').textContent = '';
    _handoff = go;
}

// Time trials draw everyone else racing as ghosts (claw-core SoloArena): this
// phone's racer goes out on the room, and the room's racers come back in.
function _ghostLink(seat) {
    SoloArena.setGhostLink?.({
        send: s => Room.sendGhost(seat, s),
        others: () => Room.ghosts().filter(g => g.seat !== seat)
            .map(g => ({ id: g.seat, name: Room.seats()[g.seat]?.name || '', color: color(g.seat), state: g.s, at: g.at })),
    });
}

// Races (Shell Game): each round goes to the fastest right answer on any phone.
// This phone's picks go to the host (Room.sendPick) and its calls come back.
function _raceLink(seat) {
    SoloArena.setRaceLink?.(seat < 0 ? null : {
        me: seat, to: Room.RACE_TO,
        pick: (round, right, ms) => Room.sendPick(seat, round, right, ms),
        call: round => Room.raceCall(round),
    });
}

function _abortGame() {
    const was = _playing;
    _playing = false; _handoff = null;
    SoloArena.setGhostLink?.(null);
    SoloArena.setRaceLink?.(null);
    if (was && $('arcade').hidden) { try { SoloArena.forceEnd(); } catch (e) {} SoloArena.reset(); }
    $('arcade').hidden = false;
}

// A result can be re-sent (a late phone, a repaint); count each round once.
let _countedRound = null, _drankRound = null;

function _showResult(r) {
    // Decided while this phone was still playing (it started late, or the
    // host's grace period ran out): take the game down first.
    _abortGame();
    const fresh = r.n !== _countedRound;
    if (fresh) { _countedRound = r.n; if (!Room.isWatching()) { Stats.recordTogether(); Trophies.announce(600); } }
    _waiting = false;
    _show('netresult', false);
    _paintFinish();
    const me = Room.mySeat();
    const won = Array.isArray(r.won) ? r.won : [];   // a crew can win together
    $('nr-title').textContent = r.crew && won.length > 1 && won.includes(me) ? 'YOUR CREW WINS!' : r.title ? r.title : r.winner < 0 ? 'A TIE!' : r.winner === me ? 'YOU WIN!' : `${r.names[r.winner]} WINS!`;
    $('nr-game').innerHTML = `${MG_INFO[r.type].icon} <b>${MG_INFO[r.type].title}</b> · round ${r.n}`;
    const order = r.scores.map((_, i) => i).sort((a, b) => r.scores[b] - r.scores[a]);
    const place = [];
    order.forEach((seat, k) => { place[seat] = k && r.scores[seat] === r.scores[order[k - 1]] ? place[order[k - 1]] : k; });
    const top = Math.max(1, ...r.totals);
    const d = r.drinks;
    _rows($('nr-rows'), r.names, {
        // A live game that seated fewer than the room: the rest watched it (👀, no points).
        place: place.map((p, i) => (r.sat && !r.sat.includes(i) ? '👀' : MEDALS[p] || p + 1)),
        bar: r.totals.map(t => (t / top) * 100),
        pts: r.totals.map((t, i) => `${t}<small>${r.live ? '' : `${r.scores[i]} pts · `}+${r.pay[i]}${d ? ` · 🍺 ${d.sips[i]}` : ''}</small>`),
    });
    const mine = Room.mySeats().map(i => place[i]).filter(p => p !== undefined), nth = mine.length ? Math.min(...mine) + 1 : 0;
    if (fresh || !document.querySelector('#scr-netresult .share-btn')) Share.result($('scr-netresult'), { id: r.type, title: Share.titleOf(MG_INFO[r.type].title), big: r.crew ? (won.includes(me) ? 'My crew won!' : 'A close one') : !nth ? `${r.names.length} players` : nth === 1 ? `1st of ${r.names.length}!` : `${nth}${['th', 'st', 'nd', 'rd'][nth > 3 ? 0 : nth]} of ${r.names.length}`, recount: !fresh }, $('btn-nr-next'));
    if (d) {
        $('nr-game').innerHTML += '<br>' + drinkLine(r);
        // Once per round, on every phone: who drinks, and how much.
        if (r.n !== _drankRound) { _drankRound = r.n; showDrinks(r, Room.mySeats()); }
    }
    const cap = Room.seats()[Room.captainSeat()];
    $('btn-nr-next').hidden = !Room.isHost();
    $('nr-wait').textContent = Captain.isMe() ? '' : Room.isTv() ? `👑 ${cap ? cap.name : 'The captain'} is picking the next game. Watch the big screen.` : 'Waiting for the host to pick the next game…';
    _paintReacts();
}

/** One line on the round's drinks: who hands out a sip, and the new rule. */
export function drinkLine(r) {
    const d = r.drinks;
    if (!d) return '';
    const bits = [];
    if (d.give >= 0) bits.push(`🎁 <b>${_esc(r.names[d.give])}</b> hands out 1 sip`);
    if (d.rule) bits.push(`📜 <b>${_esc(d.rule.name)}</b> new rule: ${_esc(d.rule.rule)}`);
    return bits.join('<br>');
}

/** The room's DRINK card for a result (phones pass their own seats as `me`). */
export function showDrinks(r, me = []) {
    const d = r.drinks;
    if (!d || !Drinks.allowed()) return;
    DrinkCard.show({ names: r.names, sips: d.sips, give: d.give, rule: d.rule, rules: r.rules || [], me, colors: r.names.map((_, i) => color(i)) });
}

/** The host's drinking switch: shows the room's mode, only the host may flip it. */
export function paintDrinkToggle(btn) {
    if (!btn) return;
    const on = Room.mode() === 'drinking';
    btn.hidden = !Room.isHost() || !Drinks.allowed();
    btn.textContent = on ? '🍺 DRINKING MODE: ON' : '🍺 DRINKING MODE: OFF';
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
}
