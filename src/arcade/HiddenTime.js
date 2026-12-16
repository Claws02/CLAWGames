// ============================================================
// HIDDEN TIME — a game's time limit doesn't count while the phone is locked.
//
// MinigameManager ends a round that stalls with "TIME'S UP! TIE!" (its watchdog). That is a setTimeout, and a
// setTimeout keeps counting while the phone is locked or another app is open, so a long break could end a game that
// nobody was stuck in. This listens for the app going out of sight:
//   out of sight   the net moves 30 minutes out
//   back in sight  the game gets its whole window again (at least 2 minutes), unless a PAUSED card is up:
//                  that game set its own net while it waits (Pause.guard), so it is left alone.
// Only while a game is on (state.mgActive). No claw-core change: it uses MinigameManager.extendWatchdog.
//
//   init({ state, extend, windowFor, held })   wire it once (main.js); the parts are passed in so a test can stub them
// ============================================================
export const AWAY_MS = 30 * 60 * 1000, MIN_BACK_MS = 120000;

let _wired = false;
export function init({ state, extend, windowFor, held }) {
    if (_wired) return; _wired = true;
    document.addEventListener('visibilitychange', () => {
        if (!state.mgActive) return;
        if (document.hidden) { extend(AWAY_MS); return; }
        // After the other listeners (Pause puts its card up on the same event).
        setTimeout(() => {
            if (!state.mgActive || document.hidden || held()) return;
            extend(Math.max(windowFor(state.mgType) || 90000, MIN_BACK_MS));
        }, 0);
    });
}
