// 宣傳片的鏡頭表。CINE：電影鏡頭；PLAY：真正的操作畫面
// cars：[誰, 在主角前面幾公尺, 橫向, 時速]，第一台是主角
const PACK = [['shiba', 0, 0], ['sparrow', -3.4, -2.4], ['cavy', -4.6, 2.5], ['elephant', -8.2, -0.6], ['bear', -10.5, 2.9], ['cat', -11.6, -3.1]];

export const CINE = {
  // 開頭：一群車從鏡頭旁邊呼嘯過去
  rush: { map: 'city', time: 'night', u: 0.952, warm: 1.8, len: 0.95, v: 27, cars: PACK, sky: 9,
    cam: { tri: { at: 0.985, off: -3.6, up: 0.7, aim: 0.7 }, fov: [34, 52], ease: 'in' } },
  // 海上：飛過浪頭
  wave: { map: 'sea', time: 'day', u: 0.03, warm: 1.1, len: 0.95, v: 30, cars: [['cavy', 0, 0], ['bear', -7, 3.4], ['cat', -11, -3.5]],
    cam: { ring: { turn: [62, 48], dist: 6.2, up: 0.9, aim: 0.7 }, fov: 50 } },
  // 狗狗正面，大家在後面追
  chase: { map: 'tale', time: 'day', u: 0.305, warm: 1, len: 1.9, v: 27, cars: PACK,
    cam: { ring: { turn: [14, -12], dist: [5.6, 4.4], up: [1.05, 0.9], aim: 0.85 }, fov: 46 } },
  // 雪國滑道
  slide: { map: 'snow', time: 'night', u: 0.372, warm: 1, len: 1.9, v: 30, cars: [['elephant', 0, 0], ['sparrow', -6, 2.6], ['cavy', -9, -2.6], ['cat', -14, 1]],
    cam: { ring: { turn: [155, 128], dist: [7, 5.2], up: [2.2, 1.3], aim: 0.9 }, fov: 58 } },
  // 彩虹雲霄飛車：標題從這裡出來
  rainbow: { map: 'tale', time: 'day', u: 0.586, warm: 1, len: 1.9, v: 28, cars: PACK,
    cam: { ring: { turn: [38, 24], dist: [15, 11.5], up: [4.5, 3.2], aim: 1.2 }, fov: 48 } },

  // 道具：下雪雲把前面凍成冰塊
  ice: { map: 'egypt', time: 'day', u: 0.03, warm: 1, len: 4.4, v: 24, items: true, cars: [['sparrow', 0, 0], ['shiba', -16, 2.5], ['bear', -20, -2]],
    acts: [[0.1, ({ sim, hero, cars }) => sim.store.hurt(hero, 'cloud', cars.shiba)]],
    cam: { ring: { turn: [38, 20], dist: 6.4, up: 1.9, aim: 0.9 }, fov: 46 } },
  // 巨大飯糰撞飛前面的
  giant: { map: 'tale', time: 'day', u: 0.15, warm: 1.2, len: 0.95, v: 27, items: true, cars: [['elephant', 0, 0], ['cat', 9, -0.6], ['cavy', 13, 1.6], ['bear', -9, 3]],
    acts: [[-0.9, ({ sim, hero }) => sim.store.fire(hero, 'onigiri')]],
    each: ({ hero, cars }, t) => { if (t > -0.4) for (const k of ['cat', 'cavy']) if (cars[k].out <= 0) cars[k].body.setLinvel({ x: cars[k].v.x * 0.985, y: cars[k].v.y, z: cars[k].v.z * 0.985 }, true); },
    cam: { ring: { turn: [32, 22], dist: [10, 9], up: [2, 1.6], aim: 2 }, fov: 54 } },
  // 外星飛碟把車吸上去
  ufo: { map: 'egypt', time: 'day', u: 0.02, warm: 1.3, len: 0.95, v: 25, items: true, cars: [['bear', 0, 0], ['sparrow', -13, 2], ['shiba', -19, -2]],
    acts: [[-0.55, ({ sim, hero, cars }) => sim.store.hurt(hero, 'bubble', cars.sparrow)]],
    cam: { ring: { turn: [26, 14], dist: 8.5, up: 1.3, aim: 2.6 }, fov: 56 } },
  // 計時賽：跟自己的影子並排
  ghost: { map: 'city', time: 'night', u: 0.89, warm: 1, len: 1.9, v: 29, ghost: -1.4, cars: [['shiba', 0, 2.4]],
    cam: { ring: { turn: [50, 32], dist: [7.6, 6.6], up: [1.4, 1.2], aim: 0.9, side: -0.8 }, fov: 50 } },
  ghost2: { map: 'city', time: 'night', u: 0.89, warm: 1, len: 1.9, v: 29, ghost: -1.4, cars: [['shiba', 0, -2.4]],
    cam: { ring: { turn: [-50, -32], dist: [7.6, 6.6], up: [1.4, 1.2], aim: 0.9, side: 0.8 }, fov: 50 } },
  // 多人連線：頭上有朋友的名字
  net: { map: 'city', time: 'night', u: 0.0165, warm: 1, len: 1.9, v: 23, sky: 9, tags: { sparrow: '米米', cat: '阿哲', elephant: '小波' }, cars: [['shiba', 0, 0], ['cat', -3.5, 3], ['elephant', -5, -3.2], ['sparrow', -9, 0.4]],
    cam: { ring: { turn: [12, -8], dist: [10, 9], up: [2, 1.6], aim: 1.3 }, fov: 38 } },

  // 八張地圖：每張一小節，拍最有特色的那個地方
  m_forest: { map: 'forest', time: 'night', u: 0.387, warm: 1, len: 1.9, v: 26, cars: PACK,
    cam: { free: (ctx, p, k) => { const H = ctx.sim.map.helix; const a = Math.atan2(p.x - H.x, p.z - H.z) + 0.25 - k * 0.2; const r = H.r + 24; return [H.x + Math.sin(a) * r, p.y + 10.5, H.z + Math.cos(a) * r, H.x + (p.x - H.x) * 0.8, p.y - 1.5, H.z + (p.z - H.z) * 0.8]; }, fov: 62 } },
  m_forest2: { map: 'forest', time: 'night', u: 0.40, warm: 1, len: 1.9, v: 26, cars: PACK, cam: { ring: { turn: [196, 206], dist: 11, up: 4.2, aim: -0.4, low: true }, fov: 64 } },
  m_tale: { map: 'tale', time: 'day', u: 0.552, warm: 1, len: 1.9, v: 27, cars: PACK, cam: { ring: { turn: [186, 176], dist: [12, 10], up: [4, 3.2], aim: 2.4 }, fov: 62 } },
  m_pixel: { map: 'pixel', time: 'day', u: 0.655, warm: 1.2, len: 1.9, v: 25, raceT: 0, cars: PACK, cam: { ring: { turn: [180, 172], dist: [9.5, 8], up: 3, aim: 3 }, fov: 60 } },
  m_egypt: { map: 'egypt', time: 'day', u: 0.236, warm: 1, len: 1.9, v: 26, cars: PACK, cam: { ring: { turn: [172, 184], dist: [12, 9], up: [3.4, 2.4], aim: 4.5 }, fov: 62 } },
  m_ruins: { map: 'ruins', time: 'dusk', u: 0.53, warm: 1, len: 1.9, v: 26, cars: PACK, cam: { ring: { turn: [10, -6], dist: [9.5, 7.5], up: 1.2, aim: 3.2 }, fov: 58 } },
  m_city: { map: 'city', time: 'night', u: 0.262, warm: 1, len: 0.95, v: 26, cars: PACK, sky: 13.8, cam: { ring: { turn: [176, 184], dist: 11, up: 2, aim: 5.4 }, fov: 62 } },
  end: { map: 'city', time: 'night', u: 0.24, warm: 1, len: 5.6, v: 24, cars: PACK, sky: 10, cam: { ring: { turn: [178, 183], dist: 11, up: 2, aim: 5.6 }, fov: 62 } },
  // 主畫面圖示：狗狗在螢火森林裡開車，鏡頭放低讓大樹圍著牠（icon.mjs 會再疊上 ZOOM 標題）。icon_m 遠一點，給會切成圓形的 Android 用
  icon: { map: 'forest', time: 'night', u: 0.05, warm: 1, len: 0.9, v: 25, cars: [['shiba', 0, 0]], cam: { ring: { turn: [30, 30], dist: 5.2, up: 0.75, aim: 1 }, fov: 46 } },
  icon_m: { map: 'forest', time: 'night', u: 0.05, warm: 1, len: 0.9, v: 25, cars: [['shiba', 0, 0]], cam: { ring: { turn: [30, 30], dist: 7.9, up: 0.95, aim: 1.02 }, fov: 46 } },
  m_city2: { map: 'city', time: 'night', u: 0.197, warm: 1, len: 0.95, v: 28, cars: PACK, cam: { ring: { turn: [170, 182], dist: 9, up: 2.2, aim: 1.6 }, fov: 66 } },
  m_snow: { map: 'snow', time: 'night', u: 0.55, warm: 1, len: 1.9, v: 28, cars: PACK, cam: { ring: { turn: [156, 140], dist: [11, 9], up: [2.8, 2.2], aim: 3.2 }, fov: 60 } },
  m_sea: { map: 'sea', time: 'day', u: 0.338, warm: 1, len: 1.9, v: 30, cars: PACK, cam: { tri: { at: 0.372, off: 7, up: 1.6, aim: 1.2 }, fov: [40, 62], ease: 'lin' } },
  m_sea2: { map: 'sea', time: 'day', u: 0.335, warm: 1, len: 1.9, v: 30, cars: PACK, cam: { ring: { turn: [180, 140], dist: 9, up: 2, aim: 1.4 }, fov: 62 } },
};

