"""Reference composites: canvas + HUD stretched to the frame, with a labelled grid in frame pixels.
   python3 -I comp.py <seq_root> <out.jpg> <cols> name:frame ..."""
import sys, os
from PIL import Image, ImageDraw, ImageFont
root, out, cols = sys.argv[1], sys.argv[2], int(sys.argv[3])
specs = sys.argv[4:]
TW, TH = 960, 540
rows = (len(specs) + cols - 1) // cols
sheet = Image.new('RGB', (cols * TW, rows * TH), (0, 0, 0))
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
except Exception: font = ImageFont.load_default()
for i, sp in enumerate(specs):
    name, f = sp.split(':'); f = int(f)
    c = Image.open(os.path.join(root, name, 'c_%05d.jpg' % f)).convert('RGBA').resize((1920, 1080))
    hp = os.path.join(root, name, 'h_%05d.png' % f)
    if os.path.exists(hp):
        h = Image.open(hp).convert('RGBA').resize((1920, 1080), Image.BILINEAR)
        c = Image.alpha_composite(c, h)
    c = c.convert('RGB').resize((TW, TH), Image.LANCZOS)
    d = ImageDraw.Draw(c)
    for x in range(0, 1920, 120):
        d.line([(x / 2, 0), (x / 2, TH)], fill=(255, 255, 0) if x % 480 == 0 else (255, 255, 255), width=1)
        d.text((x / 2 + 2, 2), str(x), fill=(255, 255, 0), font=font)
    for y in range(0, 1080, 120):
        d.line([(0, y / 2), (TW, y / 2)], fill=(255, 255, 0) if y % 480 == 0 else (255, 255, 255), width=1)
        d.text((2, y / 2 + 2), str(y), fill=(255, 255, 0), font=font)
    d.text((TW - 150, TH - 18), sp, fill=(0, 255, 255), font=font)
    sheet.paste(c, ((i % cols) * TW, (i // cols) * TH))
sheet.save(out, quality=88)
