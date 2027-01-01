#!/usr/bin/env python3
"""CUT: finished short videos out of the takes. Needs ffmpeg and Pillow.

  python3 scripts/social/cut.py <takes folder> <out folder> [name ...]

cuts.json lists the videos. A video: parts (a take, from, to, and if wanted speed, zoom, x, y) and says (words, from, to, and y and size if wanted).
The sound is the game's own, as the take heard it, evened to -14 LUFS; `music` (how loud, 0 to 1) puts the arcade's own tune under a quiet one. Words: Inter Display (SIL Open Font License), black on white, a box
a line, kept clear of what TikTok, Reels and Shorts draw over the top, the right edge and the bottom.
"""
import json, os, re, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont
W, H, FPS, SIZE, TOP = 1080, 1920, 30, 76, 250
FONT = os.environ.get('FONT', '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf')
here = os.path.dirname(os.path.abspath(__file__))

def words(text, path, y=TOP, size=SIZE):
    """One box a line; the boxes touch, as in the apps' own labels."""
    S = 2; f = ImageFont.truetype(FONT, size * S); im = Image.new('RGBA', (W * S, H * S)); d = ImageDraw.Draw(im)
    px, lh, r = 30 * S, int(size * 1.36) * S, 20 * S; lines = text.split('\n'); cx = W // 2 * S; top = y * S
    for i, l in enumerate(lines):
        w = d.textlength(l, font=f); assert w / S + 60 <= 900, f'too wide for the phone: {l}'
        d.rounded_rectangle([cx - w / 2 - px, top + i * (lh - 2 * S), cx + w / 2 + px, top + i * (lh - 2 * S) + lh], r, fill=(255, 255, 255, 255))
    for i, l in enumerate(lines): d.text((cx, top + i * (lh - 2 * S) + lh / 2), l, font=f, fill=(12, 12, 14, 255), anchor='mm')
    im.resize((W, H), Image.LANCZOS).save(path)

def make(name, v, src, out):
    tmp = tempfile.mkdtemp(); ins, fc, n, at = [], [], 0, 0.0; parts = v['parts']; X = 0.05
    for i, p in enumerate(parts):
        a, b, sp, z = p['from'], p['to'], p.get('speed', 1), p.get('zoom', 1); ins += ['-i', os.path.join(src, p['take'] + '.mp4')]
        cw, ch = int(W / z) // 2 * 2, int(H / z) // 2 * 2; cx, cy = int((W - cw) * p.get('x', .5)), int((H - ch) * p.get('y', .5)); dur = (b - a) / sp
        fc.append(f"[{i}:v]trim={a}:{b},setpts=(PTS-STARTPTS)/{sp},fps={FPS},scale={W}:{H}:flags=lanczos,crop={cw}:{ch}:{cx}:{cy},scale={W}:{H}:flags=lanczos,setsar=1[v{i}]")
        fc.append(f"[{i}:a]atrim={a}:{b},asetpts=PTS-STARTPTS" + (f",atempo={sp}" if sp != 1 else '') + f",volume={p.get('vol', 1)},afade=t=in:d={X},afade=t=out:st={max(0, dur - X):.3f}:d={X}[a{i}]"); at += dur
    n = len(parts); fc.append(''.join(f'[v{i}][a{i}]' for i in range(n)) + f'concat=n={n}:v=1:a=1[c0][snd]'); last = 'c0'; only_a = ';'.join(f for f in fc if ':a]atrim' in f) + ';' + ''.join(f'[a{i}]' for i in range(n)) + f'concat=n={n}:v=0:a=1[snd]'; mix = ''; k = 0
    if v.get('music'): from tune import tune; tune(at, os.path.join(tmp, 't.wav'), v['music']); ins += ['-i', os.path.join(tmp, 't.wav')]; mix = f';[snd][{n}:a]amix=inputs=2:normalize=0:duration=first[snd]'; k = 1
    for j, s in enumerate(v['says']):
        t, a, b = s[0], s[1], s[2]; p = os.path.join(tmp, f'{j}.png'); words(t, p, *(s[3:] or [])); ins += ['-i', p]
        fc.append(f"[{last}][{n + k + j}:v]overlay=0:0:enable='gte(t,{a})*lt(t,{min(b, at + 1)})'[c{j + 1}]"); last = f'c{j + 1}'
    g = ';'.join(fc) + mix; only_a += mix
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', *ins, '-filter_complex', only_a + ';[snd]loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json[o]', '-map', '[o]', '-f', 'null', '-'], capture_output=True, text=True)
    m = json.loads(re.findall(r'\{[^{}]*input_i[^{}]*\}', r.stderr)[-1]); f = os.path.join(out, name + '.mp4')
    ln = f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *ins, '-filter_complex', g + f';[snd]{ln},aresample=48000[o]', '-map', f'[{last}]', '-map', '[o]', '-c:v', 'libx264', '-preset', 'slow', '-crf', str(v.get('crf', 18)), '-maxrate', '16M', '-bufsize', '32M', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', str(FPS), '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', f], check=True)
    print(f"{name}: {at:.1f} s, {os.path.getsize(f) / 1e6:.1f} MB, was {m['input_i']} LUFS")

if __name__ == '__main__':
    src, out, *only = sys.argv[1:]; os.makedirs(out, exist_ok=True)
    for name, v in json.load(open(os.path.join(here, 'cuts.json'))).items():
        if not only or any(name.startswith(o) for o in only): make(name, v, src, out)
