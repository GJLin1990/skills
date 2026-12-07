// Dump the game's own canvas-drawn art (clue photos, documents, souvenirs) to files.
const {open,ROOT}=require('./gamelib.cjs');const fs=require('fs'),path=require('path');
(async()=>{const g=await open({w:960,h:540});const {page}=g;
  await page.evaluate(()=>{window.__pump=false;});
  await page.evaluate(async()=>{for(const w of [400,700])await document.fonts.load(w+' 24px "LXGW WenKai TC"','航進人海委託');});
  const out=path.join(ROOT,'gamex/art');fs.mkdirSync(out,{recursive:true});
  const ids=await page.evaluate(()=>window.__ev("Object.keys(CH1ART)"));
  console.log(ids.length,'arts');
  const meta={};
  for(const id of ids){
    const r=await page.evaluate(id=>window.__ev(`(()=>{try{const K=3,c=document.createElement('canvas');c.width=480*K;c.height=360*K;const g=c.getContext('2d');g.scale(K,K);g.save();CH1ART['${id}'](ch1Kit(g,CH1SEED['${id}']));g.restore();const it=(typeof CLUES!=='undefined'&&CLUES['${id}'])||(typeof ITEMS!=='undefined'&&ITEMS['${id}'])||null;return {u:c.toDataURL('image/jpeg',0.93),t:it?it.t:''};}catch(e){return {err:String(e)};}})()`),id);
    if(r.err){console.log('ERR',id,r.err);continue;}
    fs.writeFileSync(path.join(out,id+'.jpg'),Buffer.from(r.u.split(',')[1],'base64'));meta[id]=r.t;
  }
  const sv=await page.evaluate(()=>window.__ev("SOUVS.map(s=>({k:s.k,ch:s.ch,name:s.name,t:s.t,memo:s.memo,who:s.who,say:s.say}))"));
  fs.writeFileSync(path.join(out,'_meta.json'),JSON.stringify({meta,souvs:sv},null,1));
  console.log('souvs',sv.map(s=>s.k).join(' '));
  await g.close();
})().catch(e=>{console.error(e);process.exit(1);});
