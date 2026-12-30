# 真實林口 -> 遊戲世界檔。輸入：fetch_overture.py 抓下的 parquet；地形：AWS Terrain Tiles。輸出：assets/world.json
import sys,json,math,base64,random,urllib.request,concurrent.futures as cf,io,re
import numpy as np, shapely, pyarrow.parquet as pq
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import transform,unary_union
from shapely.strtree import STRtree
from PIL import Image,ImageDraw,ImageFilter
SRC,OUT=sys.argv[1],sys.argv[2]
W,S,E,N=121.356,25.058,121.3925,25.0855
LO,LA=121.3735,25.0725; KX=111320*math.cos(math.radians(LA)); KZ=110790
P=lambda lo,la:((lo-LO)*KX,-(la-LA)*KZ)
X0,Z1=P(W,S); X1,Z0=P(E,N); RECT=box(X0,Z0,X1,Z1)
def proj(g): return transform(lambda x,y,z=None:((np.asarray(x)-LO)*KX,-(np.asarray(y)-LA)*KZ),g)
def rows(n):
    o=[]
    for r in pq.read_table(f'{SRC}/{n}.parquet').to_pylist():
        b=r['bbox']
        if b['xmin']<E and b['xmax']>W and b['ymin']<N and b['ymax']>S: r['g']=proj(shapely.from_wkb(r['geometry'])); o.append(r)
    return o
