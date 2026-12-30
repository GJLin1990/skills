# 從 Overture Maps 公開資料抓林口範圍（只讀需要的區塊）。用法：python fetch_overture.py theme=buildings/type=building 24 輸出資料夾
import sys,json,time,urllib.request,ssl,concurrent.futures as cf,re,io
import pyarrow.parquet as pq, pyarrow as pa, pyarrow.compute as pc
B='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
W,S,E,N=121.335,25.045,121.405,25.100
def req(u,h={}):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=h),timeout=60)
        except Exception as e:
            err=e; time.sleep(1+k*2)
    raise err
class R(io.RawIOBase):
    def __init__(s,u,n): s.u,s.n,s.p=u,n,0
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.p
    def seek(s,o,w=0): s.p=o if w==0 else (s.p+o if w==1 else s.n+o); return s.p
    def read(s,k=-1):
        if k<0: k=s.n-s.p
        if k==0: return b''
        
        for a in range(6):
            try: d=req(s.u,{'Range':f'bytes={s.p}-{min(s.n,s.p+k)-1}'}).read(); break
            except Exception as e:
                if a==5: raise
                time.sleep(1+a)
        s.p+=len(d); return d
    def readinto(s,b): d=s.read(len(b)); b[:len(d)]=d; return len(d)
def files(p):
    x=req(f'{B}?list-type=2&max-keys=1000&prefix=release/2026-12-16.0/{p}/').read().decode()
    return [(k,int(n)) for k,n in re.findall(r'<Key>([^<]*)</Key>.*?<Size>(\d+)</Size>',x)]
def scan(f):
    pf=pq.ParquetFile(R(B+f[0],f[1])); md=pf.metadata; ix={md.schema.column(i).path:i for i in range(md.num_columns)}; hit=[]
    for g in range(md.num_row_groups):
        rg=md.row_group(g); s=lambda c:rg.column(ix['bbox.'+c]).statistics
        if s('xmin').min<=E and s('xmax').max>=W and s('ymin').min<=N and s('ymax').max>=S: hit.append(g)
    if not hit: return None
    out=[]
    for g in hit:
        t=pf.read_row_group(g); b=t['bbox'].combine_chunks()
        m=pc.and_(pc.and_(pc.less_equal(b.field('xmin'),E),pc.greater_equal(b.field('xmax'),W)),pc.and_(pc.less_equal(b.field('ymin'),N),pc.greater_equal(b.field('ymax'),S)))
        out.append(t.filter(m))
    return pa.concat_tables(out)
OUT=sys.argv[3]; typ=sys.argv[1]; t0=time.time(); fs=files(typ); part=int(sys.argv[4]) if len(sys.argv)>4 else None; fs=fs if part is None else fs[part::4]
with cf.ThreadPoolExecutor(int(sys.argv[2])) as ex: r=[x for x in ex.map(scan,fs) if x is not None and x.num_rows]
if not r: print('no rows',part); sys.exit()
t=pa.concat_tables(r,promote_options='permissive'); n=typ.split('type=')[-1]+('' if part is None else str(part))
pq.write_table(t,f'{OUT}/{n}.parquet'); print(n,len(fs),'files',t.num_rows,'rows',round(time.time()-t0),'s')
