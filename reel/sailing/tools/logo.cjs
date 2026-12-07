const {open,ROOT}=require('./gamelib.cjs');const fs=require('fs'),path=require('path');
(async()=>{const g=await open({w:640,h:360});const {page}=g;await page.evaluate(()=>{window.__pump=false;});
  const out=path.join(ROOT,'logo');fs.mkdirSync(out,{recursive:true});
  for(const kind of ['full','bold']){const svg=await page.evaluate(k=>window.cavisMark(k),kind);
    for(const [nm,col] of [['ink','#2F3B52'],['white','#FFFAFC']]){
      let s=svg.replace(/class="[^"]*"/g,'').replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="960" height="960" ').replace(/<path\s+d="/g,'<path d="');
      // the line path is the last <path>: give it the colour
      const i=s.lastIndexOf('<path');s=s.slice(0,i)+'<path fill="'+col+'" fill-rule="evenodd"'+s.slice(i+5);
      fs.writeFileSync(path.join(out,`cavis_${kind}_${nm}.svg`),s);}
  }
  console.log(await page.evaluate(()=>window.CAVIS_SIG));
  await g.close();})().catch(e=>{console.error(e);process.exit(1);});
