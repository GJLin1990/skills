// Character cutouts with alpha: render each character alone through the game's own grade
// on black and on white, then solve alpha by difference matting.
// usage: node tools/cut.cjs <spec.js> --out dir [--w 1000 --h 1400]
const {open,ROOT}=require('./gamelib.cjs');const fs=require('fs'),path=require('path');
const {execFileSync}=require('child_process');
const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d;};
const W=+arg('--w',1000),H=+arg('--h',1400),OUT=path.resolve(arg('--out','cut'));
const spec=require(path.resolve(process.argv[2]));
(async()=>{const g=await open({w:W,h:H});const {page}=g;fs.mkdirSync(OUT,{recursive:true});fs.mkdirSync(OUT+'/_raw',{recursive:true});
  await page.evaluate(()=>{window.__pump=false;});
  const ev=c=>page.evaluate(c=>window.__ev(c),c);
  await page.addStyleTag({content:'.hud,#tip,#toast,#dlg,#ovl,#sheet,#veil,#stamp,#sail,#fade,#easy,#camui{display:none!important}'});
  await ev(`(()=>{S=fresh();S.ch=1;S.unlocked=10;S.stage='investigate';CINE=null;loadScene('market');mode='play';ovlOpen=false;})()`);
  for(let i=0;i<8;i++)await page.evaluate(()=>window.__step(1000/60));
  await ev(`(()=>{
    for(const o of scene.children){if(!o.isLight&&o!==sun.target)o.visible=false;}
    scene.fog=null;hemi.color.setHex(0xfff6ee);hemi.groundColor.setHex(0xb8a28c);hemi.intensity=0.95;sun.color.setHex(0xffffff);sun.intensity=0.5;sun.position.set(4,12,7);sun.castShadow=false;
    window.__cc=new THREE.PerspectiveCamera(18,${W}/${H},0.1,100);
    window.__cutMake=(key,o)=>{
      if(window.__cg)scene.remove(window.__cg);
      const c=key==='cat'?makeCat(o.c0,o.c1):makeChar(LOOK[key]);c.position.set(0,0,0);c.rotation.y=o.ry||0;scene.add(c);window.__cg=c;
      const u=c.userData;
      if(key!=='cat'){u.bl=3;u.t=o.t||1.2;u.pt=o.pt||0;
        if(o.walk){u.w=1;u.sp=o.walk;}
        if(o.face)faceSet(c,o.face,true);
        for(let i=0;i<(o.walk?1:12);i++){animChar(c,!!o.walk,1/60);u.bl=3;if(u.fx)faceTick(c,1/60);}
        if(o.walk){u.w=1;animChar(c,true,0.0001);if(u.fx)faceTick(c,0.0001);}
        if(o.arms)for(let i=0;i<2;i++){const a=o.arms[i];if(!a)continue;u.arms[i].rotation.x=a[0];u.arms[i].rotation.z=a[1];u.fores[i].rotation.x=a[2];}
        if(o.head){u.head.rotation.x+=o.head[0]||0;u.head.rotation.z+=o.head[1]||0;u.head.rotation.y=(o.head[2]||0);}
        if(o.lean){u.body.rotation.z=o.lean;}
      }
      if(o.post)eval(o.post);
      c.updateMatrixWorld(true);return key==='cat'?0.6:1.75*(u.size||1);
    };
    window.__cutShot=(bg,o)=>{
      scene.background=new THREE.Color(bg);const cam=window.__cc;const cy=o.cy,d=o.d;
      cam.fov=o.fov||18;cam.updateProjectionMatrix();
      cam.position.set(Math.sin(o.cyaw||0)*d,cy+(o.ch||0.25),Math.cos(o.cyaw||0)*d);cam.lookAt(0,cy,0);cam.updateMatrixWorld(true);
      fxSize();if(!FX.mat)fxInit();fxMood(1);
      renderer.setRenderTarget(FX.rt);renderer.render(scene,cam);
      const U=FX.mat.uniforms;U.hd.value=0;U.useD.value=0;U.vig.value=0;U.grain.value=0;U.bloom.value=0;U.ray.value=0;U.dofNear.value=0;U.dofFar.value=0;
      U.tDiffuse.value=FX.rt.texture;U.tD.value=FX.rt.depthTexture;
      FX.q.material=FX.mat;renderer.setRenderTarget(null);renderer.render(FX.scene,FX.cam);
      return renderer.domElement.toDataURL('image/png');
    };
  })()`);
  for(const s of spec){
    const o=Object.assign({ry:0.35,cy:0.92,d:6.6},s);
    await ev(`window.__cutMake(${JSON.stringify(s.look)},${JSON.stringify(o)})`);
    for(const [bg,tag] of [['#000000','k'],['#ffffff','w']]){
      const u=await ev(`window.__cutShot(${JSON.stringify(bg)},${JSON.stringify(o)})`);
      fs.writeFileSync(`${OUT}/_raw/${s.id}_${tag}.png`,Buffer.from(u.split(',')[1],'base64'));
    }
    console.log('cut',s.id);
  }
  await g.close();
  execFileSync('python3',['-I',path.join(__dirname,'matte.py'),OUT],{stdio:'inherit'});
})().catch(e=>{console.error(e);process.exit(1);});
