// Version 3 plates: every scene at eye level (camera 1.2-1.75 m), same plate ids as before.
// K(camX,camY,camZ, lookX,lookY,lookZ) -> orbit key for cap.cjs. A = chapter opening, B = the person.
const { K, PI } = require('./eyelib.js');
const A = 226, B = 192;
// The game's voyage is first person: only 尋介's two arms exist, on the wheel. Seen from outside the helm seat is empty,
// so seat his model there (same seat as the boat scene) and let the game's wheel arms be his arms.
const HELM = "(()=>{const W0=world;world=VOY.bg;try{const n=npc('尋介','me',C4SEAT.me[0],C4SEAT.me[1],C4SEAT.ry,null,true);n.stay=true;for(const a of n.c.userData.arms)a.visible=false;}finally{world=W0;}})();";
const V = (id, ch, stage, s, frames, k0, k1) => ({ id, scene: 'boat', ch, stage, rel: true, frames, pre: `voyBuild('island',{rob:true});${HELM}mode='ride';VOY.s=${s};VOY.v=7.4;`, k0, k1 });
// chapter 9, the pitch meeting exactly as the game stages it (seats, held poses, slide on, notebooks out)
const MEET = "(()=>{const seats=[['老周',4.6,-2.45,Math.PI],['阿翔',5.4,-2.45,Math.PI],['小雯',6.2,-2.45,Math.PI],['品妤',4.6,-4.15,0],['美琪',5.4,-4.15,0],['大熊',6.2,-4.15,0]];for(const [nm,x,z,ry] of seats)seatNpc(nm,x,z,ry);c9Hold(seats.map(v=>v[0]));C9MEET=true;c9Notebook(true);})()";
module.exports = [
 { id: 'c1a_gate', scene: 'market', ch: 1, stage: 'investigate', p: [-1.2, 5.3, PI], frames: A, k0: K(1.5, 1.7, 13, -1, 2.4, 2), k1: K(0.6, 1.65, 11, -1.2, 2.3, 1.5) },
 { id: 'c1b_zhang', scene: 'market', ch: 1, stage: 'investigate', p: [-1.6, -0.6, PI + 0.5], hide: ['買菜的阿嬤', '帶小孩的媽媽', '小寶', '推車的大哥'], frames: B, k0: K(1.7, 1.4, 0.4, -1.7, 1.2, -2.3), k1: K(1.2, 1.35, 0.2, -1.8, 1.2, -2.3) },
 { id: 'c2a_cafe', scene: 'cafe', ch: 2, stage: 'c2_inv', p: [3.2, 0.4, PI + 0.6], frames: A, k0: K(4.8, 1.7, 5.0, -0.8, 0.8, -4), k1: K(3.9, 1.65, 4.3, -0.6, 0.8, -4) },
 { id: 'c2b_kui', scene: 'cafe', ch: 2, stage: 'c2_inv', p: [2.6, 0.2, PI + 0.15], frames: B, k0: K(0.2, 1.5, 2.4, 2.6, 0.95, -1.6), k1: K(0.9, 1.45, 2.0, 2.7, 0.95, -1.6) },
 { id: 'c3a_store', scene: 'store', ch: 3, stage: 'c3_inv', p: [3.6, 6.9, PI], frames: A, k0: K(2, 1.6, 16, 0, 2.2, 5), k1: K(0.5, 1.5, 13.5, 0, 2.1, 5) },
 { id: 'c3b_yixiu', scene: 'store', ch: 3, stage: 'c3_inv', p: [-2.6, 7.4, PI + 0.7], frames: B, k0: K(-6.2, 1.25, 9.2, -3.2, 1.05, 6.7), k1: K(-5.6, 1.2, 8.9, -3.2, 1.05, 6.7) },
 { id: 'c4a_campus', scene: 'campus', ch: 4, stage: 'c4_inv', p: [2.2, 3.6, PI], nofade: true, frames: A, k0: K(1.6, 1.6, 9.3, 1.2, 2.2, -3), k1: K(1.2, 1.6, 8.4, 1.2, 2.1, -3) },
 { id: 'c4b_qing', scene: 'campus', ch: 4, stage: 'c4_inv', p: [5.0, 3.6, PI - 0.9], nofade: true, frames: B, k0: K(8.6, 1.15, 5.6, 6.0, 1.0, 2.6), k1: K(8.2, 1.15, 5.0, 6.0, 1.0, 2.6) },
 { id: 'c5a_lib', scene: 'library', ch: 5, stage: 'c5_inv', p: [1.0, 1.4, PI], nofade: true, hide: ['借繪本的媽媽', '小女孩'], frames: A, k0: K(-0.6, 1.7, 5.6, 0.6, 1.0, -3), k1: K(-0.2, 1.65, 4.2, 0.6, 1.0, -3) },
 { id: 'c5b_robin', scene: 'library', ch: 5, stage: 'c5_report', p: [-8.2, -7.7, -0.87], nofade: true, hide: ['看書的先生'], focus: [-9.5, -6.6], frames: B, k0: K(-6.9, 1.3, -4.3, -9.5, 0.95, -6.7), k1: K(-7.3, 1.28, -4.7, -9.5, 0.95, -6.7) },
 V('v5_harbor', 6, 'c6_books', 60, 130, { t: [3, 2.0, 0], yaw: -0.5, pitch: 0.06, dist: 15 }, { t: [3, 2.0, 0], yaw: -0.3, pitch: 0.1, dist: 12 }),
 V('v3_island', 6, 'c6_books', 222, A, { t: [0, 2.2, 0], yaw: -2.3, pitch: 0.05, dist: 24 }, { t: [0, 2.2, 0], yaw: -2.45, pitch: 0.05, dist: 20 }),
 { id: 'c6b_deck', scene: 'island', ch: 6, stage: 'c6_walk', p: [6.2, 0.2, PI / 2 + 0.3], frames: B, events: [[40, 'showHeart()']], k0: K(6.6, 1.45, 4.4, 5.4, 0.9, -0.3), k1: K(5.4, 1.4, 3.8, 5.4, 0.9, -0.3) },
 { id: 'c7a_west', scene: 'west', ch: 7, stage: 'c7_lunch', p: [5.6, 3.4, PI - 0.6], hide: ['拍照的觀光客', '觀光客', '郵差阿伯'], frames: A, k0: K(1, 1.6, 7.5, 7, 2.0, -1), k1: K(2.5, 1.6, 6.5, 7.5, 1.9, -1) },
 { id: 'c7b_crab', scene: 'west', ch: 7, stage: 'c7_lunch', p: [8.9, -3.3, PI], frames: B, k0: K(6.4, 1.55, 1.2, 8.9, 1.0, -4.2), k1: K(6.9, 1.5, 0.7, 8.9, 1.0, -4.2) },
 { id: 'c8a_rain', scene: 'care', ch: 8, stage: 'c8_care', p: [0, 6.6, PI], frames: A, k0: K(2, 1.6, 15.5, 0, 2.0, 5.5), k1: K(0.5, 1.5, 12.5, 0, 1.9, 5.5) },
 { id: 'c8b_hall', scene: 'care', ch: 8, stage: 'c8_care', p: [4.2, -1.0, PI / 2], frames: B, k0: K(2.6, 1.45, 2.3, 5.9, 0.95, -1.2), k1: K(3.1, 1.4, 2.0, 5.9, 0.95, -1.2) },
 // chapter 9: Robin at her own desk (seated on her chair), then inside the meeting room beside her 迴響 slide.
 // The colleagues are hidden in the second shot: seated, their heads cover either her or the slide from every eye-level seat.
 { id: 'c9a_wide', scene: 'cloud', ch: 9, stage: 'c9_r3', flags: { asRobin9: 1, t9: { zhou: 1, meet: 1 } }, pre: 'P.x=0.8;P.z=1.5;P.ry=Math.PI;setSit(P.c,true);P.c.userData.seat=1;', frames: A, k0: K(-2.8, 1.75, 4.7, 0.8, 0.8, -2.5), k1: K(-1.8, 1.7, 4.0, 0.8, 0.8, -2.5) },
 { id: 'c9b_robin', scene: 'cloud', ch: 9, stage: 'c9_r3', flags: { asRobin9: 1, t9: { zhou: 1 } }, pre: MEET, hide: ['老周', '阿翔', '小雯', '品妤', '美琪', '大熊'], p: [3.75, -4.45, 0.85], focus: [3.75, -4.45], fov: 46, frames: B, k0: K(5.72, 1.35, -2.6, 4.65, 1.3, -5.44), k1: K(5.52, 1.33, -2.78, 4.65, 1.3, -5.44) },
 // chapter 10 teaser: the houseboat sailing at night, nothing of the chapter itself
 V('v10_night', 10, 'c10_night', 120, 400, { t: [2, 2.0, 0], yaw: -0.62, pitch: 0.06, dist: 17 }, { t: [2, 2.0, 0], yaw: -0.25, pitch: 0.08, dist: 12.5 }),
 // the two of them at Robin's desk: the camera sits on the desk side so both faces show (the hull blocks any view from outside the window)
 { id: 'i2_two', scene: 'boat', ch: 1, stage: 'intro', p: [-2.5, -1.7, 1.9], fov: 57, frames: 170, events: [[50, 'showHeart()']], k0: K(-0.28, 1.42, -2.3, -1.9, 1.16, -1.3), k1: K(-0.42, 1.4, -2.3, -1.9, 1.16, -1.3) },
];
