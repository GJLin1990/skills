import sys
from PIL import Image
out=sys.argv[1]; cols=int(sys.argv[2]); files=sys.argv[3:]
ims=[Image.open(f).convert('RGB') for f in files]
w=960 if cols<=2 else 640; h=int(w*9/16)
rows=(len(ims)+cols-1)//cols
S=Image.new('RGB',(cols*w+(cols-1)*6,rows*h+(rows-1)*6),(40,40,40))
for i,im in enumerate(ims):
    S.paste(im.resize((w,h),Image.LANCZOS),((i%cols)*(w+6),(i//cols)*(h+6)))
S.save(out,quality=88)
