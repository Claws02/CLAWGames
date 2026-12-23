// ============================================================
// SECRET — what only one player may see, when the TV runs the game.
//
// On one phone a secret hides under a cup you hold to peek. On the TV everyone
// sees the screen, so a game with secrets (Liar's Dice, Code Breaker) asks
// here: on() says the TV is running it with a phone per player, and show()
// puts a seat's secret on that player's phone only (Room PRIV, via TvLive).
// Off the TV, on() is false and show() does nothing: the game plays as ever.
// ============================================================
let _sink = null;

/** TvLive: where secrets go while it runs a game (null: nowhere). */
export function attach(fn) { _sink = typeof fn === 'function' ? fn : null; }
/** Is the TV running this game, with each player's phone to show secrets on? */
export const on = () => !!_sink;
/** Show `card` ({ title, items: [{ t: symbol, c: '#colour' }], note }) on seat's phone only. */
export function show(seat, card) { if (_sink) try { _sink(seat, card); } catch (e) { /* the room went */ } }
