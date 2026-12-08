"""Paint out the mod-shop panel's key-hint row in recorded HUD layers (the panel behind it is one flat colour).

    python3 -I capture/hudpatch.py <seq_dir>

Each row of the band takes the panel colour found at its left margin, so the frames where the panel
is still fading in are handled too. Frames without the panel are left alone.
"""
import glob
import os
import sys

from PIL import Image

d = sys.argv[1]
X0, X1, Y0, Y1, REF = 1326, 1892, 102, 170, 1320     # the band, and a column of plain panel beside it
n = 0
for f in sorted(glob.glob(os.path.join(d, 'h_*.png'))):
    im = Image.open(f).convert('RGBA')
    px = im.load()
    if px[REF, 136][3] < 8:
        continue
    for y in range(Y0, Y1):
        c = px[REF, y]
        for x in range(X0, X1):
            px[x, y] = c
    im.save(f)
    n += 1
print(f'{n} frames patched in {d}')
