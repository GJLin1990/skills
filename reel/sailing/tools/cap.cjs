// Plate capture. usage: node cap.cjs <shots.js> [--scout] [--only id,id] [--out dir] [--w 1920 --h 1080] [--part i/n]
// Each shot: {id, scene, ch, stage, pre?, p?:[x,z,ry]|null, sit?, frames, settle?, fov?, k0:{t:[x,y,z],yaw,pitch,dist}, k1:{...}, ease?, events?:[[frame,'js']]}
const {open,ROOT}=require('./gamelib.cjs');const path=require('path'),fs=require('fs');
const A=process.argv.slice(2);const opt=(n,d)=>{const i=A.indexOf('--'+n);return i>=0?A[i+1]:d;};const flag=n=>A.includes('--'+n);
const SHOTS=require(path.resolve(A[0]));
const scout=flag('scout');const only=opt('only',null);const W=+opt('w',scout?960:1920),H=+opt('h',scout?540:1080);
const OUT=path.resolve(opt('out',path.join(ROOT,scout?'shots/scoutp':'plates')));
const part=opt('part',null);
(async()=>{
  let list=SHOTS.filter(s=>!only||only.split(',').includes(s.id));
  if(part){const [i,n]=part.split('/').map(Number);list=list.filter((_,k)=>k%n===i);}
  const g=await open({w:W,h:H});const p=g.page;
  await p.addStyleTag({content:'.hud,#tip,#toast,#dlg,#ovl,#sheet,#veil,#stamp,#sail,#fade,#easy,#camui{display:none!important}'});
  for(const s of list){
    const t0=Date.now();
    const dir=scout?OUT:path.join(OUT,s.id);fs.mkdirSync(dir,{recursive:true});
    await p.evaluate(s=>{
      window.__pump=false;window.__camHook=null;window.__noFade=!!s.nofade;
      __ev(`S=fresh();S.ch=${s.ch};S.unlocked=10;S.stage='${s.stage}';S.flags=${JSON.stringify(s.flags||{})};CINE=null;try{loadScene('${s.scene}');}catch(e){console.error('load',e.message)}mode='play';ovlOpen=false;for(const m of markers)m.cond=()=>false;`);
      if(s.p===null)__ev('P.c.visible=false;P.x=999;P.z=999;');
      else if(s.p)__ev(`P.x=${s.p[0]};P.z=${s.p[1]};P.ry=${s.p[2]||0};P.c.visible=true;`);
      if(s.hide)__ev(`for(const n of npcs)if(${JSON.stringify(s.hide)}.includes(n.name)){n.c.visible=false;n.hidden=true;}`);if(s.pre)__ev(s.pre);
      const L=(a,b,t)=>a+(b-a)*t;const ez={lin:t=>t,io:t=>t*t*(3-2*t),out:t=>1-(1-t)**3,in:t=>t*t}[s.ease||'lin'];
      window.__f=0;window.__N=s.frames;
      window.__camHook=(cam)=>{const t=ez(Math.max(0,Math.min(1,window.__f/Math.max(1,window.__N-1))));const a=s.k0,b=s.k1||s.k0;
        const tx=L(a.t[0],b.t[0],t),ty=L(a.t[1],b.t[1],t),tz=L(a.t[2],b.t[2],t),yaw=L(a.yaw,b.yaw,t),pitch=L(a.pitch,b.pitch,t),dist=L(a.dist,b.dist,t);
        let tx0=tx,tz0=tz,yaw0=yaw;if(s.rel){const q=__ev('[P.x,P.z,VOY.h]');const c=Math.cos(q[2]),sn=Math.sin(q[2]);tx0=q[0]+c*tx+sn*tz;tz0=q[1]-sn*tx+c*tz;yaw0=yaw+q[2]+Math.PI/2;}
        const cp=Math.cos(pitch),sp=Math.sin(pitch);cam.position.set(tx0+Math.sin(yaw0)*dist*cp,ty+dist*sp,tz0+Math.cos(yaw0)*dist*cp);cam.lookAt(tx0,ty,tz0);if(s.far){cam.far=s.far;}
        const fov=L(a.fov||s.fov||48,b.fov||s.fov||48,t);if(Math.abs(cam.fov-fov)>1e-3){cam.fov=fov;cam.updateProjectionMatrix();}
        if(s.show)try{__ev('for(const n of npcs)if('+JSON.stringify(s.show)+'.includes(n.name)){n.c.visible=true;n.c.traverse(o=>{o.visible=true;});}');}catch(e){}
        if(!s.rel)try{__ev('CINE={x:'+(s.focus?s.focus[0]:tx)+',z:'+(s.focus?s.focus[1]:tz)+'}');}catch(e){}
      };
    },s);
    const settle=scout?12:(s.settle??40);
    for(let k=0;k<settle;k++)await p.evaluate(()=>window.__step(1000/60));
    const frames=scout?[0,s.frames-1]:Array.from({length:s.frames},(_,i)=>i);
    let cur=0;
    for(const f of frames){
      // advance the sim frame by frame so animation stays continuous (scout mode skips ahead in sim too)
      if(scout){ await p.evaluate(f=>{window.__f=f;for(let k=0;k<10;k++)window.__step(1000/60);},f); }
      else while(cur<=f){
        await p.evaluate(([cur,ev])=>{window.__f=cur;for(const e of ev)if(e[0]===cur)__ev(e[1]);window.__step(1000/60);},[cur,(s.events||[])]);
        cur++;
      }
      const file=scout?path.join(dir,`${s.id}_${String(f).padStart(4,'0')}.jpg`):path.join(dir,`${String(f).padStart(4,'0')}.jpg`);
      await p.screenshot({path:file,type:'jpeg',quality:scout?80:90});
    }
    console.log(s.id,'frames',frames.length,((Date.now()-t0)/1000).toFixed(1)+'s');
  }
  await g.close();})().catch(e=>{console.error(e);process.exit(1);});
