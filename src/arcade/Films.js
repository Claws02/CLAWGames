// ============================================================
// FILMS — the videos Play Together shows before a game (assets/films/), and how
// many players are in each. Made by scripts/film-together.js; don't edit by hand.
// ============================================================
export const PLAYERS = {};
/** The film of `id`: on the big screen, or (phones) on every phone at once. Null if there isn't one. */
export function film(id, phones = false) {
    const f = phones && PLAYERS[id + '-phones'] ? id + '-phones' : PLAYERS[id] ? id : PLAYERS[id + '-phones'] ? id + '-phones' : '';
    return f ? { video: `assets/films/${f}.mp4`, poster: `assets/films/${f}.jpg`, players: PLAYERS[f], phones: f.endsWith('-phones') } : null;
}
