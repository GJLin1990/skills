"""Turn captured transparent cut-outs into die-cut stickers: white border, soft shadow, cropped.

    python3 -I capture/stickers.py <src_dir> <out_dir> <border_px> name[=out] ...

Writes <out_dir>/<out>.png and merges anchors into <out_dir>/meta.json:
  w, h      sticker size
  ax, ay    where the subject stands (centre of its feet / bottom of its body)
  head      [cx, cy, r] of the head (figures only; the widest row in the upper part)
"""
import json
import os
import sys

from PIL import Image, ImageChops, ImageFilter

src_dir, out_dir, border = sys.argv[1], sys.argv[2], int(sys.argv[3])
names = sys.argv[4:]
os.makedirs(out_dir, exist_ok=True)
meta_path = os.path.join(out_dir, 'meta.json')
meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
PAD = border + 46
INK = (59, 49, 66)

for spec in names:
    name, _, out = spec.partition('=')
    out = out or name
    im = Image.open(os.path.join(src_dir, name + '.png')).convert('RGBA')
    a = im.getchannel('A')
    solid = a.point(lambda v: 255 if v >= 150 else 0)      # the body, without the soft ground shadow
    box = solid.getbbox()
    box = (max(0, box[0] - PAD), max(0, box[1] - PAD), min(im.width, box[2] + PAD), min(im.height, box[3] + PAD))
    im, a, solid = im.crop(box), a.crop(box), solid.crop(box)
    # the ground shadow is dropped: alpha survives only next to the body
    a = ImageChops.multiply(a, solid.filter(ImageFilter.MaxFilter(5)))
    im.putalpha(a)
    # die-cut border: a round dilation of the body
    ring = solid.filter(ImageFilter.GaussianBlur(border * 0.62)).point(lambda v: 255 if v > 10 else 0)
    ring = ring.filter(ImageFilter.GaussianBlur(1.3))
    sh = Image.new('L', im.size, 0)
    sh.paste(ring, (0, int(border * 0.9)))
    sh = sh.filter(ImageFilter.GaussianBlur(border * 1.2)).point(lambda v: int(v * 0.30))
    res = Image.new('RGBA', im.size, (0, 0, 0, 0))
    res.paste(Image.new('RGBA', im.size, INK + (255,)), (0, 0), sh)
    res.paste(Image.new('RGBA', im.size, (255, 255, 255, 255)), (0, 0), ring)
    res.alpha_composite(im)
    res.save(os.path.join(out_dir, out + '.png'), optimize=True)
    sb = solid.getbbox()
    m = {'w': res.width, 'h': res.height, 'ax': round((sb[0] + sb[2]) / 2), 'ay': sb[3], 'top': sb[1]}
    # head: widest row within the top 45 % of the body
    hgt = sb[3] - sb[1]
    best = (0, 0, 0)
    px = solid.load()
    for y in range(sb[1], sb[1] + int(hgt * 0.45), 3):
        xs = [x for x in range(sb[0], sb[2], 2) if px[x, y]]
        if xs and xs[-1] - xs[0] > best[0]:
            best = (xs[-1] - xs[0], (xs[0] + xs[-1]) / 2, y)
    m['head'] = [round(best[1]), round(best[2]), round(best[0] / 2)]
    meta[out] = m
    print(out, m)

json.dump(meta, open(meta_path, 'w'), indent=0, sort_keys=True)
