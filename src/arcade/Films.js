// ============================================================
// FILMS — the videos Play Together shows before a game (assets/films/), and how
// many players are in each. Made by scripts/film-together.js; don't edit by hand.
// ============================================================
export const PLAYERS = {"blockparty":12,"floorislava":12,"holecity-phones":12,"pig":2,"puck":2,"snapstrike-phones":12,"sumospheres":12,"tag":12,"treeclimb-phones":12,"trivia":12};
/** The film of `id`: on the big screen, or (phones) on every phone at once. Null if there isn't one. */
export function film(id, phones = false) {
    const f = phones && PLAYERS[id + '-phones'] ? id + '-phones' : PLAYERS[id] ? id : PLAYERS[id + '-phones'] ? id + '-phones' : '';
    return f ? { video: `assets/films/${f}.mp4`, poster: `assets/films/${f}.jpg`, small: `assets/films/small/${f}.jpg`, players: PLAYERS[f], phones: f.endsWith('-phones') } : null;
}
