// ============================================================
// TOGETHER — the Play Together screens: host/join, the room, the round card,
// the solo game itself and the results.
//
// Every phone plays the SAME seeded challenge at the same moment, alone, and
// the scores are compared: claw-core's "parallel" games (MG_PARALLEL). Real-time
// shared arenas across phones aren't built yet in either app.
// ============================================================
import * as Room from '../net/Room.js';
import * as SoloArena from '../claw-core/minigames/SoloArena.js';
import { MG_INFO, MG_NET_INFO, MG_PARALLEL } from '../claw-core/config/MinigameRegistry.js';
import { pointsFor } from './Party.js';
import { SEAT_STYLE } from '../host/ArcadeState.js';
import * as Store from './Store.js';
import * as Profiles from './Profiles.js';
import * as Toast from './Toast.js';
import * as Stats from './Stats.js';
import * as Trophies from './Trophies.js';
import * as Install from './Install.js';
import { RELEASE } from '../AppHost.js';

const $ = id => document.getElementById(id);
const MEDALS = ['🥇', '🥈', '🥉', '4️⃣'];
let _show = null, _home = null;
let _pending = null;       // the announced round: { type, seed, n }
let _playing = false;
let _invite = null;        // a room code from a scanned QR / tapped link

// HundredBlockDash's copy opens two of these with board-economy text ("every
// coin is REAL money"). There's no money in the arcade.
const descOf = type => (MG_NET_INFO[type] || MG_INFO[type].desc).replace(/^\S+ PAYDAY — [^.]*\.\s*/, '');

// The name used last time; failing that, the first player made on this phone.
export function prefill() {
    const el = $('net-name');
    if (!el.value) el.value = Store.load('netName', '') || Profiles.list()[0]?.name || '';
    // Arrived from a QR / link: one big JOIN button instead of host-or-type.
    $('net-invite').hidden = !_invite;
    $('net-normal').hidden = !!_invite;
    if (_invite) $('btn-net-invite').textContent = `JOIN ROOM ${_invite}`;
    $('net-lead').textContent = _invite ? "You've been invited! Check your name and tap JOIN."
        : 'Everyone on their own phone. One phone hosts and shows a QR code. Everyone else scans it with their camera.';
    Install.paint(false);
}

export function init(show, goHome) {
    _show = show; _home = goHome;
    Room.setScorer(pointsFor);
    prefill();

    $('btn-net-host').addEventListener('click', async () => {
        if (!_netOk()) return;
        _hint('Opening a room…');
        try { await Room.host(_name()); _enterRoom(); _hint(''); }
        catch (e) { _hint("Couldn't open a room. Check your connection and try again."); }
    });
    $('btn-net-join').addEventListener('click', () => _join($('net-code').value));
    $('net-code').addEventListener('keydown', e => { if (e.key === 'Enter') _join($('net-code').value); });
    $('btn-net-invite').addEventListener('click', () => _join(_invite));
    $('btn-room-share').addEventListener('click', _share);

    Room.on('roster', () => { _waitReason = null; _paintRoom(); });
    Room.on('wait', why => { _waitReason = why; _paintRoom(); });
    Room.on('hostLost', () => { _hostGone = true; _paintRoom(); });
    Room.on('hostBack', () => { _hostGone = false; _paintRoom(); });
    Room.on('round', r => { _pending = r; _showCard(); });
    Room.on('readyCount', (k, n) => { $('nc-wait').textContent = `${k} of ${n} ready…`; });
    Room.on('go', () => _play());
    Room.on('result', r => _showResult(r));
    Room.on('closed', msg => { Toast.show(msg); _abortGame(); _lock(false); _home(); });

    // A phone coming back to the front: take the screen lock again, and the
    // host re-tells everyone who's in.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || !Room.role()) return;
        _lock(true);
        Room.resync();
    });

    Install.init();

    $('btn-nc-ready').addEventListener('click', () => {
        $('btn-nc-ready').disabled = true;
        $('nc-wait').textContent = 'Waiting for everyone…';
        Room.ready();
    });
    $('btn-nr-next').addEventListener('click', () => { _show('room'); _paintRoom(); });
}

function _name() {
    const n = $('net-name').value.trim().slice(0, 16) || 'Player';
    Store.save('netName', n);
    return n;
}
const _hint = t => { $('net-hint').textContent = t; };
let _waitReason = null, _hostGone = false;

// WebRTC's encryption needs a secure page (https, or localhost). A phone on
// http://192.168.x.x gets nowhere, so say so instead of hanging.
function _netOk() {
    if (window.isSecureContext !== false) return true;
    _hint(`Online play needs the https link: ${RELEASE.webUrl}`);
    return false;
}

