// qa/settings.mjs: the Settings screen (src/arcade/Settings.js) on the real index.html markup and the real AudioManager, in jsdom. Run: node qa/settings.mjs
// Needs jsdom (not a repo dependency): npm i --no-save jsdom
import { JSDOM } from 'jsdom';
import fs from 'fs';
import { fileURLToPath } from 'url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const html = fs.readFileSync(ROOT + '/index.html', 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
let osReduce = false, storageBroken = false;
const dom = new JSDOM(html, { url: 'https://example.test/CLAWGames/' });
const { window } = dom;
const store = {};
const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { if (storageBroken) throw new Error('QuotaExceeded'); store[k] = String(v); }, removeItem: k => delete store[k] };
Object.defineProperty(window, 'localStorage', { value: ls });
const listeners = [];
window.matchMedia = q => ({ get matches() { return osReduce && /reduced-motion/.test(q); }, addEventListener: (_, f) => listeners.push(f) });
Object.assign(globalThis, { window, document: window.document, localStorage: ls, matchMedia: window.matchMedia });
const Audio = await import(ROOT + '/src/claw-core/engine/AudioManager.js');
const S = await import(ROOT + '/src/arcade/Settings.js');
const $ = id => window.document.getElementById(id);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const prefix = Object.keys(store)[0];

S.init();
ok(S.get().sound && S.get().haptics && !S.get().calm && S.get().sfxVol === 0.8, 'defaults on first run');
ok(!Audio.isMuted(), 'audio not muted by default');
S.paint();
ok($('set-sound').getAttribute('aria-pressed') === 'true' && $('set-sound').textContent.includes('ON'), 'sound row shows ON');
$('set-sound').click();
ok(Audio.isMuted(), 'tapping Sound mutes the audio engine');
ok($('set-sound').textContent.includes('OFF') && $('set-sfx').disabled && $('set-music').disabled, 'row shows OFF, sliders disabled');
const key = Object.keys(store).find(k => k.endsWith('settings'));
ok(key && JSON.parse(store[key]).sound === false, 'saved to storage (' + key + ')');
$('set-sound').click();
ok(!Audio.isMuted() && !$('set-sfx').disabled, 'sound back on');
$('set-sfx').value = '35'; $('set-sfx').dispatchEvent(new window.Event('input'));
ok(Math.abs(S.get().sfxVol - 0.35) < 1e-9, 'effects slider sets 0.35');
$('set-music').value = '0'; $('set-music').dispatchEvent(new window.Event('input'));
ok(S.get().musicVol === 0 && Audio.musicState().level === 0, 'music slider reaches the engine (level 0)');
$('set-haptics').click();
ok(S.get().haptics === false && $('set-haptics').getAttribute('aria-pressed') === 'false', 'vibration off');
$('set-calm').click();
ok(window.document.body.classList.contains('reduce-motion'), 'calmer motion sets body.reduce-motion');
$('set-calm').click();
ok(!window.document.body.classList.contains('reduce-motion'), 'and clears it');
osReduce = true; listeners.forEach(f => f());
ok(window.document.body.classList.contains('reduce-motion'), 'phone Reduce Motion applies without the switch');
S.paint();
ok(!$('set-calm-os').hidden, 'note says the phone already asks for less motion');
osReduce = false; listeners.forEach(f => f());
// a game muted from its own button: the screen shows the truth
Audio.setMutedAll(true); S.paint();
ok($('set-sound').textContent.includes('OFF'), 'external mute shows as OFF');
Audio.setMutedAll(false);
// reload: saved values come back
S.load(); ok(S.get().sfxVol === 0.35 && S.get().haptics === false, 'reload keeps saved values');
// corrupt storage
store[key] = '{not json'; S.load(); ok(S.get().sound === true && S.get().sfxVol === 0.8, 'corrupt save falls back to defaults');
store[key] = JSON.stringify({ sound: 'yes', sfxVol: 7, musicVol: 'x', haptics: null }); S.load();
ok(S.get().sound === true && S.get().sfxVol === 1 && S.get().musicVol === 0.5 && S.get().haptics === true, 'wrong types ignored, volume clamped');
// storage that throws (private mode / full)
storageBroken = true; let threw = false;
try { S.set({ sound: false }); } catch (e) { threw = true; }
ok(!threw && Audio.isMuted(), 'storage failure: no crash, setting still applies this session');
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
