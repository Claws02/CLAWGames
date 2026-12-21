// ============================================================
// NO CLOCK — games that run at the players' pace never hit a time limit while someone is playing.
//
// MinigameManager ends a stalled round with "TIME'S UP! TIE!" (its watchdog, a setTimeout per game). That net is
// right for games with a clock of their own, but a board game, a putt or a shot has no clock: a long think, or
// setting a secret code while the other player looks away, could run past it and end the game (Caleb, Dec 20:
// "make sure there's no time limit when there shouldn't be. Like Code Breaker").
//
// For the games in SELF_PACED, the net now only ends a game that nobody has touched for IDLE_MS. Every few seconds,
// while one of them is on, it is pushed to IDLE_MS after the last touch or key; a game's own shorter push (most
// board games push 2 minutes a turn) is overtaken on the next tick. A PAUSED card counts as being there.
// Away from the app is HiddenTime's job; coming back counts as a touch.
//
// No claw-core change: it uses MinigameManager.extendWatchdog, and HundredBlockDash's copy of the table is untouched.
//
//   init({ state, extend, held })   wire it once (main.js); the parts are passed in so a test can stub them
//   tick()                          one check (the interval calls it; a test can too)
//   has(type), IDLE_MS
// ============================================================
export const IDLE_MS = 20 * 60 * 1000, TICK_MS = 5000;

/** The games with no clock of their own: they end when play reaches its end. */
export const SELF_PACED = new Set([
    // claw-core games
    'fourinarow', 'memorymatch', 'penalty', 'bowling', 'minigolf', 'brainrot',
    // the arcade's own board games
    'codebreaker', 'yatzy', 'shutbox', 'pig', 'dotsboxes', 'mancala', 'liarsdice', 'tidelines', 'biggrid',
    'hotdice', 'clawrace', 'kelpmaze', 'animalstack',
]);
export const has = type => SELF_PACED.has(type);

let _wired = false, _st = null, _extend = null, _held = () => false, _now = () => performance.now(), _last = 0, _on = false;

export function init({ state, extend, held, now, every = (fn, ms) => setInterval(fn, ms) }) {
    if (_wired) return; _wired = true;
    _st = state; _extend = extend; if (held) _held = held; if (now) _now = now;
    const mark = () => { _last = _now(); };
    for (const t of ['pointerdown', 'keydown']) document.addEventListener(t, mark, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) mark(); });
    every(tick, TICK_MS);
}

export function tick() {
    if (!_st || !_st.mgActive || !has(_st.mgType)) { _on = false; return; }
    if (!_on) { _on = true; _last = _now(); }          // a new game: count from its start
    if (typeof document !== 'undefined' && document.hidden) return;
    if (_held()) _last = _now();
    const left = IDLE_MS - (_now() - _last);
    if (left > 0) _extend(left + TICK_MS);
}

/** Test hook: forget the wiring. */
export function _reset() { _wired = false; _st = null; _on = false; _last = 0; }
