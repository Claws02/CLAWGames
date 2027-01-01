// ============================================================
// FILM HANDS — for scripts/film-together.js only: small changes to a game's own
// bot, made on the way into the film's browser, so nobody in a film stands still.
// A dozen games have a bot for the second player and nobody for the first.
// patch(url, source) returns the source to serve; the game's files aren't touched.
// ============================================================
const must = (js, from, to) => { if (!(from instanceof RegExp ? from.test(js) : js.includes(from))) throw new Error(`film-hands: not found: ${from}`); return js.replaceAll ? js.replaceAll(from, to) : js.split(from).join(to); };
const body = (js, name) => { const i = js.indexOf(`function ${name}(`), j = js.indexOf('\n}\n', i); if (i < 0 || j < 0) throw new Error(`film-hands: no ${name}`); return js.slice(i, j + 3); };
/** A second copy of bot function `name`, called `name`0, with `swaps` made in it: the same hands on the other side. */
const mirror = (js, name, swaps) => { let f = body(js, name).split(name).join(`${name}0`); for (const [a, b] of swaps) f = must(f, a, b); return `${js}\n${f}`; };
// One bot, playing whoever's turn it is.
const HANDS = {
    'FourInARow.js': js => must(must(js, '_isBot && _turn === 1', '_isBot'), '_turn === 1 && !_drop) _play(_botMove(), 1)', '!_drop) _play(_botMove(), _turn)'),
    'MemoryMatch.js': js => must(must(js, '_isBot && _turn === 1', '_isBot'), '_turn !== 1', 'false'),
    'RhythmForge.js': js => must(js, '_isBot && _activePlayer === 1', '_isBot'),
    'Yatzy.js': js => must(must(js, '_isBot && _turn === 1', '_isBot'), '_cards[1]', '_cards[_turn]'),
    'AnimalStack.js': js => must(js, '_isBot && _turn === 1', '_isBot'),
    'TankClash.js': js => mirror(must(must(must(must(must(js, 'if (isBot) _botTick();', 'if (isBot) { _wander0 = new THREE.Vector3(5, 0, 6); _botTick(); _botTick0(); }'), 'let _botWanderTarget = null;', 'let _botWanderTarget = null, _wander0 = null;'), /\*0\.85 \+ (_\w+\.[xz])\*0\.15/g, '*0.2 + $1*0.8'), 'Math.random() < 0.2 ||', 'Math.random() < 0.05 ||'), 'if (los) {', 'if (los && Math.random() < 0.35) {'), '_botTick',
        [['(_botWanderTarget)', '(_wander0)'], [/_botWanderTarget/g, '_wander0'], [/(_tanks|_hp|_input|_lastFire)\[([01])\]/g, (m, a, n) => `${a}[${1 - n}]`], ['_fire(1)', '_fire(0)']]),
    'ClearOut.js': js => mirror(must(must(js, 'if (_isBot) _botUpdate(dt);', 'if (_isBot) { _botUpdate(dt); _botUpdate0(dt); }'), 'let _botCd = 1.0;', 'let _botCd = 1.0, _botCd0 = 1.3;'), '_botUpdate',
        [['_botCd', '_botCd0'], ['_aim[1]', '_aim[0]'], ['d.y < _H / 2', 'd.y > _H / 2'], ['_H / 2 + _R * 5', '_H / 2 - _R * 5']]),
    'OrbDeflect.js': js => mirror(must(js, 'if (isBot) _after(_botTick, 1000);', 'if (isBot) { _after(_botTick, 1000); _after(_botTick0, 1100); }'), '_botTick',
        [['orb.vy < 0 && orb.y < _ch * 0.6', 'orb.vy > 0 && orb.y > _ch * 0.4'], ['orb.y / Math.abs', '(_ch - orb.y) / Math.abs'], ['Math.max(_ch * 0.05, Math.min(_ch * 0.44,', 'Math.max(_ch * 0.56, Math.min(_ch * 0.95,'], [/, true\)/g, ', false)'], ['C_P2', 'C_P1']]),
    'Puck.js': js => must(js, 'if (_isBot) _botSteer(dt);', 'if (_isBot) { _botSteer(dt); _botSteer0(dt); }') + `
function _botSteer0(dt) {
    const m = _mallets[0], mr = MALLET_R * _W; let tx, ty;
    if (_puck.y > _mid() && _elapsed % 2.6 > 0.8) { const a = Math.atan2(_pt() - _puck.y, _W / 2 + Math.sin(_elapsed) * _W * 0.1 - _puck.x); tx = _puck.x - Math.cos(a) * mr * 1.15; ty = _puck.y - Math.sin(a) * mr * 1.15; }
    else { tx = _W / 2 + (_puck.x - _W / 2) * 0.35; ty = _pb() - (_pb() - _pt()) * 0.13; }
    tx = Math.max(mr, Math.min(_W - mr, tx)); ty = Math.max(_mid() + mr, Math.min(_pb() - mr, ty));
    const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy), s = Math.min(d, 1.6 * _W * dt);
    if (d > 1) _steer(0, m.x + (dx / d) * s, m.y + (dy / d) * s);
}
`,
};
// A phone playing by itself: some bots sit out, and the kart one looks for a rival who isn't there.
const ALONE = {
    'ShellGame.js': js => must(js, 'const p = Math.max(0.3,', 'const p = 1 || Math.max(0.3,'),   // alone, the first miss ends it
    'KartGrandPrix.js': js => must(js, 'const r = _karts[1 - k.slot];', 'const r = _karts[1 - k.slot] || k;'),
};
const file = url => url.split('?')[0].split('/').pop();
// The name tags say the names, without "· BOT".
const cast = js => js.replace(/' · BOT'/g, "''");
exports.tv = (url, js) => cast((HANDS[file(url)] || (x => x))(js));
exports.phone = (url, js) => cast((ALONE[file(url)] || (x => x))(js)).replace(/!(?:_solo|Solo\.isSolo\(\)) && (isBotSlot|_botSlot)\(slot\)/g, '$1(slot)').replace('isBotSlot(c.slot) && _n > 1', 'isBotSlot(c.slot)');
// The board games whose own bot plays every seat; the rest get a tap where a sensible player would.
exports.SELF = new Set(['fourinarow', 'memorymatch', 'yatzy', 'animalstack', 'brainrot']);

// node scripts/film-hands.js: does every patch still fit the games?
if (require.main === module) {
    const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), os = require('os');
    const find = n => ['src/claw-core/minigames', 'src/games'].map(d => path.join(__dirname, '..', d, n)).find(fs.existsSync);
    for (const [set, fn] of [[HANDS, exports.tv], [ALONE, exports.phone]]) for (const n of Object.keys(set)) { const t = path.join(os.tmpdir(), `hands-${n.replace('.js', '.mjs')}`); fs.writeFileSync(t, fn(n, fs.readFileSync(find(n), 'utf8'))); execFileSync('node', ['--check', t]); console.log('ok  ', n); }
}
