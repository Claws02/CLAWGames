// ============================================================
// TURN — whose go it is in the board game on screen, for the TV.
//
// On one phone, people take turns by honour: a board game takes a tap from
// anyone. When the TV runs a board game every phone is live, so the TV
// (src/arcade/TvLive.js) asks here whose go it is and lets only that player
// tap. The table games set it as the turn passes (Tabletop's face() and
// head(); Yatzy and Animal Stack, which have their own frames, call set()).
// -1: nobody's in particular (between games, the end card): anyone may tap.
// ============================================================
let _up = -1;
export const set = seat => { _up = Number.isInteger(seat) ? seat : -1; };
export const seat = () => _up;
export const clear = () => { _up = -1; };
