# contact sheet of recorded gameplay frames: composite canvas + HUD layers, tile a few indices
import sys, json, os
from PIL import Image
d, out, cols = sys.argv[1], sys.argv[2], int(sys.argv[3])
idx = [int(x) for x in sys.argv[4:]]
if not idx:
    n = len([f for f in os.listdir(d) if f.startswith('c_')])
    idx = [round(i * (n - 1) / (cols * 3 - 1)) for i in range(cols * 3)]
tiles = []
for i in idx:
    c = Image.open(f'{d}/c_{i:05d}.jpg').convert('RGB')
    hp = f'{d}/h_{i:05d}.png'
    if os.path.exists(hp):
        h = Image.open(hp).convert('RGBA')
        if h.size != c.size: h = h.resize(c.size)
        c.paste(h, (0, 0), h)
    tiles.append(c.resize((640, 360)))
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new('RGB', (cols * 640, rows * 360), '#222')
for k, t in enumerate(tiles):
    sheet.paste(t, ((k % cols) * 640, (k // cols) * 360))
sheet.save(out, quality=85)
print(out, sheet.size, idx)
