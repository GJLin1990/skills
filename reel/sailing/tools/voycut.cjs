// Alpha pass for a sailing shot: same sim + camera as the plate, everything but the boat hidden,
// rendered on black and on white through the game's grade (no DOF/vignette/grain). matte.py solves alpha.
// usage: node tools/voycut.cjs <shots.js> <id> <outdir> [frames]
const {open,ROOT}=require('./gamelib.cjs');const path=require('path'),fs=require('fs');
const {execFileSync}=require('child_process');
const SHOTS=require(path.resolve(process.argv[2]));const s=SHOTS.find(x=>x.id===process.argv[3]);const OUT=path.resolve(process.argv[4]);
const NF=+(process.argv[5]||s.frames);
(async()=>{const g=await open({w:1920,h:1080});const p=g.page;fs.mkdirSync(OUT+'/_raw',{recursive:true});
  await p.addStyleTag({content:'.hud,#tip,#toast,#dlg,#ovl,#sheet,#veil,#stamp,#sail,#fade,#easy,#camui{display:none!important}'});
  await p.evaluate(s=>{
    window.__pump=false;window.__camHook=null;
    __ev(`S=fresh();S.ch=${s.ch};S.unlocked=10;S.stage='${s.stage}';CINE=null;try{loadScene('${s.scene}');}catch(e){}mode='play';ovlOpen=false;for(const m of markers)m.cond=()=>false;`);
    if(s.pre)__ev(s.pre);
    const L=(a,b,t)=>a+(b-a)*t;window.__f=0;window.__N=s.frames;
    window.__camHook=(cam)=>{const t=Math.max(0,Math.min(1,window.__f/Math.max(1,window.__N-1)));const a=s.k0,b=s.k1||s.k0;
      const tx=L(a.t[0],b.t[0],t),ty=L(a.t[1],b.t[1],t),tz=L(a.t[2],b.t[2],t),yaw=L(a.yaw,b.yaw,t),pitch=L(a.pitch,b.pitch,t),dist=L(a.dist,b.dist,t);
      const q=__ev('[P.x,P.z,VOY.h]');const c=Math.cos(q[2]),sn=Math.sin(q[2]);const tx0=q[0]+c*tx+sn*tz,tz0=q[1]-sn*tx+c*tz,yaw0=yaw+q[2]+Math.PI/2;
      const cp=Math.cos(pitch),sp=Math.sin(pitch);cam.position.set(tx0+Math.sin(yaw0)*dist*cp,ty+dist*sp,tz0+Math.cos(yaw0)*dist*cp);cam.lookAt(tx0,ty,tz0);
      if(Math.abs(cam.fov-48)>1e-3){cam.fov=48;cam.updateProjectionMatrix();}cam.updateMatrixWorld(true);
    };
    __ev(`window.__alphaShot=(bg)=>{
      for(const o of scene.children){if(o.isLight||o===sun.target)continue;if(o===world){for(const c of world.children)c.visible=(c===VOY.bg);}else o.visible=false;}
      const fog=scene.fog,b0=scene.background;scene.fog=null;scene.background=new THREE.Color(bg);
      fxSize();if(!FX.mat)fxInit();
      renderer.setRenderTarget(FX.rt);renderer.render(scene,camera);
      const U=FX.mat.uniforms;const sv={};for(const k of ['hd','useD','vig','grain','bloom','ray','dofNear','dofFar']){sv[k]=U[k].value;U[k].value=0;}
      U.tDiffuse.value=FX.rt.texture;U.tD.value=FX.rt.depthTexture;
      FX.q.material=FX.mat;renderer.setRenderTarget(null);renderer.render(FX.scene,FX.cam);
      const u=renderer.domElement.toDataURL('image/png');
      for(const k in sv)U[k].value=sv[k];scene.fog=fog;scene.background=b0;
      for(const o of scene.children){if(o===world){for(const c of world.children)c.visible=true;}else o.visible=true;}
      return u;};`);
  },s);
  for(let k=0;k<(s.settle??40);k++)await p.evaluate(()=>window.__step(1000/60));
  for(let f=0;f<NF;f++){
    await p.evaluate(f=>{window.__f=f;window.__step(1000/60);},f);
    for(const [bg,tag] of [['#000000','k'],['#ffffff','w']]){
      const u=await p.evaluate(bg=>window.__ev('window.__alphaShot')(bg),bg);
      fs.writeFileSync(`${OUT}/_raw/${String(f).padStart(4,'0')}_${tag}.png`,Buffer.from(u.split(',')[1],'base64'));
    }
    if(f%20===0)console.log('alpha',f);
  }
  await g.close();
  execFileSync('python3',['-I',path.join(__dirname,'matte.py'),OUT,'--nocrop'],{stdio:'inherit'});
})().catch(e=>{console.error(e);process.exit(1);});
