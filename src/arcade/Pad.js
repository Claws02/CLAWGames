// ============================================================
// PAD — the phone as a touchpad for a game the TV runs (docs/DESIGN.md §13).
//
// One pad per player on this phone (a shared phone splits its screen), each
// in its seat colour. Where the room hasn't said so already (live.go),
// first a big READY; then the whole pad is the player's zone on the TV: put a
// thumb down and drag exactly as on a shared phone. Touches go to the TV as
// Room PAD messages: down and up at once, moves at most every 33 ms (the
// latest one wins). The RESULT takes the pads down.
//
// Built here in JS, not in index.html, so a phone with a cached page has it.
// ============================================================
import * as Room from '../net/Room.js';
import { MG_INFO, MG_PROFILE } from '../claw-core/config/MinigameRegistry.js';
import { BOARD, SECRET, QUIZ, RELAY } from './TvModes.js';

const MOVE_MS = 33;
let _wrap = null, _n = 0;
const _secrets = new Map();   // seat → the newest secret card (Room 'priv'), kept for a pad not up yet

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const isOpen = () => !!_wrap;

/**
 * Put up the pads. live: { n, type, seats } from Room 'live'; names[i] and
 * colors[i] by room seat. live.go: everyone has already said they're ready.
 */
export function open(live, names, colors) {
    close();
    _n = live.n;
    const info = MG_INFO[live.type] || { icon: '🎮', title: 'GAME' };
    // A board game (TvModes): the whole board, on your go only.
    const quiz = QUIZ.has(live.type), relay = RELAY.has(live.type);
    const hint = relay ? 'On your go, these buttons drive your engineer on the TV.'
        : quiz ? 'The question is on the TV. Answer here when the buttons light up.'
        : SECRET.has(live.type) ? 'Only you can see what\'s up here. Watch your ring on the TV: slide to aim, lift to tap, on your go.'
        : MG_PROFILE[live.type]?.control === 'dual' ? 'Your area on the TV. Two thumbs, like it\'s the game: move on the left, fire on the right.'
        : !BOARD.has(live.type) ? 'Your area on the TV. Touch and drag like it\'s the game.'
        : MG_PROFILE[live.type]?.control === 'thumb' ? 'On your go, the whole board is yours: drag like it\'s the game.'
        : 'Watch your ring on the TV. Slide to aim, lift to tap. Only on your go.';
    _wrap = document.createElement('div');
    _wrap.className = 'pad-wrap';
    _wrap.id = 'pad-wrap';
    // Not in this one (a game seating fewer than the room): who's playing, and watch.
    if (!live.seats.length) {
        const who = (live.watch || []).map(i => names[i] || 'Player');
        _wrap.classList.add('watch');
        _wrap.innerHTML = `<div class="pad-top bfont">${info.icon} ${esc(info.title)} <small>· look at the TV</small></div>` +
            `<div class="pad-watch"><div class="pad-watch-eyes">👀</div><div class="bfont">YOU'RE WATCHING THIS ONE</div>` +
            `<p>${esc(who.join(', '))} ${who.length === 1 ? 'plays' : 'play'}. You're in one of the next games.</p></div>`;
        document.body.appendChild(_wrap);
        return;
    }
    _wrap.innerHTML = `<div class="pad-top bfont">${info.icon} ${esc(info.title)} <small>· look at the TV</small></div>` +
        live.seats.map(seat => `<div class="pad${live.go ? ' ready' : ''}${quiz ? ' quiz' : ''}${relay ? ' relay' : ''}" data-seat="${seat}" style="--c:${colors[seat] || '#fff'}">` +
            `<div class="pad-name bfont">${esc(names[seat] || 'Player')}</div>` +
            `<div class="pad-dot"></div>` +
            `<div class="pad-priv" hidden></div>` +
            `<button class="pad-ready bfont">I'M READY</button>` +
            `<div class="pad-hint">${esc(hint)}</div></div>`).join('');
    document.body.appendChild(_wrap);
    // Two-thumb games (control 'dual') take a second finger on the same pad.
    const fingers = MG_PROFILE[live.type]?.control === 'dual' ? 2 : 1;
    _wrap.querySelectorAll('.pad').forEach(el => _wire(el, fingers));
    if (relay) _wrap.querySelectorAll('.pad').forEach(_controller);
    // Secrets that came before the pad did (this round's only).
    _secrets.forEach((card, seat) => { if (card.n === _n) _paint(seat, card); });
}

/**
 * What only this seat's player may see (Room 'priv'): their dice, their code.
 * Drawn from data, never as HTML: a symbol and a colour per item, and words.
 */
