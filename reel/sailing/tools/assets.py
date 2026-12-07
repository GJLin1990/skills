# Assemble the film's assets from the capture folders (run with python3 -I).
import os,sys,shutil,glob,json
from PIL import Image
SRC=sys.argv[1];DST=sys.argv[2]
os.makedirs(DST,exist_ok=True)
# plates: move whole folders (alpha pass: only the solved PNGs)
os.makedirs(f'{DST}/plates',exist_ok=True)
man={}
for d in sorted(os.listdir(f'{SRC}/plates')):
    s=f'{SRC}/plates/{d}';t=f'{DST}/plates/{d}';os.makedirs(t,exist_ok=True)
    ext='png' if d.endswith('_a') else 'jpg';n=0
    for f in sorted(glob.glob(f'{s}/*.{ext}')):
        tf=f'{t}/{os.path.basename(f)}'
        if not os.path.exists(tf):shutil.copy2(f,tf)
        n+=1
    man[d]={'n':n,'ext':ext}
json.dump(man,open(f'{DST}/plates/manifest.json','w'),indent=1)
# cutouts: cap height
os.makedirs(f'{DST}/cut',exist_ok=True);cm={}
for f in sorted(glob.glob(f'{SRC}/cut/*.png')):
    im=Image.open(f);k=os.path.basename(f)[:-4];big=k.startswith('me') or k.startswith('robin')
    mh=1100 if big else 820
    if im.height>mh:im=im.resize((round(im.width*mh/im.height),mh),Image.LANCZOS)
    im.save(f'{DST}/cut/{k}.png',optimize=True);cm[k]=[im.width,im.height]
json.dump(cm,open(f'{DST}/cut/manifest.json','w'))
# art
ART='c_count c_scale c_note r_menu i_rcA r_orderlog y_complaint y_cctv y_post q_group i_letter s_cranes v_req v_book1 v_book2 v_book3 v_book4 k_seat p10_gf i_robin6 x_photo x_ferry i_letter7 i_chop n_wang n_lin n_zhao x8_box i_paint9 i_badge9 i_poster9 i_flower9 p10_gb x10_jig i_dolls10 s_receipt s_photo i_card i_bookmark s_robin6 s_chop s_grp8 s_paint9 s_dolls10 i_jig10 i_grp8'.split()
os.makedirs(f'{DST}/art',exist_ok=True)
for k in ART:
    im=Image.open(f'{SRC}/gamex/art/{k}.jpg').convert('RGB').resize((1200,900),Image.LANCZOS);im.save(f'{DST}/art/{k}.jpg',quality=90)
# ui + logo
os.makedirs(f'{DST}/ui',exist_ok=True)
for f in glob.glob(f'{SRC}/ui/job*.png')+[f'{SRC}/ui/brand.png',f'{SRC}/ui/jobs.json']:shutil.copy2(f,f'{DST}/ui/')
os.makedirs(f'{DST}/logo',exist_ok=True)
for f in glob.glob(f'{SRC}/logo/*.svg'):
    s=open(f).read()
    if '_bold_' in f:
        col='#2F3B52' if '_ink' in f else '#FFFAFC'
        s=s.replace(f'<path fill="{col}" fill-rule="evenodd"',f'<path fill="{col}" fill-rule="evenodd" stroke="{col}" stroke-width="7" stroke-linejoin="round"')
    open(f'{DST}/logo/{os.path.basename(f)}','w').write(s)
print('plates',len(man),'cut',len(cm),'art',len(ART))
