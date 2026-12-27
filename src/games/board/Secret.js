// ============================================================
// SECRET — what only one player may see, when the TV runs the game.
//
// On one phone a secret hides under a cup you hold to peek. On the TV everyone
// sees the screen, so a game with secrets (Liar's Dice, Code Breaker) asks
// here: on() says the TV is running it with a phone per player, and show()
// puts a seat's secret on that player's phone only (Room PRIV, via TvLive).
// A quiz on the TV (Trivia, Higher or Lower, Stop the Clock) also asks each
// player a question this way: a card with ask { id, choices } puts answer
// buttons on that phone, and onAnswer() hears which one was pressed.
// Off the TV, on() is false and show() does nothing: the game plays as ever.
// ============================================================
let _sink = null, _lag = null, _gone = null;
const _subs = new Set();

/** TvLive: where secrets go while it runs a game (null: nowhere), how late each seat's touches arrive (ms), and whether its phone has dropped off. */
export function attach(fn, lag = null, gone = null) {
    _sink = typeof fn === 'function' ? fn : null;
    _lag = _sink && typeof lag === 'function' ? lag : null;
    _gone = _sink && typeof gone === 'function' ? gone : null;
    if (!_sink) _subs.clear();
}
/** Is the TV running this game, with each player's phone to show secrets on? */
export const on = () => !!_sink;
/** Has this seat's phone dropped off the room? (Off the TV: never.) */
export const gone = seat => { try { return !!_gone?.(seat); } catch (e) { return false; } };
/** Show `card` ({ title, items: [{ t: symbol, c: '#colour' }], note, ask?: { id, choices } }) on seat's phone only. */
export function show(seat, card) { if (_sink) try { _sink(seat, card); } catch (e) { /* the room went */ } }
/** Hear the answers: fn(seat, id, choice, at), at = performance.now() less the phone's lag. Returns the off switch. */
export function onAnswer(fn) { _subs.add(fn); return () => _subs.delete(fn); }
/** TvLive: seat answered question id with choice a. */
export function answered(seat, id, a) {
    const at = performance.now() - Math.max(0, Math.min(250, _lag?.(seat) ?? 0));
    _subs.forEach(fn => { try { fn(seat, id, a, at); } catch (e) { console.error('[secret]', e); } });
}
