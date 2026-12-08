"""Tile stills: python3 -I stills.py <dir> <out.jpg> <cols> [tilew]  (sorted by time in the file name)"""
import os, re, sys
from PIL import Image, ImageDraw
d, out, cols = sys.argv[1], sys.argv[2], int(sys.argv[3])
tw = int(sys.argv[4]) if len(sys.argv) > 4 else 640
fs = sorted((f for f in os.listdir(d) if f.endswith('.png')), key=lambda f: float(re.findall(r'[\d.]+', f)[0].rstrip('.')))
th = tw * 9 // 16
rows = (len(fs) + cols - 1) // cols
sh = Image.new('RGB', (tw * cols, th * rows), (20, 20, 20))
dr = ImageDraw.Draw(sh)
for i, f in enumerate(fs):
    im = Image.open(os.path.join(d, f)).convert('RGB').resize((tw, th), Image.LANCZOS)
    x, y = (i % cols) * tw, (i // cols) * th
    sh.paste(im, (x, y))
    t = float(re.findall(r'[\d.]+', f)[0].rstrip('.'))
    dr.rectangle((x, y, x + 150, y + 16), fill=(0, 0, 0)); dr.text((x + 4, y + 2), f't{t:.2f} u{(t-0.0017)/0.375001:.1f}', fill=(255, 255, 0))
sh.save(out, quality=88)
print(out, sh.size, len(fs))
