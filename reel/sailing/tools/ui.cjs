// Real UI stills: the 小船屋 commission site (each chapter's job card) at 3x.
const {open,ROOT}=require('./gamelib.cjs');const fs=require('fs'),path=require('path');
(async()=>{const g=await open({w:760,h:1000,dsf:3});const {page}=g;const OUT=path.join(ROOT,'ui');fs.mkdirSync(OUT,{recursive:true});
  const ev=c=>page.evaluate(c=>window.__ev(c),c);
  await page.addStyleTag({content:'#ovl,#tip,#toast,.hud{display:none!important}'});await page.evaluate(()=>{window.__pump=false;});
  const best=await ev(`(()=>{const out=[];for(let n=1;n<=10;n++){let best=null;for(const st of CH[n].stages){S=fresh();S.ch=n;S.unlocked=10;S.stage=st;let h='';try{h=webHTML();}catch(e){continue;}
    const d=document.createElement('div');d.innerHTML=h;const a=[...d.querySelectorAll('.job')].find(j=>j.querySelector('.no').textContent==='#'+String(n).padStart(4,'0'));if(!a)continue;
    const chip=a.querySelector('.chip');const sc=(chip.classList.contains('new')?2:0)+(a.querySelector('.btn')?1:0);if(!best||sc>best.sc)best={st,sc,title:a.querySelector('h3').textContent,from:a.querySelector('.from').textContent,body:a.querySelector('.body').textContent,pay:a.querySelector('.pay').textContent,chip:chip.textContent};}
    out.push([n,best]);}return out;})()`);
  fs.writeFileSync(OUT+'/jobs.json',JSON.stringify(best,null,1));
  for(const [n,b] of best){ if(!b){console.log('no job',n);continue;}
    await ev(`(()=>{S=fresh();S.ch=${n};S.unlocked=10;S.stage='${b.st}';mode='play';openSheet('pc');})()`);
    for(let i=0;i<3;i++)await page.evaluate(()=>window.__step(50));await page.waitForTimeout(350);
    const no='#'+String(n).padStart(4,'0');
    const h=await page.evaluateHandle(no=>[...document.querySelectorAll('#sheet .job')].find(j=>j.querySelector('.no').textContent===no),no);
    const el=h.asElement();if(!el){console.log('missing',n);continue;}
    await el.scrollIntoViewIfNeeded();await page.waitForTimeout(150);
    await el.screenshot({path:`${OUT}/job${String(n).padStart(2,'0')}.png`});
    if(n===1){const br=await page.$('#sheet .site .brand');if(br)await br.screenshot({path:OUT+'/brand.png'});
      await page.screenshot({path:OUT+'/pc_ch1.png'});}
    if(n===10){await page.screenshot({path:OUT+'/pc_ch10.png'});}
    console.log(n,b.st,b.sc,b.title,'|',b.from);
  }
  await g.close();
})().catch(e=>{console.error(e);process.exit(1);});
