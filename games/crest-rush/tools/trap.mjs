// 困車測試。用法: node tools/trap.mjs [第幾份] [共幾份]　（地圖用環境變數 MAP 指定）
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
import * as A from '../src/sim/assist.js';
await R.init();
// 沿整條賽道，從各種角度全油門直直往外開（不轉向），看會不會困在原地：4 秒內位移不到 5 公尺
const part=+(process.argv[2]??0),parts=+(process.argv[3]??1);
const sim=new RaceSim(R, 1, mapById(process.env.MAP ?? 'forest'));sim.t=34;sim.setup({ lay: +(process.env.LAY ?? 1), racers:[{kind:'player',char:CHARS[0]}],level:'normal',seed:1});sim.start();
const m=sim.player,bad={};let n=0,trap=0,resc=0;const L=sim.track.length;
for(let k=part;k<Math.floor(sim.track.length/15);k+=parts){const S=k*15;for(const ang of [-70,-40,-20,20,40,70]){
 const a=sim.track.at(S,0,{});m.reset(a.x,a.z,a.yaw-ang/57.3,24);m.s=S;m.respawns=0;m.stuckT=0;let hist=[],worst=0,cnt=0;
 for(let i=0;i<60*9;i++){const c=m.controls;c.steer=0;c.throttle=1;c.brake=0;c.drift=false;A.assist(m,sim.track,'normal');sim.step();sim.events.length=0;if(m.respawns)break;hist.push([m.p.x,m.p.z,m.s]);if(i>=240){const h=hist[i-240];const d=Math.max(Math.hypot(m.p.x-h[0],m.p.z-h[1]),Math.abs(((m.s-h[2]+L*1.5)%L)-L/2));/* 螺旋會繞回原地，所以也看賽道進度 */if(d<5)cnt++;}}
 n++;if(m.respawns)resc++;if(cnt>60){trap++;const key=Math.round(S/50)*50;(bad[key]??=[]).push(ang+'°v'+(m.speed*3.6).toFixed(0)+'空'+m.air.toFixed(1)+'浸'+m.imm.toFixed(1)+'偏'+m.near.off.toFixed(0));}
}}
console.log(`段 ${part}：試 ${n} 困住沒救 ${trap} 有救援 ${resc}`,JSON.stringify(bad));