export function secret(seat, card) {
    if (!card) return;
    _secrets.set(seat, card);
    if (_wrap && card.n === _n) _paint(seat, card);
}
const HEX = /^#[0-9a-f]{3,8}$/i;
function _paint(seat, card) {
    const box = _wrap?.querySelector(`.pad[data-seat="${seat}"] .pad-priv`);
    if (!box) return;
    box.textContent = '';
    const title = document.createElement('div');
    title.className = 'pad-priv-title bfont';
    title.textContent = card.title || 'ONLY YOU CAN SEE THIS';
    const row = document.createElement('div');
    row.className = 'pad-priv-row';
    (card.items || []).forEach(it => {
        const i = document.createElement('span');
        i.className = 'pad-priv-item';
        i.textContent = String(it?.t ?? '');
        if (HEX.test(String(it?.c ?? ''))) i.style.setProperty('--pc', it.c);
        row.appendChild(i);
    });
    box.append(title, row);
    if (card.note) { const n = document.createElement('div'); n.className = 'pad-priv-note'; n.textContent = card.note; box.appendChild(n); }
    // A question from the TV: one big button per answer. The first press is the answer.
    if (card.ask) {
        const list = document.createElement('div');
        list.className = 'pad-ask';
        const btns = card.ask.choices.map((label, i) => {
            const b = document.createElement('button');
            b.className = 'pad-ask-btn bfont';
            b.dataset.i = i;
            b.textContent = String(label);
            b.addEventListener('pointerdown', e => {
                e.preventDefault(); e.stopPropagation();
                if (list.dataset.done) return;
                list.dataset.done = '1';
                btns.forEach(x => x.classList.toggle('picked', x === b));
                list.classList.add('done');
                Room.sendAns?.(seat, card.ask.id, i);
                try { navigator.vibrate?.(15); } catch (err) {}
            });
            list.appendChild(b);
            return b;
        });
        box.appendChild(list);
    }
    box.hidden = false;
    try { navigator.vibrate?.(15); } catch (err) {}
}

// A relay's controller: ◀ ▶ and JUMP held, TOOL, and the parts tray's 1-6 and ✕.
// Each button is a key on the TV (Room KEY), down while the finger is.
const CTL = [
    ['ArrowLeft', '◀', 'big'], ['ArrowRight', '▶', 'big'], ['Space', 'JUMP', 'big jump'], ['KeyE', 'TOOL', 'tool'],
    ['Digit1', '1', 'part'], ['Digit2', '2', 'part'], ['Digit3', '3', 'part'], ['Digit4', '4', 'part'], ['Digit5', '5', 'part'], ['Digit6', '6', 'part'], ['Escape', '✕', 'part'],
];
function _controller(pad) {
    const seat = +pad.dataset.seat;
    const box = document.createElement('div');
    box.className = 'pad-ctl';
    CTL.forEach(([code, label, cls]) => {
        const b = document.createElement('button');
        b.className = `pad-ctl-btn bfont ${cls}`;
        b.dataset.k = code;
        b.textContent = label;
        const ids = new Set();
        const up = e => { if (!ids.delete(e.pointerId)) return; if (!ids.size) { b.classList.remove('on'); Room.sendKey?.(seat, code, false); } };
        b.addEventListener('pointerdown', e => {
            e.preventDefault(); e.stopPropagation();
            try { b.setPointerCapture(e.pointerId); } catch (err) {}
            if (!ids.size) { b.classList.add('on'); Room.sendKey?.(seat, code, true); try { navigator.vibrate?.(8); } catch (err) {} }
            ids.add(e.pointerId);
        });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, up));
        box.appendChild(b);
    });
    pad.appendChild(box);
}

export function close() {
    _secrets.clear();
    if (!_wrap) return;
    _wrap.querySelectorAll('.pad').forEach(p => p._flush?.());
    _wrap.remove();
    _wrap = null;
}

function _wire(el, fingers = 1) {
    const seat = +el.dataset.seat;
    const dot = el.querySelector('.pad-dot'), btn = el.querySelector('.pad-ready');
    // One finger, or two for a two-thumb game (Tank Clash): each held finger is
    // its own touch on the TV (Room PAD f), moves at most every MOVE_MS each.
    const held = new Map();   // pointerId → { f, last, pending, timer, p }
    const at = e => {
        const r = el.getBoundingClientRect();
        return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, a: r.width / r.height, px: e.clientX - r.left, py: e.clientY - r.top };
    };
    const send = (k, p, f = 0) => Room.sendPad?.(seat, k, p.x, p.y, p.a, f);
    const show = p => { dot.style.transform = `translate(${p.px}px, ${p.py}px)`; };
    const flush = h => { clearTimeout(h.timer); h.timer = null; if (h.pending) { send('move', h.pending, h.f); h.pending = null; h.last = performance.now(); } };
    el._flush = () => { held.forEach(h => { flush(h); send('up', h.p || { x: .5, y: .5, a: 1 }, h.f); }); held.clear(); };

    btn.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        send('ready', { x: 0, y: 0, a: 1 });
        el.classList.add('ready');
        try { navigator.vibrate?.(20); } catch (err) {}
    });
    el.addEventListener('pointerdown', e => {
        if (held.has(e.pointerId) || held.size >= fingers || !el.classList.contains('ready')) return;
        e.preventDefault();
        const used = new Set([...held.values()].map(h => h.f));
        const f = used.has(0) ? 1 : 0;
        const p = at(e);
        const h = { f, last: performance.now(), pending: null, timer: null, p };
        held.set(e.pointerId, h);
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
        el.classList.add('down'); if (f === 0) show(p);
        send('down', p, f);
        try { navigator.vibrate?.(8); } catch (err) {}
    });
    el.addEventListener('pointermove', e => {
        const h = held.get(e.pointerId);
        if (!h) return;
        e.preventDefault();
        const p = at(e); h.p = p; if (h.f === 0) show(p);
        h.pending = p;
        const wait = MOVE_MS - (performance.now() - h.last);
        if (wait <= 0) flush(h);
        else if (!h.timer) h.timer = setTimeout(() => flush(h), wait);
    });
    const up = e => {
        const h = held.get(e.pointerId);
        if (!h) return;
        h.p = at(e);
        flush(h);
        send('up', h.p, h.f);
        held.delete(e.pointerId);
        if (!held.size) el.classList.remove('down');
        try { el.releasePointerCapture(e.pointerId); } catch (err) {}
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
}

/** The live round this pad is for (probes). */
export const round = () => _n;
