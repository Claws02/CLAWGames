// ============================================================
// TV MODES — how the TV takes each game's touches (docs/TV_GAMES.md).
//
// Most games: each phone is a touchpad for its own zone of the TV (TvLive).
// BOARD games are one shared board that whoever is up plays anywhere on, so
// there the player whose turn it is gets the whole board, with a cursor in
// their colour on the TV: tap games tap where the finger lifts (aim, then
// lift); drag games (control 'thumb') pass the drag straight through.
// Shared by TvLive (the TV) and Pad (the phone's hint).
// ============================================================
export const BOARD = new Set([
    'yatzy', 'shutbox', 'pig', 'dotsboxes', 'mancala', 'tidelines', 'biggrid', 'hotdice',
    'clawrace', 'kelpmaze', 'animalstack', 'memorymatch', 'fourinarow', 'brainrot',
    'liarsdice', 'codebreaker',
]);
// Games with a secret per player (board/Secret.js): the TV shows the table, each
// phone shows only its own player's secret. They need every phone to show it.
export const SECRET = new Set(['liarsdice', 'codebreaker']);
// Quizzes (otherwise played alone on each phone): on the TV the question is on
// the screen and every phone is its player's answer buttons (board/TvQuiz.js).
export const QUIZ = new Set(['trivia', 'higherlower', 'stopclock']);
// Relays (one player at a time on the whole TV): the phone of whoever is up is a
// controller, its keys pressed on the TV (Room KEY). None right now: Sparkwright
// Sprint ('sparksprint') was the only one, and it's in src/arcade/archive/.
export const RELAY = new Set();