// 真正的操作畫面。cars：[誰, 在玩家前面幾公尺, 橫向]；pre、each 在遊戲頁面裡執行，F = { g, sim, me, cars, L }
export const PLAY = {
  // 競速：甩尾甩出火花、氮氣條跑滿，再一口氣衝出去
  p_drift: { mode: 'race', map: 'pixel', time: 'day', level: 'hard', u: 0.507, warm: 1, len: 1.9, v: 28, cars: [['sparrow', 12, 3], ['cat', 22, -2], ['elephant', -12, 2]] },
  p_nitro: { mode: 'race', map: 'egypt', time: 'day', level: 'easy', u: 0.03, warm: 0.7, len: 1.9, v: 32, cars: [['bear', 15, 3.2, 16], ['cavy', 23, -3.4, 16], ['sparrow', 32, 2.8, 17], ['elephant', -12, 2], ['cat', -18, -2]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'snack', wait: 0, slot: 0 }, { id: 'snack', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > 0.1 && t < 0.12) sim.store.use(me, 0); } },
  // 道具：下雪雲凍住前面兩台，小視窗看得到牠們，還會吐槽（line：從遊戲裡真的台詞挑一句）
  p_cloud: { mode: 'item', big: true, map: 'forest', time: 'night', u: 0.022, warm: 2, len: 3.75, v: 27, off: -1, line: '救命～我變成冰塊了啦！', cars: [['cat', 42, 2.4], ['elephant', 49, -2.6], ['sparrow', 110, 0]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'cloud', wait: 0, slot: 0 }, { id: 'onigiri', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -1.35 && me.items.length > 1) sim.store.use(me, 0); } },
  p_ufo: { mode: 'item', big: true, map: 'egypt', time: 'day', u: 0.05, warm: 2.3, len: 1.9, v: 28, off: 1, line: '放我下來！我不好吃啦！', cars: [['bear', 20, -1], ['sparrow', 60, 0]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'bubble', wait: 0, slot: 0 }, { id: 'magnet', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -1.7 && me.items.length > 1) sim.store.use(me, 0); } },
  p_rice: { mode: 'item', big: true, map: 'pixel', time: 'day', seed: 1, u: 0.06, warm: 1.1, len: 1.9, v: 30, off: 0, line: '飯糰？！飯糰怎麼會撞人啊！', cars: [['cavy', 13, -0.6, 20], ['elephant', 19, 0.8, 20], ['sparrow', 90, 0]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'onigiri', wait: 0, slot: 0 }, { id: 'bubble', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -0.78 && me.items.length > 1) sim.store.use(me, 0); } },
  // 宣傳照：跟玩的時候一模一樣的大小，一張地圖配一種道具
  s_cloud: { mode: 'item', map: 'forest', time: 'night', u: 0.022, warm: 2, len: 1.9, v: 27, off: -1, line: '救命～我變成冰塊了啦！', cars: [['cat', 42, 2.4], ['elephant', 49, -2.6], ['sparrow', 110, 0]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'cloud', wait: 0, slot: 0 }, { id: 'onigiri', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -1.35 && me.items.length > 1) sim.store.use(me, 0); } },
  s_ufo: { mode: 'item', map: 'egypt', time: 'day', u: 0.05, warm: 2.3, len: 1.9, v: 28, off: 1, line: '放我下來！我不好吃啦！', cars: [['bear', 20, -1], ['cavy', 34, 2.5], ['sparrow', 44, -2.5]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'bubble', wait: 0, slot: 0 }, { id: 'magnet', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -1.7 && me.items.length > 1) sim.store.use(me, 0); } },
  s_rice: { mode: 'item', map: 'pixel', time: 'day', seed: 1, u: 0.06, warm: 1.1, len: 1.9, v: 30, off: 0, line: '飯糰？！飯糰怎麼會撞人啊！', cars: [['cavy', 13, -0.6, 20], ['elephant', 19, 0.8, 20], ['sparrow', 90, 0]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'onigiri', wait: 0, slot: 0 }, { id: 'bubble', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -0.78 && me.items.length > 1) sim.store.use(me, 0); } },
  s_banana: { mode: 'item', map: 'tale', time: 'day', u: 0.3, warm: 1.2, len: 2.5, v: 28, off: 0, cars: [['elephant', -12, 0, 30], ['bear', -18, 1.4, 30], ['cat', 16, 2.6], ['sparrow', 26, -2.4]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'banana', wait: 0, slot: 0 }, { id: 'snack', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -0.9 && me.items.length > 1) sim.store.use(me, 0); } },
  s_magnet: { mode: 'item', map: 'snow', time: 'night', u: 0.55, warm: 1, len: 2.5, v: 28, off: 0, cars: [['cavy', 18, 1.5], ['bear', 30, -2], ['sparrow', 42, 1]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'magnet', wait: 0, slot: 0 }, { id: 'shield', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -0.6 && me.items.length > 1) sim.store.use(me, 0); } },
  s_flip: { mode: 'item', map: 'sea', time: 'day', u: 0.05, warm: 1.2, len: 2.5, v: 27, off: 0, cars: [['cavy', 15, 2.4], ['cat', 22, -2.6], ['sparrow', 38, 0]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'flip', wait: 0, slot: 0 }, { id: 'cloud', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -0.9 && me.items.length > 1) sim.store.use(me, 0); } },
  s_shield: { mode: 'item', map: 'city', time: 'night', u: 0.19, warm: 1, len: 2.5, v: 28, off: 0, cars: [['sparrow', 11, -3], ['cat', 19, 2.8], ['elephant', 28, -1], ['bear', -10, 2]],
    pre: ({ me }) => { me.items.splice(0, 9, { id: 'shield', wait: 0, slot: 0 }, { id: 'banana', wait: 0, slot: 1 }); }, each: ({ sim, me }, t) => { if (t > -0.6 && me.items.length > 1) sim.store.use(me, 0); } },
  s_ruins: { mode: 'race', map: 'ruins', time: 'dusk', seed: 1, u: 0.545, warm: 1, len: 1.9, v: 28, cars: [['cavy', 9, 2.5], ['sparrow', 17, -1], ['cat', -9, 2], ['bear', 26, 2]] },
  // 廢墟：真的玩的時候，大怪物從旁邊衝出來
  p_ruins: { mode: 'race', big: true, clean: true, map: 'ruins', time: 'dusk', seed: 1, u: 0.545, warm: 1, len: 1.9, v: 28, cars: [['cavy', 9, 2.5], ['sparrow', 17, -1], ['cat', -9, 2], ['bear', 26, 2]] },
  // 計時：追自己的影子
  p_ghost: { mode: 'trial', map: 'tale', time: 'day', u: 0.3, off: -3.4, warm: 0.5, len: 1.9, v: 29, ghost: true,
    // 時間對到影子剛好在前面一點點的地方
    pre: ({ g, sim, me, L }) => { const q = me.q.clone?.() ?? { set() { return this; }, normalize() { return this; } }; const p = { set(x, y, z) { Object.assign(this, { x, y, z }); return this; } }; let best = 1e9; for (let t = 5; t < 78; t += 0.05) { if (!g.ghost.at(t, p, q)) break; const a = sim.track.at(me.s + 8, 0, {}); const d = Math.hypot(p.x - a.x, p.z - a.z); if (d < best) { best = d; sim.raceT = t; } } } },
  // 衝線拿第一，拉炮
  p_finish: { mode: 'race', map: 'city', time: 'night', u: 0.978, lap: 2, raceT: 236, warm: 0.6, len: 3.2, v: 30, cars: [['sparrow', -9, 2], ['bear', -15, -2], ['cat', -20, 1]] },
  // 大怪物從背後追上來、跳到前面拍地板：先看影子，再看臉，最後整條街一起晃
  beast: { mode: 'race', map: 'ruins', time: 'dusk', seed: 2, u: 0.085, raceT: 30, warm: 1.2, len: 7.4, v: 28, cars: [['cavy', 11, 2.4], ['sparrow', 20, -1.2], ['cat', -9, 2], ['bear', 29, 1.6], ['elephant', -17, -2]], pre: (F) => {
    F.sim.slam.next = F.sim.raceT + 1.2 + 5.2;
    F.sim.slam.when = () => F.sim.raceT + 9; // 硬改時間之後，下一次照正常間隔
    const on = F.g.stage.onMonster;
    window.__EV = [];
    F.g.stage.onMonster = (c, p, ...a) => { window.__EV.push([c, +F.t.toFixed(3), +(p ?? 1).toFixed(2)]); on(c, p, ...a); };
  } },
};
