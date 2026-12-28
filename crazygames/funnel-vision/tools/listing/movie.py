# python3 tools/listing/movie.py CLIP_JSON W H OUT.mp4 [REM]
# Runs clip.mjs, writes the game's own chase display over each picture, and encodes the clip.
import sys, os, json, subprocess
from PIL import Image, ImageDraw, ImageFont
clip, W, H, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]; R = float(sys.argv[5]) if len(sys.argv) > 5 else (34 if W > H else 40)
here = os.path.dirname(os.path.abspath(__file__)); tall = H > W
_f = {}
def ttf(): # the game's own font; Pillow reads its woff2
    return os.path.join(here, '..', '..', 'fonts', 'BarlowCondensed-ExtraBold.woff2')
def font(s): s = int(s); _f[s] = _f.get(s) or ImageFont.truetype(ttf(), s); return _f[s]
COL = dict(gold=(255, 201, 60), up=(75, 227, 138), hot=(255, 138, 60), bad=(255, 90, 71), text=(247, 243, 232)); INK = (16, 22, 31)
def text(d, xy, t, s, c, a='ma'): # like the game: a soft dark edge below, no outline
    t = t.upper(); o = max(2, int(s / 16)); x, y = xy; f = font(s * .94)
    for dx, dy, k in ((-o, 0, 120), (o, 0, 120), (0, -o, 90), (0, o * 2, 150), (o, o, 170), (-o, o, 170), (0, o, 225)): d.text((x + dx, y + dy), t, font=f, fill=(12, 12, 18, k), anchor=a)
    d.text((x, y), t, font=f, fill=c, anchor=a)
def bar(d, x, y, w, k, c): h = R * .72; d.rounded_rectangle((x, y, x + w, y + h), h / 2, fill=INK + (190,)); e = R * .1; d.rounded_rectangle((x + e, y + e, x + e + max(h, (w - 2 * e) * max(0, min(1, k))), y + h - e), h / 3, fill=c)
def hud(im, s):
    L = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(L); m = R * .8; top = R * .7
    bar(d, m, top + R, R * 8, s['hp'], COL['bad'] if s['hp'] < .35 else COL['gold'] if s['hp'] < .65 else COL['up']); text(d, (m, top), 'TRUCK', R * .95, COL['text'], 'la')
    sw = R * (15 if tall else 17); sy = top + (R * 3.2 if tall else 0); bar(d, W / 2 - sw / 2, sy, sw, s['life'], (214, 224, 238)); text(d, (W / 2, sy + R * .9), 'STORM', R * .95, COL['text'])
    text(d, (W - m, top), s['bank'], R * 2.1, COL['up'], 'ra'); text(d, (W - m, top + R * 1.9), 'UPLOADED', R * .95, COL['text'], 'ra')
    y = sy + R * 2.2
    if s['held']: text(d, (W / 2, y), s['held'], R * 3.6, COL['gold'])
    if s['band'] >= 0:
        t = f"X{[1, 2, 4, 8][s['band']]}" + (f"  STREAK {s['streak']:.1f}" if s['streak'] > 1.05 else ''); bg, fg = [(INK, (255, 255, 255)), ((20, 111, 140), (255, 255, 255)), ((255, 216, 74), (42, 26, 0)), ((255, 138, 60), (42, 15, 0))][s['band']]
        f = font(R * 1.7); w = f.getlength(t) + R * 1.5; yy = y + R * 3.5; d.rounded_rectangle((W / 2 - w / 2, yy, W / 2 + w / 2, yy + R * 1.95), R * .6, fill=bg + (235,)); d.text((W / 2, yy + R * 1.08), t, font=f, fill=fg, anchor='mm')
    fy = top + (R * 13.2 if tall else R * 3.4)
    for q in ([] if tall and s['shout'] else s['feed']): # as on a phone: a shout clears the list
        f = font(R * 1.25); a, b = q['n'] + ('  ' if q['n'] else ''), q['t'].upper(); w = f.getlength(a) + f.getlength(b) + R; d.rounded_rectangle((W - m - w, fy, W - m, fy + R * 1.6), R * .4, fill=INK + (200,)); d.text((W - m - w + R * .5, fy + R * .88), a, font=f, fill=COL['gold'], anchor='lm'); d.text((W - m - R * .5, fy + R * .88), b, font=f, fill=COL['text'], anchor='rm'); fy += R * 1.8
    if s['up'] > .02:
        x, y, r = s['x'] * W, s['y'] * H, R * 2.7; d.arc((x - r, y - r, x + r, y + r), 0, 360, INK + (150,), int(R * .62)); d.arc((x - r, y - r, x + r, y + r), -90, -90 + 360 * min(1, s['up']), COL['up'], int(R * .62)); text(d, (x, y + r + R * .2), 'UPLOADING', R * 1.3, COL['up'])
    q = s['shout']
    if q:
        k = .55 + .45 * min(1, q['a'] / .1); y = H * (.39 if tall else .4); text(d, (W / 2, y), q['t'], R * 4.6 * k, COL[q['k']], 'mm'); text(d, (W / 2, y + R * 3.1), q['s'], R * 1.7 * k, COL['text'], 'mm')
    im.paste(L, (0, 0), L)
P = subprocess.Popen(['node', os.path.join(here, 'clip.mjs'), clip, str(W), str(H)], stdout=subprocess.PIPE)
E = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '30', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
n = 0
while True:
    line = P.stdout.readline()
    if not line: break
    if not line.startswith(b'{'): continue
    raw = P.stdout.read(W * H * 4); im = Image.frombuffer('RGBA', (W, H), raw, 'raw', 'RGBA', 0, 1).convert('RGB'); hud(im, json.loads(line)); E.stdin.write(im.tobytes()); n += 1
E.stdin.close(); E.wait(); print(out, n, 'frames')
