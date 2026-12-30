import sys
from PIL import Image
a=sys.argv[2:]; W,H=900,506; im=Image.new('RGB',(W*2,H*((len(a)+1)//2)))
for i,n in enumerate(a): q=Image.open(f'shots/{n}.jpg'); q.thumbnail((W,H)); im.paste(q,((i%2)*W,(i//2)*H))
im.save('shots/'+sys.argv[1],quality=87)
