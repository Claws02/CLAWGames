// ============================================================
// LITTLE BIG CITY — the arcade game (src/games/hole/ is the engine).
//
// Two on one phone (split): the phone lies flat between you, P1's half at the
// bottom, P2's at the top turned round to face them. One city, two holes and
// the Crimson Rival: a hole 12% bigger swallows the other. Biggest hole when
// the minute is up wins.
//
// Play Together (SoloArena, net 'parallel'): one hole on each phone, the same
// city and the same rival from the round's seed, and the size × 100 is the
// score, so a room of twelve is no harder than two.
// ============================================================
import { state } from '../AppHost.js';
import { sfx, haptic } from '../claw-core/engine/AudioManager.js';
import * as MinigameManager from '../claw-core/minigames/MinigameManager.js';
import * as Solo from '../claw-core/minigames/SoloArena.js';
import * as Play from './hole/Play.js';
import * as City from './hole/City.js';

const SECONDS = 60;
let _done = true, _onWin = null, _overlay = null, _play = null, _solo = false, _timer = 0;

const _name = p => (state.players?.[p]?.name || (p ? 'P2' : 'P1')).toUpperCase();
const _hex = p => state.players?.[p]?.hex || (p ? '#3b9dff' : '#ff4d6d');
const _neutral = t => { const n = document.getElementById('mg-neutral'); if (n) n.textContent = t; };

/** What this phone has so far (SoloArena reads it if the round is cut short). */
export function soloScore() { return _play ? Math.round(City.sizeOf(_play.world.players[0]) * 100) : 0; }

export function start(isBot, onWin, botSkill = 0.55) {
    if (!state.mgActive) return;
    _done = false; _onWin = onWin;
    _solo = Solo.isSolo();
    MinigameManager.registerMinigameCleanup(_destroy);
    const mg = document.getElementById('minigame-layer');
    _overlay = document.createElement('div');
    _overlay.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:#dce9df;z-index:5;touch-action:none;';
    mg.appendChild(_overlay);
    const bot = slot => (typeof MinigameManager.isBotSlot === 'function' ? MinigameManager.isBotSlot(slot) : slot === 1 && isBot);
    const players = (_solo ? [0] : [0, 1]).map(slot => ({ name: _name(slot), color: _hex(slot), bot: !_solo && bot(slot), skill: botSkill }));
    _play = Play.createPlay(_overlay, {
        seed: _solo ? Math.floor(Solo.draw(0) * 1e9) : (Math.random() * 1e9) | 0,
        players, split: !_solo, seconds: SECONDS, sfx, haptic,
        onEnd: _end,
    });
    _neutral(_solo ? 'BIGGEST HOLE IN 60 s' : 'BIGGEST HOLE WINS');
    window.__holePlay = _play;   // qa/hole.js reads it
}

function _end(r) {
    if (_done) return;
    const sizes = r.sizes;
    if (_solo) {
        _neutral(`${sizes[0].toFixed(1)}× · ${r.scores[0]} SWALLOWED`);
        sfx('mg_win');
        const score = Math.round(sizes[0] * 100);
        _timer = setTimeout(() => { if (_done) return; _destroy(); Solo.soloFinish(score); }, 1400);
        return;
    }
    // Biggest wins; within 0.05× it's whoever swallowed more; then a draw.
    let w = sizes[0] - sizes[1] > 0.05 ? 0 : sizes[1] - sizes[0] > 0.05 ? 1 : r.scores[0] !== r.scores[1] ? (r.scores[0] > r.scores[1] ? 0 : 1) : -1;
    _neutral(w < 0 ? 'DRAW!' : `${_name(w)} WINS · ${sizes[w].toFixed(1)}×`);
    sfx('mg_win');
    const standings = sizes.map(s => Math.round(s * 100));
    _timer = setTimeout(() => { if (_done) return; _destroy(); _onWin?.(w, null, standings); }, 1600);
}

function _destroy() {
    _done = true;
    clearTimeout(_timer);
    if (_play) { _play.destroy(); _play = null; }
    if (_overlay) { _overlay.remove(); _overlay = null; }
    if (window.__holePlay) window.__holePlay = null;
}

export function debugState() { return _play ? City.debugState(_play.world) : null; }