async function _join(raw) {
    if (!_netOk()) return;
    const code = Room.normalise(raw);
    if (!Room.codeOk(code)) return _hint('Room codes are 4 letters.');
    _hint(`Joining ${code}…`);
    try {
        await Room.join(code, _name());
        _waitReason = null; _hostGone = false;
        _enterRoom();
        // Nobody answering is the common failure: wrong code, the host's
        // screen went off, or one of the networks can't link peer-to-peer.
        setTimeout(() => {
            if (Room.role() === 'client' && Room.mySeat() < 0 && !_waitReason)
                $('room-hint').textContent = `Still looking for room ${code}. Is the host's screen on? If it's a different network, try both on the same Wi-Fi, or both on cellular.`;
        }, 15000);
    } catch (e) { _hint("Couldn't join. Check the code and your connection."); }
}

function _enterRoom() {
    _invite = null;
    _show('room');
    _lock(true);
    Install.setInRoom(true);
    _paintRoom();
    Install.showArrow();   // iPhone: point at Share while they wait for a game
}

// ---- invites ----------------------------------------------------------------------
// The QR / link is <web build>?join=ABCD. Opening it lands here with the code
// filled in; with a name already saved on this phone it joins straight away.
export function inviteUrl(code) {
    const base = location.protocol === 'https:' ? location.origin + location.pathname : RELEASE.webUrl;
    return `${base}?join=${code}`;
}

/** Back out of an invite: the screen goes back to host-or-type. */
export function clearInvite() { _invite = null; }

/** At boot, after the home screen is up: follow a ?join=ABCD link. */
export function openInvite() {
    const q = new URLSearchParams(location.search);
    const code = Room.normalise(q.get('join') || '');
    if (!code) return;
    // Drop it from the address bar: a reload, or a Home Screen icon made from
    // this page, must not rejoin an old room.
    q.delete('join');
    const rest = q.toString();
    try { history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (e) {}
    if (!Room.codeOk(code)) return;
    _invite = code;
    _show('together');
    prefill();
    if ($('net-name').value.trim()) _join(code);
    else { $('net-name').focus(); _hint('Type your name, then tap JOIN.'); }
}

async function _share() {
    const url = inviteUrl(Room.code());
    const text = `Join my CLAW Games room ${Room.code()}`;
    try {
        if (navigator.share) return await navigator.share({ title: 'CLAW Games', text, url });
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); Toast.show('Invite link copied'); }
    catch (e) { Toast.show(url); }
}

let _qrLib = null, _qrFor = null;
async function _paintQr(code) {
    const box = $('room-qr');
    if (!code || _qrFor === code) return;
    _qrFor = code;
    try {
        _qrLib ||= (await import('../../vendor/qrcode-generator.js')).default;
        const qr = _qrLib(0, 'M');
        qr.addData(inviteUrl(code));
        qr.make();
        box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
        box.dataset.url = inviteUrl(code);
    } catch (e) { box.innerHTML = ''; _qrFor = null; console.warn('[qr]', e && e.message); }
}

// Keep the screen on while in a room: a phone that sleeps drops off WebRTC,
// and a host that sleeps takes the whole room with it.
let _wake = null;
async function _lock(on) {
    try {
        if (!on) { const w = _wake; _wake = null; if (w) await w.release(); return; }
        if (_wake || !navigator.wakeLock || document.visibilityState !== 'visible') return;
        _wake = await navigator.wakeLock.request('screen');
        _wake.addEventListener('release', () => { _wake = null; });
    } catch (e) { _wake = null; }
}

/** Leaving any Play Together screen leaves the room. */
export async function leave() {
    Install.hideArrow();
    _abortGame(); _lock(false); Install.setInRoom(false);
    _qrFor = null; $('room-qr').innerHTML = '';
    await Room.leave();
}

