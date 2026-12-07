const {open}=require('./gamelib.cjs');
(async()=>{const g=await open({w:640,h:360});const {page}=g;await page.evaluate(()=>{window.__pump=false;});
  const ev=c=>page.evaluate(c=>window.__ev(c),c);
  console.log('LOOK',JSON.stringify(await ev("Object.keys(LOOK)")));
  const sc=[['market',1,'investigate'],['cafe',2,'c2_inv'],['store',3,'c3_inv'],['campus',4,'c4_inv'],['library',5,'c5_inv'],['island',6,'c6_walk'],['inn',6,'c6_walk'],['west',7,'c7_lunch'],['care',8,'c8_care'],['cloud',9,'c9_cloud'],['island',10,'c10_party'],['boat',1,'intro']];
  for(const [s,ch,st] of sc){
    const r=await ev(`(()=>{S=fresh();S.ch=${ch};S.unlocked=10;S.stage='${st}';${ch===10?"S.flags.rev10=1;":""}CINE=null;loadScene('${s}');const K=Object.keys(LOOK);return npcs.map(n=>{let k=typeof n.look==='string'?n.look:K.find(q=>LOOK[q]===n.look)||'?';return n.name+':'+k+'@'+n.x.toFixed(1)+','+n.z.toFixed(1);}).join('  ');})()`);
    console.log(s,ch,'=>',r);
  }
  await g.close();})().catch(e=>{console.error(e);process.exit(1);});
