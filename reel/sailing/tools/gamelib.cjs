// Shared harness: serves the scratchpad, opens the patched game with a controllable clock.
const http=require('http'),fs=require('fs'),path=require('path');
const { chromium } = require('playwright');
const ROOT=path.resolve(__dirname,'..');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.ttf':'font/ttf','.json':'application/json','.jpg':'image/jpeg','.png':'image/png'};
function serve(){const s=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(new URL(q.url,'http://x').pathname));
  if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);r.end();return;}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'});fs.createReadStream(p).pipe(r);});
  return new Promise(res=>s.listen(0,'127.0.0.1',()=>res(s)));}
// Virtual clock: rAF + performance.now are driven by __step(ms). While __pump is on, real time drives it.
const CLOCK=`(()=>{let vnow=1000,q=[],id=0;const rn=performance.now.bind(performance);
  performance.now=()=>vnow;
  window.requestAnimationFrame=cb=>{q.push([++id,cb]);return id;};
  window.cancelAnimationFrame=i=>{q=q.filter(x=>x[0]!==i);};
  window.__step=ms=>{vnow+=ms;const c=q;q=[];for(const [,cb] of c){try{cb(vnow);}catch(e){console.error('raf',e&&e.message);}}};
  window.__pump=true;let last=rn();
  setInterval(()=>{const n=rn();if(window.__pump){window.__step(Math.min(50,n-last));}last=n;},16);
})();`;
async function open({w=1920,h=1080,dsf=1,save=null,log=true}={}){
  const server=await serve();
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--font-render-hinting=none','--disable-lcd-text']});
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:dsf});
  await ctx.addInitScript(CLOCK);
  if(save)await ctx.addInitScript(j=>{try{localStorage.setItem('sailing-lives-v2',j);}catch(e){}},JSON.stringify(save));
  await ctx.addInitScript(()=>{try{localStorage.setItem('sailing-lives-tut','1');localStorage.setItem('sailing-lives-sound','off');}catch(e){}});
  const page=await ctx.newPage();
  if(log){page.on('pageerror',e=>console.error('[pageerror]',e.message.slice(0,300)));
    page.on('console',m=>{if(m.type()==='error')console.error('[console]',m.text().slice(0,300));});}
  await page.goto(`http://127.0.0.1:${server.address().port}/run/index.html`);
  await page.evaluate(()=>{try{window.CavisSplash&&window.CavisSplash.kill();}catch(e){}});
  await page.waitForFunction(()=>window.__booted===1&&typeof window.__ev==='function',null,{timeout:120000});
  await page.evaluate(()=>document.fonts.ready);
  return {page,browser,server,close:async()=>{await browser.close();server.close();}};
}
module.exports={open,ROOT};
