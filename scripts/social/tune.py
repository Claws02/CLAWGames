"""TUNE: the arcade's own music (src/claw-core/engine/AudioManager.js, the quick "chairs" theme), worked out as a sound file for a video whose
game is quiet. Same chords, same pattern; the bass has an octave above it, or a phone wouldn't play it. Needs numpy."""
import wave, numpy as np
RATE, BPM = 48000, 128
CHORDS, QUAL = [(48, 'maj'), (53, 'maj'), (45, 'min'), (55, 'maj')], {'maj': [0, 4, 7], 'min': [0, 3, 7]}
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
def tune(secs, path, level=0.5):
    out = np.zeros(int((secs + 3) * RATE)); rng = np.random.default_rng(7); e = 60 / BPM / 2
    def voice(f, kind, vol, t, attack, dur, cents=0):
        k = np.arange(int(dur * RATE)) / RATE; ph = f * 2 ** (cents / 1200) * k; w = np.sin(2 * np.pi * ph) if kind == 'sine' else 2 * np.abs(2 * ((ph + .25) % 1) - 1) - 1
        g = np.where(k < attack, 1e-4 * (vol / 1e-4) ** (k / attack), vol * (1e-4 / vol) ** ((k - attack) / (dur - attack))); i = int(t * RATE); out[i:i + len(k)] += (w * g)[:len(out) - i]
    for s in range(int(secs / e) + 1):
        t, bar, b = s * e, s // 8, s % 8; root, q = CHORDS[bar % 4]; tones = [root + x for x in QUAL[q]]; part = bar // 4 % 4
        if b == 0:
            for n in tones:
                for c in (-6, 6): voice(hz(n + 12), 'tri', .05, t, .2, e * 7.8, c)
        if b in (0, 3): voice(hz(root - 12), 'sine', .22, t, .01, e * 2.4); voice(hz(root), 'tri', .12, t, .01, e * 2)
        if b == 4: voice(hz(root - 5), 'sine', .16, t, .01, e * 1.8); voice(hz(root + 7), 'tri', .09, t, .01, e * 1.5)
        voice(hz(tones[([0, 2, 1, 2] if part == 1 else [0, 1, 2, 1])[b % 4]] + 24), 'tri', .1, t, .005, e * .9)
        if b % 2: n = rng.uniform(-1, 1, 1920) * np.linspace(1, 0, 1920); i = int(t * RATE); out[i:i + 1920] += np.diff(n, prepend=0) * .06
    out = out[:int(secs * RATE)]; out *= level / max(1e-9, np.abs(out).max()); k = int(.25 * RATE); out[-k:] *= np.linspace(1, 0, k)
    with wave.open(path, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes((out * 32767).astype('<i2').tobytes())
