# python3 tools/listing/title.py SCENE.png OUT.png W H land|tall|square
# Shrinks the scene to size, lifts its color a little and writes the title, the only text allowed on a cover.
import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageEnhance, ImageFilter
src, out, W, H, shape = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
font = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'fonts', 'BebasNeue-Regular.woff2')
im = Image.open(src).convert('RGB').resize((W, H), Image.LANCZOS)
im = ImageEnhance.Contrast(ImageEnhance.Color(im).enhance(1.28)).enhance(1.08); im = ImageEnhance.Brightness(im).enhance(1.06)
lines = [('FUNNEL', '#ffffff'), ('VISION', '#ffd23f')]
def fit(text, width):
    s = 10
    while ImageFont.truetype(font, s + 2).getlength(text) < width: s += 2
    return ImageFont.truetype(font, s)
def write(im, spots):
    sh = Image.new('L', im.size, 0); d = ImageDraw.Draw(sh)
    for t, c, f, x, y in spots: d.text((x, y), t, font=f, fill=255, stroke_width=f.size // 14, anchor='ls')
    soft = sh.filter(ImageFilter.GaussianBlur(H / 40)).point(lambda v: int(v * .55)); im.paste((16, 14, 20), (0, 0), soft)
    d = ImageDraw.Draw(im)
    for t, c, f, x, y in spots:
        k = f.size // 16
        for i in range(k, 0, -1): d.text((x, y + i), t, font=f, fill='#1a1620', stroke_width=f.size // 24, stroke_fill='#1a1620', anchor='ls')
        d.text((x, y), t, font=f, fill=c, stroke_width=f.size // 24, stroke_fill='#1a1620', anchor='ls')
if shape == 'land':
    w = W * .41; f = fit('FUNNEL', w); x = W * .555; y = H * .945; g = fit('VISION', f.getlength('FUNNEL')); write(im, [('FUNNEL', '#ffffff', f, x, y - g.size * .78), ('VISION', '#ffd23f', g, x, y)])
else:
    f = fit('FUNNEL VISION', W * .9); x = W * .05; y = H * (.95 if shape == 'square' else .955); write(im, [('FUNNEL', '#ffffff', f, x, y), ('VISION', '#ffd23f', f, x + f.getlength('FUNNEL '), y)])
im.save(out)
