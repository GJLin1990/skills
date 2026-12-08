// Scene facts for framing: bounds, cast (name,x,z,ry,sit), interactables (name,x,z).
const {open}=require('./gamelib.cjs');
const CFG=[
 ['market',1,'investigate',{}],['cafe',2,'c2_inv',{}],['store',3,'c3_inv',{}],['campus',4,'c4_inv',{}],
 ['library',5,'c5_inv',{}],['library',5,'c5_report',{}],['island',6,'c6_walk',{}],['west',7,'c7_lunch',{}],['care',8,'c8_care',{}],
 ['cloud',9,'c9_r3',{asRobin9:1,t9:{zhou:1,meet:1}}],['island',10,'c10_party',{rev10:1}],
];
const only=process.argv[2];
(async()=>{const g=await open({w:640,h:360});const p=g.page;
  for(const [name,ch,stage,flags] of CFG){ if(only&&only!==name)continue;
    const info=await p.evaluate(([name,ch,stage,flags])=>{
      __ev(`S=fresh();S.ch=${ch};S.unlocked=10;S.stage='${stage}';S.flags=${JSON.stringify(flags)};CINE=null;try{loadScene('${name}');}catch(e){console.error('load',e.message)}mode='play';ovlOpen=false;`);
      const npcs=__ev('npcs.map(n=>[n.name,+n.x.toFixed(1),+n.z.toFixed(1),+n.c.rotation.y.toFixed(2),n.c.userData.sit?1:0,n.c.visible?1:0])');
      const it=__ev('inters.map(n=>[n.name,+n.x.toFixed(1),+n.z.toFixed(1),n.y||0])');
      const b=__ev('(()=>{const b=new THREE.Box3().setFromObject(world);return [b.min.x,b.min.y,b.min.z,b.max.x,b.max.y,b.max.z].map(v=>+v.toFixed(1));})()');
      return {npcs,it,b,P:__ev('[P.x,P.z,P.ry]')};
    },[name,ch,stage,flags]);
    console.log('#',name,stage,'bounds',JSON.stringify(info.b),'P',JSON.stringify(info.P));
    console.log('  npcs',info.npcs.map(n=>n.join(',')).join(' | '));
    console.log('  inters',info.it.map(n=>n.join(',')).join(' | '));
  }
  await g.close();})().catch(e=>{console.error(e);process.exit(1);});
