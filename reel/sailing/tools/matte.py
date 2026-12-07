import sys,os,glob
import numpy as np
from PIL import Image
out=sys.argv[1];NOCROP='--nocrop' in sys.argv
for fk in sorted(glob.glob(os.path.join(out,'_raw','*_k.png'))):
    fw=fk[:-6]+'_w.png';name=os.path.basename(fk)[:-6]
    K=np.asarray(Image.open(fk).convert('RGB')).astype(np.float32)/255
    Wt=np.asarray(Image.open(fw).convert('RGB')).astype(np.float32)/255
    bk=K[2,2];bw=Wt[2,2]                      # graded background values
    den=np.maximum(bw-bk,1e-3)
    a=1-((Wt-K)/den).mean(axis=2);a=np.clip(a,0,1)
    fg=(K-(1-a[...,None])*bk)                 # premultiplied foreground
    rgb=np.where(a[...,None]>1e-3,fg/np.maximum(a[...,None],1e-3),0);rgb=np.clip(rgb,0,1)
    im=np.dstack([rgb,a]);im=(im*255+0.5).astype(np.uint8)
    I=Image.fromarray(im,'RGBA');bb=I.getchannel('A').point(lambda v:255 if v>6 else 0).getbbox()
    if bb and not NOCROP:
        pad=12;bb=(max(0,bb[0]-pad),max(0,bb[1]-pad),min(I.width,bb[2]+pad),min(I.height,bb[3]+pad));I=I.crop(bb)
    I.save(os.path.join(out,name+'.png'))
    if not NOCROP:print(name,I.size)