nm=lambda r:((r.get('names') or {}).get('primary') or '')
# ---------- terrain ----------
def tiles(Z,w,s,e,n):
    f=lambda lo,la:((lo+180)/360*2**Z,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*2**Z)
    x0,y0=map(int,f(w,n)); x1,y1=map(int,f(e,s)); A=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256))
    def g(t): x,y=t; return x,y,np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png',timeout=40).read())).convert('RGB')).astype(float)
    with cf.ThreadPoolExecutor(8) as ex:
        for x,y,a in ex.map(g,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]): A[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    def at(x,z):
        lo=np.asarray(x)/KX+LO; la=LA-np.asarray(z)/KZ
        px=((lo+180)/360*2**Z-x0)*256-.5; py=((1-np.arcsinh(np.tan(np.radians(la)))/math.pi)/2*2**Z-y0)*256-.5
        i=np.clip(px.astype(int),0,A.shape[1]-2); j=np.clip(py.astype(int),0,A.shape[0]-2); u=px-i; v=py-j
        return (A[j,i]*(1-u)+A[j,i+1]*u)*(1-v)+(A[j+1,i]*(1-u)+A[j+1,i+1]*u)*v
    return A,at
def clean(A):
    A=np.where((A<-30),0,A); B=A
    for _ in range(2): B=np.median(np.stack([np.roll(np.roll(B,i,0),j,1) for i in(-1,0,1) for j in(-1,0,1)]),0)
    return np.where(abs(A-B)>25,B,A)
def gauss(A,s):
    r=int(s*3)+1; k=np.exp(-np.arange(-r,r+1)**2/(2*s*s)); k/=k.sum()
    for ax in(0,1): A=np.apply_along_axis(lambda m:np.convolve(np.pad(m,r,mode='edge'),k,'valid'),ax,A)
    return A
STEP=16; M=320
A,at=tiles(14,W-.02,S-.02,E+.02,N+.02); A[:]=clean(A)
nx=int((X1-X0+2*M)/STEP)+1; nz=int((Z1-Z0+2*M)/STEP)+1; HX,HZ=X0-M,Z0-M
gx,gz=np.meshgrid(HX+np.arange(nx)*STEP,HZ+np.arange(nz)*STEP); H=gauss(at(gx,gz),2.6)
def hat(x,z):
    u=(x-HX)/STEP; v=(z-HZ)/STEP; i=int(min(max(u,0),nx-2)); j=int(min(max(v,0),nz-2)); u-=i; v-=j
    return (H[j,i]*(1-u)+H[j,i+1]*u)*(1-v)+(H[j+1,i]*(1-u)+H[j+1,i+1]*u)*v
A2,at2=tiles(12,121.27,24.97,121.50,25.20); A2[:]=clean(A2); FS=160; fnx,fnz=132,128; FX,FZ=-10400,-11200
fx,fz=np.meshgrid(FX+np.arange(fnx)*FS,FZ+np.arange(fnz)*FS); HF=np.maximum(gauss(at2(fx,fz),.7),0)
b64=lambda a:base64.b64encode(np.asarray(a).tobytes()).decode()
def delta(A,q): I=np.round(A*q).astype(int); D=I.copy(); D[:,1:]=I[:,1:]-I[:,:-1]; D[1:,0]=I[1:,0]-I[:-1,0]; return b64(np.clip(D,-32767,32767).astype('<i2'))
# ---------- varint packing ----------
class Pk:
    def __init__(s): s.b=bytearray()
    def u(s,v):
        v=int(v)
        while v>127: s.b.append(v&127|128); v>>=7
        s.b.append(v)
    def i(s,v): v=int(round(v)); s.u((v<<1)^(v>>63))
    def line(s,pts,q=5):
        s.u(len(pts)); a=b=0
        for x,z in pts: x,z=round(x*q),round(z*q); s.i(x-a); s.i(z-b); a,b=x,z
    def out(s): return base64.b64encode(bytes(s.b)).decode()
polys=lambda g:[p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon' and p.area>4]
lines=lambda g:[p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='LineString' and p.length>1]
# ---------- areas ----------
KIND={'park':1,'village_green':1,'grass':1,'garden':1,'playground':6,'flowerbed':1,'recreation_ground':1,'pitch':3,'track':4,'school':5,'kindergarten':5,'plaza':6,'pedestrian':6,'hospital':6,'retail':6,'commercial':6,'construction':7,'brownfield':7,'greenfield':7,'allotments':1,'grassland':1,'wood':2,'industrial':8,'residential':9}
areas=[]; LU=rows('land_use')+rows('land')
for r in LU:
    k=KIND.get(r['class'])
    if not k: continue
    for p in polys(r['g'].intersection(RECT).simplify(1.0)):
        if p.area>60: areas.append((k,p,nm(r),r['class']))
for r in rows('water'):
    if r['class'] in('pond','lake','basin','water','swimming_pool'):
        for p in polys(r['g'].intersection(RECT).simplify(1.0)): areas.append((10,p,nm(r),'water'))
areas.sort(key=lambda a:-a[1].area)
pick=lambda rx:unary_union([a[1] for a in areas if re.search(rx,a[2])] or [Polygon()])
zone={'outlet':pick('OUTLET PARK 林口$'),'outlet2':pick('OUTLET PARK 林口二館'),'hospital':pick('林口長庚紀念醫院$'),'sport':pick('林口運動公園$|林口社區運動公園'),'rotary':pick('林口扶輪公園'),'lohas':pick('林口樂活公園')}
indu=unary_union([a[1] for a in areas if a[0]==8] or [Polygon()]); school=unary_union([a[1] for a in areas if a[0]==5])
# ---------- buildings ----------
rnd=random.Random(1800); BL=[]
seg=rows('segment'); OLD=P(121.3915,25.0775)
def floors(r,g,c):
    a=g.area; k=r['class']; o=math.dist(c,OLD)<560
    if r['num_floors']: return min(int(r['num_floors']),32)
    if k in('roof','shelter','garage','shed','carport'): return 1
    if k=='apartments': return rnd.choice([12,14,15,15,17,19,21,24]) if a>260 and not o else rnd.choice([5,6,7,7])
    if k in('school','kindergarten','university','college'): return rnd.choice([3,4,4])
    if k=='hospital': return rnd.choice([8,9,10])
    if k in('industrial','warehouse','factory'): return rnd.choice([2,3,3,4])
    if k in('retail','supermarket'): return rnd.choice([2,3])
    if k in('commercial','office'): return rnd.choice([7,9,12])
    if k in('house','detached','terrace'): return rnd.choice([3,4,4,5])
    if indu.contains(Point(c)): return rnd.choice([2,3,4,5])
    if school.contains(Point(c)): return rnd.choice([3,4,5])
    if o: return rnd.choice([2,3,3,4,4,5])
    if a<140: return rnd.choice([3,4,4,5])
    if a<360: return rnd.choice([4,5,5,7])
    if a<900: return rnd.choice([7,12,14,15,18])
    return rnd.choice([12,14,15,16,20,22])
def kind(r,g,c,f):
    k=r['class']; n=nm(r)
    if k in('temple','shrine'): return 6
    if k in('roof','shelter','carport'): return 7
    if k=='hospital' or (not zone['hospital'].is_empty and zone['hospital'].buffer(5).contains(Point(c)) and g.area>200): return 5
    if k=='library': return 10
    if zone['outlet'].buffer(3).contains(Point(c)) or zone['outlet2'].buffer(3).contains(Point(c)): return 11
    if k in('school','kindergarten','university','college') or school.contains(Point(c)): return 2
    if k in('industrial','warehouse','factory') or indu.contains(Point(c)): return 3
    if k in('retail','commercial','supermarket'): return 4
    if k=='office': return 8
    return 1 if f>=9 else 0
for r in rows('building'):
    for p in polys(r['g']):
        if p.area<14 or not RECT.contains(p.centroid): continue
        p=shapely.geometry.polygon.orient(p.simplify(.45),1); c=(p.centroid.x,p.centroid.y); f=floors(r,p,c); k=kind(r,p,c,f); h=r['height'] or {5:4.0,3:4.6,4:4.4,11:6.0,2:3.7}.get(k,3.25)*f+(1.0 if k!=7 else 2.6)
        if k==11: f=3; h=19
        if k==10: f=2; h=10.5
        BL.append([k,min(h,112),f,p,nm(r)])
print('buildings',len(BL)); [print('  landmark',b[0],b[4],int(b[3].area),int(b[3].centroid.x),int(b[3].centroid.y)) for b in BL if b[0] in(10,11,6) or (b[0]==5 and b[3].area>1500)]
# ---------- roads ----------
WID={'motorway':13,'trunk':14,'primary':16,'secondary':15,'tertiary':12,'residential':7.5,'unclassified':8.5,'living_street':6,'service':5,'pedestrian':5,'unknown':5,'footway':2.4,'path':1.8,'steps':2.2,'cycleway':2.6,'track':3}
CL=['motorway','secondary','tertiary','residential','service','footway','rail']; ROADS=[]; names=[]
def cut(g,rules):
    # 依資料標註把一段路切成「橋／隧道／平面」
    ev=[0.,1.]; 
    for x in rules or []:
        b=x.get('between'); ev+=b if b else []
    ev=sorted(set(ev)); out=[]
    for a,b in zip(ev,ev[1:]):
        if b-a<1e-6: continue
        fl=set(); m=(a+b)/2
        for x in rules or []:
            q=x.get('between') or [0,1]
            if q[0]<=m<=q[1]: fl|=set(x['values'])
        out.append((shapely.ops.substring(g,a,b,normalized=True),fl))
    return out
for r in seg:
    sub,k=r['subtype'],r['class']
    if sub not in('road','rail') or (sub=='rail' and k!='subway'): continue
    if r['subclass'] in('sidewalk','crosswalk','cycle_crossing','parking_aisle'): continue
    if sub=='rail': c=6; w=9.5
    else: c={'motorway':0,'trunk':1,'primary':1,'secondary':1,'tertiary':2,'residential':3,'unclassified':3,'living_street':3}.get(k,5 if k in('footway','path','steps','cycleway','track','pedestrian') else 4); w=WID.get(k,5)
    one=any(a.get('access_type')=='denied' and (a.get('when') or {}).get('heading')=='backward' for a in (r['access_restrictions'] or []))
    if one and c in(1,2): w*=.72
    if r['subclass']=='link': w=6.5
    if r['subclass']=='alley': w=4
    for g,fl in cut(r['g'],r['road_flags'] if sub=='road' else r['rail_flags']):
        if 'is_tunnel' in fl or 'is_under_construction' in fl: continue
        br=1 if 'is_bridge' in fl else 0
        for l in lines(g.intersection(RECT.buffer(260 if br or c==0 else 0)).simplify(.3 if not br else .8)):
            n=nm(r); 
            if n and n not in names: names.append(n)
            ROADS.append([c,w,br,int(one),names.index(n)+1 if n else 0,l])
print('roads',len(ROADS),'bridges',sum(r[2] for r in ROADS))
ends={}
for r in ROADS:
    if not r[2]:
        for p in(r[5].coords[0],r[5].coords[-1]): ends.setdefault((round(p[0]),round(p[1])),[]).append(r[0])
def elevate(l,c):
    # 高架橋面高度：平順的地面高＋橋高，兩端若接平面道路就漸降
    L=l.length; n=max(2,int(L/14)+1); pts=[l.interpolate(i/(n-1),normalized=True) for i in range(n)]
    base=[]; 
    for i in range(n): w=[hat(pts[j].x,pts[j].y) for j in range(max(0,i-14),min(n,i+15))]; base.append(max(sum(w)/len(w),hat(pts[i].x,pts[i].y)-2))
    up=11.5 if c==6 else (13 if c==0 else 6.5); a=(round(pts[0].x),round(pts[0].y)) in ends; b=(round(pts[-1].x),round(pts[-1].y)) in ends; o=[]
    for i,p in enumerate(pts):
        d=i/(n-1)*L; k=1
        if a: k=min(k,d/130)
        if b: k=min(k,(L-d)/130)
        k=max(0,min(1,k)); k=k*k*(3-2*k); o.append((p.x,p.y,base[i]+up*k+.15))
    return o
# ---------- pack ----------
pk=Pk(); pk.u(len(BL))
for k,h,f,p,n in BL: pk.u(k); pk.u(h*10); pk.u(f); pk.line(list(p.exterior.coords)[:-1])
rk=Pk(); rk.u(len(ROADS))
for c,w,br,one,n,l in ROADS:
    rk.u(c); rk.u(w*10); rk.u(br); rk.u(one); rk.u(n)
    if br: q=elevate(l,c); rk.line([(x,z) for x,z,_ in q]); [rk.u(y*10) for _,_,y in q]
    else: rk.line(list(l.coords))
ak=Pk(); ak.u(len(areas))
for k,p,n,_ in areas: ak.u(k); ak.line(list(p.exterior.coords)[:-1],2)
inf=rows('infrastructure'); ptn=lambda cls:[(r['g'].centroid.x,r['g'].centroid.y) for r in inf if r['class'] in cls and RECT.contains(r['g'].centroid)]
tk=Pk(); T=[]
for r in rows('land'):
    if r['class']=='tree': T.append((r['g'].x,r['g'].y))
    if r['class']=='tree_row' and r['g'].geom_type=='LineString':
        d=0
        while d<r['g'].length: q=r['g'].interpolate(d); T.append((q.x,q.y)); d+=8
tk.line([t for t in T if RECT.contains(Point(t))],2)
sk=Pk(); sk.line(ptn(['traffic_signals']),2); bk=Pk(); bk.line(ptn(['bus_stop']),2)
cen=lambda g:[round(g.centroid.x),round(g.centroid.y)]
lib=next(b for b in BL if b[0]==10)
world=dict(rect=[round(X0,1),round(Z0,1),round(X1,1),round(Z1,1)],hm=dict(x=HX,z=HZ,nx=nx,nz=nz,step=STEP,q=20,d=delta(H,20)),far=dict(x=FX,z=FZ,nx=fnx,nz=fnz,step=FS,q=4,d=delta(HF,4)),
  b=pk.out(),r=rk.out(),a=ak.out(),trees=tk.out(),signals=sk.out(),bus=bk.out(),names=names,
  lm={k:cen(v) for k,v in zone.items() if not v.is_empty}|{'library':cen(lib[3]),'temple':cen(max((b for b in BL if b[0]==6),key=lambda b:b[3].area)[3]),'station':[round(v) for v in P(121.36125,25.0659)]},
  credit='© OpenStreetMap contributors · Overture Maps Foundation · Zhang et al. (East Asian buildings) · Terrain: Mapzen/AWS Terrain Tiles')
json.dump(world,open(OUT,'w'),ensure_ascii=False,separators=(',',':')); import os; print('size KB',os.path.getsize(OUT)//1024,world['lm'],world['rect'],'H',H.min(),H.max(),'far',HF.max())
# ---------- preview ----------
K=.5; im=Image.new('RGB',(int((X1-X0)*K),int((Z1-Z0)*K)),(196,190,176)); d=ImageDraw.Draw(im); q=lambda c:[((x-X0)*K,(z-Z0)*K) for x,z,*_ in c]
COL={1:(140,176,110),2:(70,110,70),3:(180,120,90),4:(190,90,70),5:(214,204,170),6:(220,210,200),7:(190,170,140),8:(180,180,190),9:(206,200,190),10:(90,140,180)}
for k,p,*_ in areas: d.polygon(q(p.exterior.coords),fill=COL[k])
for c,w,br,one,n,l in ROADS: d.line(q(l.coords),fill=(70,70,76) if not br else ((200,120,40) if c!=6 else (150,60,150)),width=max(1,int(w*K)))
BC={0:(150,130,120),1:(110,110,150),2:(170,150,90),3:(130,130,130),5:(200,90,90),10:(20,150,220),11:(230,120,20),6:(220,40,40)}
for k,h,f,p,n in BL: d.polygon(q(p.exterior.coords),fill=BC.get(k,(120,120,120)))
im.save(OUT.replace('.json','-preview.png'))
