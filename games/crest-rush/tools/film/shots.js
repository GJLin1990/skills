// 宣傳片的鏡頭表。CINE：電影鏡頭；PLAY：真正的操作畫面
// cars：[誰, 在主角前面幾公尺, 橫向, 時速]，第一台是主角
const PACK = [['shiba', 0, 0], ['sparrow', -3.4, -2.4], ['cavy', -4.6, 2.5], ['elephant', -8.2, -0.6], ['bear', -10.5, 2.9], ['cat', -11.6, -3.1]];

export const CINE = {
  // 開頭：一群車從鏡頭旁邊呼嘯過去
  rush: { map: 'city', time: 'night', u: 0.955, warm: 1, len: 0.95, v: 27, cars: PACK, sky: 9,
    cam: { tri: { at: 0.9745, off: 1.3, up: 0.75, aim: 0.7 }, fov: [34, 52], ease: 'in' } },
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

  ice2: { map: 'forest', time: 'night', u: 0.02, warm: 1, len: 3.9, v: 27, items: true, cars: [['shiba', 0, 0], ['bear', 2.5, 3.4], ['elephant', -4, -3], ['cat', -18, 1]],
    acts: [[0.1, ({ sim, cars }) => ['shiba', 'bear', 'elephant'].forEach((k) => sim.store.hurt(cars[k], 'cloud', cars.cat))]],
    cam: { ring: { turn: [30, 12], dist: 7, up: 2, aim: 0.9 }, fov: 50 } },

  ice3: { map: 'sea', time: 'day', u: 0.06, warm: 1, len: 3.9, v: 24, items: true, cars: [['cavy', 0, 0], ['cat', 3, 4], ['bear', -14, -3]],
    acts: [[0.1, ({ sim, cars }) => ['cavy', 'cat'].forEach((k) => sim.store.hurt(cars[k], 'cloud', cars.bear))]],
    cam: { ring: { turn: [40, 25], dist: 7, up: 2, aim: 0.9 }, fov: 50 } },
  ice4: { map: 'tale', time: 'day', u: 0.3, warm: 1, len: 3.9, v: 27, items: true, cars: [['shiba', 0, 0], ['sparrow', 9, 2.4], ['cat', -18, 1]],
    acts: [[0.1, ({ sim, cars }) => ['shiba', 'sparrow'].forEach((k) => sim.store.hurt(cars[k], 'cloud', cars.cat))]], cam: { chase: true } },

  // 八張地圖
  m_forest: { map: 'forest', time: 'night', u: 0.405, warm: 1, len: 0.95, v: 26, cars: PACK, cam: { ring: { turn: [60, 50], dist: 24, up: 9, aim: 2 }, fov: 55 } },
  m_tale: { map: 'tale', time: 'day', u: 0.43, warm: 1, len: 0.95, v: 26, cars: PACK, cam: { ring: { turn: [168, 160], dist: 11, up: 3.4, aim: 3 }, fov: 58 } },
  m_pixel: { map: 'pixel', time: 'day', u: 0.655, warm: 1.2, len: 0.95, v: 25, raceT: 0, cars: PACK, cam: { ring: { turn: [180, 172], dist: 9, up: 3, aim: 3 }, fov: 62 } },
  m_egypt: { map: 'egypt', time: 'day', u: 0.195, warm: 1, len: 0.95, v: 26, cars: PACK, cam: { ring: { turn: [172, 165], dist: 10, up: 2.6, aim: 3.2 }, fov: 60 } },
  m_ruins: { map: 'ruins', time: 'dusk', u: 0.53, warm: 1, len: 0.95, v: 26, cars: PACK, cam: { ring: { turn: [8, -4], dist: 9, up: 1.2, aim: 3.4 }, fov: 60 } },
  m_city: { map: 'city', time: 'night', u: 0.47, warm: 1, len: 0.95, v: 26, cars: PACK, sky: 9, cam: { ring: { turn: [176, 168], dist: 10, up: 2.8, aim: 2.4 }, fov: 60 } },
  m_snow: { map: 'snow', time: 'night', u: 0.55, warm: 1, len: 0.95, v: 28, cars: PACK, cam: { ring: { turn: [150, 140], dist: 11, up: 2.6, aim: 3.2 }, fov: 62 } },
  m_sea: { map: 'sea', time: 'day', u: 0.2, warm: 1, len: 0.95, v: 28, cars: PACK, cam: { ring: { turn: [30, 40], dist: 11, up: 2.4, aim: 1 }, fov: 55 } },
};
