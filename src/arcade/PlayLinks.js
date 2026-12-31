// ============================================================
// PLAY LINKS: ?play=<id> opens that very game.
//
//   list()      every game a link can open: { id, kind, icon, title, blurb }
//   find(id)    one of them, or null (a link nobody made: the home screen)
//   follow(…)   at boot: takes ?play= out of the address bar and opens the game
//
// kind:  'solo'   a game from SOLO GAMES       'arcade'  a high-score game, played alone
//        'party'  a game for a table of 2-4    'room'    one that needs a room of phones
// Party games that also keep a high score open for the table; add &solo=1 for alone.
// The pages people share (play/<id>/index.html, made by qa/biz/stamp.mjs) carry each
// game's own picture and words, and lead here.
// ============================================================
import * as Catalog from './Catalog.js';
import * as Arcade from './Solo.js';
import * as SoloHub from './SoloHub.js';
import { titleOf } from './Share.js';

const CRITTER = { id: 'critter', icon: '🐾', title: 'Critter Square', blurb: 'Every row and column holds each critter once; fences point to the bigger one.' };

export function list() {
    const solo = [CRITTER, ...SoloHub.ALL.map(g => g.meta)].map(m => ({ id: m.id, kind: 'solo', icon: m.icon, title: m.title, blurb: m.blurb }));
    const rest = Catalog.allTypes(true).map(t => { const i = Catalog.MG_INFO[t]; return { id: t, kind: i.room ? 'room' : i.onlineOnly ? 'arcade' : 'party', icon: i.icon, title: titleOf(i.title), blurb: Catalog.descOf(t), alone: Arcade.isSoloGame(t) }; });
    return [...solo, ...rest];
}
export const find = id => (typeof id === 'string' && /^[a-z0-9]{1,24}$/.test(id) ? list().find(g => g.id === id) || null : null);

/** What an address asks for: { game, alone, rest } where `rest` is the address without it. */
export function read(search) {
    const q = new URLSearchParams(search), id = q.get('play'), alone = q.get('solo') === '1';
    for (const k of ['play', 'solo', 'from']) q.delete(k);
    const rest = q.toString();
    return { asked: id !== null, game: id === null ? null : find(id.trim().toLowerCase()), alone, rest: rest ? `?${rest}` : '' };
}
/** open: { solo(id), arcade(type), party(type), room(game) }. True when a game was opened. */
export function follow(open, search = location.search) {
    const a = read(search);
    if (a.rest !== search) try { history.replaceState(null, '', location.pathname + a.rest + location.hash); } catch (e) { /* stays: harmless */ }
    if (!a.game) return false;
    const { id, kind } = a.game;
    if (kind === 'solo') open.solo(id);
    else if (kind === 'room') open.room(a.game);
    else if (kind === 'arcade' || (a.alone && a.game.alone)) open.arcade(id);
    else open.party(id);
    return true;
}
