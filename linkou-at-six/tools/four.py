# 把幾張截圖拼成一張：python tools/four.py out.jpg a b c d
import sys
from PIL import Image
n=sys.argv[2:]; w=900; m=[Image.open(f'shots/{i}.jpg') for i in n]; h=int(w*m[0].height/m[0].width); r=(len(n)+1)//2
c=Image.new('RGB',(w*2,h*r))
for i,e in enumerate(m): c.paste(e.resize((w,h)),((i%2)*w,(i//2)*h))
c.save(sys.argv[1],quality=90)
