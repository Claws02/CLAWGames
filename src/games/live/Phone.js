// A live-room game on a phone: SoloArena starts it like any other round, but it
// only draws what the host sends (Room 'sim') and sends the thumbs back. The
// result comes from the host, so it never reports a score of its own.
import * as Room from '../../net/Room.js';
import { registerMinigameCleanup } from '../../claw-core/minigames/MinigameManager.js';
import { DEFS } from './defs.js';
import { Screen } from './Screen.js';

let _screen = null, _hello = 0;
export const screen = () => _screen;
Room.on('sim', d => _screen?.push(d));

function close() { clearInterval(_hello); _hello = 0; _screen?.close(); _screen = null; }

/** The module claw-core's MinigameManager loads for `type`. */
export const phoneGame = type => ({
    start(isBot, onWin) {
        if (!Room.role()) { setTimeout(() => onWin?.(-1, null, null), 0); return; }   // needs a room
        close();
        registerMinigameCleanup(close);
        _screen = new Screen({ type, def: DEFS[type], parent: document.getElementById('minigame-layer'), send: m => Room.sendSimInput(m) });
        // "I'm in", until the host's first update shows it heard.
        const hello = () => { const s = _screen?.snaps[_screen.snaps.length - 1]; if (!_screen || (s && s.st !== 'wait')) { clearInterval(_hello); _hello = 0; return; } Room.sendSimInput({ k: 'in' }); };
        hello(); _hello = setInterval(hello, 400);
    },
    soloScore: () => 0,
    _debugState: () => _screen?.state(),
});