// ---- room --------------------------------------------------------------------------
function _rows(host, names, extra) {
    const seats = extra ? [] : Room.seats();
    host.innerHTML = names.map((name, i) =>
        `<div class="st-row${seats[i] && seats[i].away ? ' away' : ''}"><span class="st-place">${extra ? extra.place[i] : ''}</span>` +
        `<span class="st-dot" style="background:${SEAT_STYLE[i].hex}">${i === Room.mySeat() ? '⭐' : '📱'}</span>` +
        `<span class="st-name">${_esc(name)}${i === 0 ? ' (host)' : ''}${seats[i] && seats[i].away ? ' · reconnecting…' : ''}</span>` +
        `<span class="st-bar"><i style="width:${extra ? extra.bar[i] : 0}%;background:${SEAT_STYLE[i].hex}"></i></span>` +
        `<span class="st-pts bfont">${extra ? extra.pts[i] : (Room.totals()[i] || 0)}</span></div>`).join('');
}
const _esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function _paintRoom() {
    if (!$('scr-room') || $('scr-room').hidden) return;
    const code = Room.code();
    $('room-code').textContent = code || '····';
    const seats = Room.seats();
    const here = seats.filter(s => !s.away).length;
    // The QR stays up until the room is full: anyone in it can show it.
    $('scr-room').querySelector('.room-code').classList.toggle('compact', seats.length >= Room.MAX_SEATS);
    _paintQr(code);
    Install.paint(true);
    _rows($('room-seats'), seats.map(s => s.name));
    const host = Room.isHost();
    $('room-host-panel').hidden = !host;
    if (host) {
        const g = $('room-games');
        g.innerHTML = '';
        const mk = (type, icon, title) => {
            const el = document.createElement('div');
            el.className = 'card' + (here < 2 ? ' blocked' : '');
            el.dataset.type = type;
            el.innerHTML = `<span class="ci">${icon}</span><span class="cn">${title}</span>`;
            el.addEventListener('click', () => {
                if (Room.seats().filter(s => !s.away).length < 2) return;
                const t = type === 'random' ? MG_PARALLEL[Math.floor(Math.random() * MG_PARALLEL.length)] : type;
                Room.startRound(t);
            });
            g.appendChild(el);
        };
        mk('random', '🎲', 'SURPRISE ME');
        MG_PARALLEL.forEach(t => mk(t, MG_INFO[t].icon, MG_INFO[t].title));
    }
    let hint;
    if (_hostGone) hint = 'Lost the host for a moment. Reconnecting…';
    else if (_waitReason === 'playing') hint = "They're mid-game. You'll get a seat when this round ends.";
    else if (_waitReason === 'full') hint = 'That room is full (4 phones).';
    else if (host) hint = here < 2 ? 'Friends: open the camera and scan the code above. Keep this screen on.' : `${here} phones in. Pick a game!`;
    else hint = Room.mySeat() < 0 ? 'Connecting to the host…' : 'Waiting for the host to pick a game…';
    $('room-hint').textContent = hint;
}

// ---- round -------------------------------------------------------------------------
function _showCard() {
    const r = _pending;
    Install.hideArrow();
    _show('netcard', false);
    $('nc-round').textContent = `ROUND ${r.n}`;
    $('nc-icon').textContent = MG_INFO[r.type].icon;
    $('nc-title').textContent = MG_INFO[r.type].title;
    $('nc-desc').textContent = descOf(r.type);
    $('btn-nc-ready').disabled = false;
    $('nc-wait').textContent = 'Everyone plays the same challenge at once. Top score wins.';
}

function _play() {
    const r = _pending;
    if (!r || _playing) return;
    _playing = true;
    $('arcade').hidden = true;
    SoloArena.play(r.type, r.seed, score => {
        _playing = false;
        SoloArena.reset();
        $('arcade').hidden = false;
        _show('netresult', false);
        $('nr-title').textContent = `You scored ${Math.round(score)}`;
        $('nr-game').textContent = 'Waiting for the other phones…';
        $('nr-rows').innerHTML = '';
        $('btn-nr-next').hidden = true;
        $('nr-wait').textContent = '';
        Room.reportScore(score);
    }, Room.ROUND_CAP_MS);
}

function _abortGame() {
    if (_playing) { try { SoloArena.forceEnd(); } catch (e) {} SoloArena.reset(); }
    _playing = false;
    $('arcade').hidden = false;
}

// A result can be re-sent (a late phone, a repaint); count each round once.
let _countedRound = null;

function _showResult(r) {
    // Decided while this phone was still playing (it started late, or the
    // host's grace period ran out): take the game down first.
    _abortGame();
    if (r.n !== _countedRound) { _countedRound = r.n; Stats.recordTogether(); Trophies.announce(600); }
    _show('netresult', false);
    const me = Room.mySeat();
    $('nr-title').textContent = r.winner < 0 ? 'A TIE!' : r.winner === me ? 'YOU WIN!' : `${r.names[r.winner]} WINS!`;
    $('nr-game').innerHTML = `${MG_INFO[r.type].icon} <b>${MG_INFO[r.type].title}</b> · round ${r.n}`;
    const order = r.scores.map((_, i) => i).sort((a, b) => r.scores[b] - r.scores[a]);
    const place = [];
    order.forEach((seat, k) => { place[seat] = k && r.scores[seat] === r.scores[order[k - 1]] ? place[order[k - 1]] : k; });
    const top = Math.max(1, ...r.totals);
    _rows($('nr-rows'), r.names, {
        place: place.map(p => MEDALS[p] || p + 1),
        bar: r.totals.map(t => (t / top) * 100),
        pts: r.totals.map((t, i) => `${t}<small>${r.scores[i]} pts · +${r.pay[i]}</small>`),
    });
    $('btn-nr-next').hidden = !Room.isHost();
    $('nr-wait').textContent = Room.isHost() ? '' : 'Waiting for the host to pick the next game…';
}
