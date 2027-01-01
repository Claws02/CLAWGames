// ============================================================
// Settings: sound, music, vibration and calmer motion, kept on this device.
//
// The audio and haptics switches live in claw-core's AudioManager (shared with
// HundredBlockDash); this file only calls its setters, so claw-core is
// untouched. "Calmer motion" sets body.reduce-motion, which the arcade's CSS
// and the arcade's own games read (with the phone's own Reduce Motion setting).
// ============================================================
import * as Audio from '../claw-core/engine/AudioManager.js';
import * as Store from './Store.js';

const KEY = 'settings';
const DEFAULTS = Object.freeze({ v: 1, sound: true, sfxVol: 0.8, musicVol: 0.5, haptics: true, calm: false });

let _s = { ...DEFAULTS };

/** Read the saved settings. Anything missing or broken falls back to the default. */
export function load() {
    const raw = Store.load(KEY, null);
    const s = { ...DEFAULTS };
    if (raw && typeof raw === 'object') {
        if (typeof raw.sound === 'boolean') s.sound = raw.sound;
        if (typeof raw.haptics === 'boolean') s.haptics = raw.haptics;
        if (typeof raw.calm === 'boolean') s.calm = raw.calm;
        if (Number.isFinite(raw.sfxVol)) s.sfxVol = Math.max(0, Math.min(1, raw.sfxVol));
        if (Number.isFinite(raw.musicVol)) s.musicVol = Math.max(0, Math.min(1, raw.musicVol));
    }
    _s = s;
    return { ..._s };
}

export function get() { return { ..._s }; }

/** The phone asks for less motion, or the player switched Calmer motion on. */
export function calm() {
    if (_s.calm) return true;
    try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
}

/** Push the settings into the audio engine and the page. */
export function apply() {
    try {
        Audio.setVolume(_s.sfxVol);
        if (Audio.setMusicLevel) Audio.setMusicLevel(_s.musicVol);
        if (Audio.setMutedAll) Audio.setMutedAll(!_s.sound); else Audio.setMuted(!_s.sound);
        Audio.setHapticsEnabled(_s.haptics);
    } catch (e) { /* audio isn't available: the rest still applies */ }
    try { document.body.classList.toggle('reduce-motion', calm()); } catch (e) {}
}

/** Change one or more settings, save, and apply. */
export function set(patch) {
    _s = { ..._s, ...patch };
    Store.save(KEY, _s);
    apply();
    return get();
}

/** Sound on or off from somewhere else (the captain's phone, for the big screen). */
export function sound(on) { set({ sound: !!on }); }
/** Is there sound now? A game's own mute button counts. */
export function soundOn() { try { return !Audio.isMuted(); } catch (e) { return _s.sound; } }

// ---- the Settings screen -----------------------------------------------------
const $ = id => document.getElementById(id);
let _wired = false;

function _paintToggle(btn, on, label) {
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.querySelector('.st-val').textContent = on ? 'ON' : 'OFF';
    if (label) btn.setAttribute('aria-label', `${label}: ${on ? 'on' : 'off'}`);
}

/** Paint the screen from the current settings (called each time it opens). */
export function paint() {
    // A game can mute from its own button (Porta Potty Racer): show what's true now.
    try { if (Audio.isMuted() === _s.sound) _s.sound = !Audio.isMuted(); } catch (e) {}
    _paintToggle($('set-sound'), _s.sound, 'Sound');
    _paintToggle($('set-haptics'), _s.haptics, 'Vibration');
    _paintToggle($('set-calm'), _s.calm, 'Calmer motion');
    $('set-sfx').value = Math.round(_s.sfxVol * 100);
    $('set-music').value = Math.round(_s.musicVol * 100);
    $('set-sfx').disabled = $('set-music').disabled = !_s.sound;
    $('set-calm-os').hidden = !(!_s.calm && calm());
}

/** Wire the screen's controls once. */
export function wire() {
    if (_wired || !$('scr-settings')) return;
    _wired = true;
    $('set-sound').addEventListener('click', () => { set({ sound: !_s.sound }); paint(); if (_s.sound) Audio.sfx('land_good'); });
    $('set-haptics').addEventListener('click', () => { set({ haptics: !_s.haptics }); paint(); Audio.haptic(30); });
    $('set-calm').addEventListener('click', () => { set({ calm: !_s.calm }); paint(); });
    $('set-sfx').addEventListener('input', e => set({ sfxVol: (+e.target.value || 0) / 100 }));
    $('set-sfx').addEventListener('change', () => Audio.sfx('land_good'));
    $('set-music').addEventListener('input', e => set({ musicVol: (+e.target.value || 0) / 100 }));
}

/** Boot: load, apply, and follow the phone's own Reduce Motion switch. */
export function init() {
    load();
    apply();
    wire();
    try { matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', apply); } catch (e) {}
}
