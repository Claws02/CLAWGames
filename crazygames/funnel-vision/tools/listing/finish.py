# python3 tools/listing/title.py SCENE.png OUT.png W H : shrinks a double-size cover to its final size
import sys
from PIL import Image, ImageEnhance
im = Image.open(sys.argv[1]).convert('RGB').resize((int(sys.argv[3]), int(sys.argv[4])), Image.LANCZOS)
ImageEnhance.Contrast(ImageEnhance.Brightness(im).enhance(1.05)).enhance(1.06).save(sys.argv[2])
