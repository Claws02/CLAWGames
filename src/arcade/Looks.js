// ============================================================
// LOOKS — who looks like what in an online room: each player's character and
// colour, both their own (no two players in a room share either).
//
// Room.js carries them (a seat's `char` and `hue`) and the host keeps them
// apart; this knows what they look like, and remembers what a player picked
// last time, by name, on this phone.
// ============================================================
import * as Room from '../net/Room.js';
import { SEAT_STYLE } from '../host/ArcadeState.js';
import { CHARS, charOf, soon } from './Characters.js';
export { rest } from './Characters.js';
import * as Profiles from './Profiles.js';
import * as Store from './Store.js';

// Twelve colours for twelve players: the table's own four, then eight picked to be told
// apart across a room, colourblind or not (each pair at least 12 apart in OKLab, and 5 as
// somebody with red-green colour blindness sees them; the eight before came to 7 and 2).
export const HUES = [
    ...SEAT_STYLE.map(s => ({ name: s.name, hex: s.hex })),
    { name: 'Purple', hex: '#a21caf' }, { name: 'Orange', hex: '#ff7a1a' }, { name: 'Teal', hex: '#0b6e78' }, { name: 'Pink', hex: '#f9a8d4' },
    { name: 'Aqua', hex: '#5ff0ff' }, { name: 'Indigo', hex: '#2f2fd0' }, { name: 'Brown', hex: '#7a3f16' }, { name: 'White', hex: '#ffffff' },
];
export const NET_COLORS = HUES.map(h => h.hex);
export const num = hex => parseInt(hex.slice(1), 16);

// The room gives a player who hasn't picked (or whose pick is taken) a free one of these.
Room.setCast?.(CHARS.map(c => c.id));

/** Seat i's colour number. An older host sends none: then it's the seat's own, as it always was. */
export const hueOf = (i, seats = Room.seats()) => { const h = seats[i]?.hue; return Number.isInteger(h) && HUES[h] ? h : ((i % HUES.length) + HUES.length) % HUES.length; };
/** Seat i's colour, as CSS. */
export const colorOf = (i, seats) => HUES[hueOf(i, seats)].hex;
/** Every seat's colour, in seat order. */
export const colors = (seats = Room.seats()) => seats.map((_, i) => colorOf(i, seats));
/** "Blue Thumper": what to look for. */
export const title = (i, seats = Room.seats()) => `${HUES[hueOf(i, seats)].name} ${seats[i]?.char ? charOf(seats[i].char).name : 'player'}`;
/** Seat i's face in their colour, as a data URL ('' until it's drawn, or where it can't be). */
export const face = (i, seats = Room.seats()) => { const c = seats[i]?.char; return c ? soon(charOf(c).id, num(colorOf(i, seats))) : ''; };
/** ...as HTML: the picture, or the character's emoji till there is one (it changes by itself: Characters.soon). */
export const faceHTML = (i, seats = Room.seats()) => {
    const c = seats[i]?.char; if (!c) return '📱';
    const url = face(i, seats), who = charOf(c);
    return url ? `<img class="face" src="${url}" alt="${who.name}">` : `<span class="face emoji" data-face="${who.id}|${num(colorOf(i, seats))}" aria-label="${who.name}">${who.icon}</span>`;
};

// ---- what this phone's players picked last time ------------------------------------
const _key = name => String(name || '').trim().toLowerCase();
/** What each of these names would like: { chars, hues } for Room.host / Room.join. */
export function wanted(names) {
    const kept = Store.load('looks', {}) || {}, profs = Profiles.list();
    const own = names.map((n, i) => kept[_key(n)] || { char: (profs.find(p => _key(p.name) === _key(n)) || (i ? null : profs[0]))?.char });
    return { chars: own.map(l => l.char || null), hues: own.map(l => (Number.isInteger(l.hue) ? l.hue : null)) };
}
export function remember(name, look) {
    const kept = Store.load('looks', {}) || {};
    delete kept[_key(name)];
    const all = [...Object.entries(kept), [_key(name), look]].slice(-24);   // the last two dozen names: enough for a party phone
    Store.save('looks', Object.fromEntries(all));
}
