# 路人貼圖轉成小檔（需要 Pillow）：python3 tools/webp.py [名字...]
import sys, glob, os; from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'people')
for f in sorted(glob.glob(D + '/*.png')):
    n = os.path.basename(f)
    if len(sys.argv) > 1 and n.split('.')[0] not in sys.argv[1:]: continue
    Image.open(f).save(f[:-4] + '.webp', quality=86 if '.c.' in n else 88, method=4); os.remove(f)
