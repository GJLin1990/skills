"""Bring HUD layers recorded at 1280x720 up to the frame's 1920x1080 (Lanczos on premultiplied colour, light unsharp).

    python3 -I capture/hudup.py <seq_dir> [...]      rewrites h_*.png in place; layers already 1920 wide are left alone
"""
import glob
import os
import sys

from PIL import Image, ImageFilter


def up(im):
    im = im.convert('RGBa').resize((1920, 1080), Image.LANCZOS).convert('RGBA')
    return im.filter(ImageFilter.UnsharpMask(radius=1.4, percent=70, threshold=0))


if __name__ == '__main__':
    for d in sys.argv[1:]:
        n = 0
        for f in sorted(glob.glob(os.path.join(d, 'h_*.png'))):
            im = Image.open(f)
            if im.width >= 1920:
                continue
            up(im).save(f, compress_level=3)
            n += 1
        print(d, n, 'layers')
