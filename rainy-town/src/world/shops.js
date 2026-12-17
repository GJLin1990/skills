// The cast of shops on 知更街. All names are invented for this world.
import { FONT } from '../atlas.js';
import { RNG } from '../lib/util.js';
import { roundRect } from '../lib/tex.js';

// ---- painted shop interiors (seen through glass / open fronts, self-lit) ---------------------------------------------
function wallBase(ctx, w, h, top, bottom) {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, bottom); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const rg = ctx.createRadialGradient(w / 2, h * 0.2, 10, w / 2, h * 0.4, w * 0.75); rg.addColorStop(0, 'rgba(255,244,214,0.35)'); rg.addColorStop(1, 'rgba(0,0,0,0.25)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
}
function shelves(ctx, x, y, w, h, rows, rng, palette, { book = false, frame = '#5a4634' } = {}) {
  ctx.fillStyle = frame; ctx.fillRect(x, y, w, h);
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const sy = y + r * rh; ctx.fillStyle = 'rgba(20,14,10,0.55)'; ctx.fillRect(x + 3, sy + 3, w - 6, rh - 7);
    let cx = x + 5;
    while (cx < x + w - 8) {
      const iw = book ? rng.range(4, 10) : rng.range(10, 26); const ih = (rh - 10) * rng.range(book ? 0.72 : 0.45, 0.98);
      ctx.fillStyle = rng.pick(palette); ctx.fillRect(cx, sy + rh - 4 - ih, Math.min(iw, x + w - 6 - cx), ih);
      if (!book && rng.chance(0.6)) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(cx + 2, sy + rh - 4 - ih * 0.62, Math.max(2, iw - 4), ih * 0.22); }
      if (book && rng.chance(0.3)) { ctx.fillStyle = 'rgba(255,240,200,0.7)'; ctx.fillRect(cx + 1, sy + rh - 4 - ih * 0.8, Math.max(1, iw - 2), 2); }
      cx += iw + (book ? 1 : rng.range(2, 5));
    }
    ctx.fillStyle = 'rgba(255,236,190,0.25)'; ctx.fillRect(x + 3, sy + 3, w - 6, 3);
  }
}
const PRODUCT = ['#e4572e', '#f3a712', '#a8c256', '#4f9d9d', '#3d6cb9', '#d95d8c', '#f4e9cd', '#7b4fa3', '#e9c46a', '#2a9d8f', '#ef8354', '#ffffff'];
const BOOKS = ['#8c3b2a', '#c9a227', '#2e5e4e', '#30475e', '#b56576', '#e8dcc0', '#6d597a', '#355070', '#d08c60', '#52796f', '#f2e9e4'];
export const BACKDROPS = {
  books(ctx, w, h, rng) { wallBase(ctx, w, h, '#f1d9a8', '#b98d5a'); shelves(ctx, w * 0.03, h * 0.08, w * 0.94, h * 0.74, 5, rng, BOOKS, { book: true }); ctx.fillStyle = '#6b4a2e'; ctx.fillRect(0, h * 0.84, w, h * 0.16); },
  store(ctx, w, h, rng) { wallBase(ctx, w, h, '#f6fbff', '#cfe3ea'); shelves(ctx, w * 0.02, h * 0.14, w * 0.96, h * 0.68, 5, rng, PRODUCT, { frame: '#dfe7ea' }); ctx.fillStyle = '#2f9e77'; ctx.fillRect(0, 0, w, h * 0.07); ctx.fillStyle = '#f0f4f5'; ctx.fillRect(0, h * 0.84, w, h * 0.16); },
  pharmacy(ctx, w, h, rng) { wallBase(ctx, w, h, '#f4fff6', '#cfe9d6'); shelves(ctx, w * 0.02, h * 0.12, w * 0.96, h * 0.7, 6, rng, ['#ffffff', '#e8f1f2', '#58a55c', '#e85d4a', '#3d7cb9', '#f3c64b', '#b9d8c2'], { frame: '#e6efe9' }); ctx.fillStyle = '#eaf4ee'; ctx.fillRect(0, h * 0.84, w, h * 0.16); },
  hardware(ctx, w, h, rng) { wallBase(ctx, w, h, '#d9c7a1', '#8f7651'); shelves(ctx, w * 0.02, h * 0.06, w * 0.96, h * 0.8, 6, rng, ['#c0392b', '#7f8c8d', '#f1c40f', '#2c3e50', '#bdc3c7', '#d35400', '#27ae60', '#34495e'], { frame: '#6e5a3c' }); },
  tea(ctx, w, h, rng) {
    wallBase(ctx, w, h, '#f7e7c4', '#caa56e');
    ctx.fillStyle = '#2f4a3a'; roundRect(ctx, w * 0.06, h * 0.07, w * 0.88, h * 0.42, 8); ctx.fill();
    ctx.fillStyle = '#f6e7c1'; ctx.font = `700 ${h * 0.07}px ${FONT.kai}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const items = ['雨前青茶', '霧里紅茶', '珍珠奶茶', '冬瓜檸檬', '桂花烏龍', '仙草凍飲', '金桔綠茶', '芋頭鮮奶'];
    items.forEach((t, i) => { const cx = w * (0.1 + (i % 2) * 0.44), cy = h * (0.13 + Math.floor(i / 2) * 0.095); ctx.fillText(t, cx, cy); ctx.fillStyle = '#e9b44c'; ctx.fillText(String(30 + ((i * 7) % 5) * 5), cx + w * 0.28, cy); ctx.fillStyle = '#f6e7c1'; });
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(0, h * 0.62, w, h * 0.38); ctx.fillStyle = '#c9c9c4'; for (let i = 0; i < 5; i++) { roundRect(ctx, w * (0.1 + i * 0.17), h * 0.5, w * 0.1, h * 0.14, 6); ctx.fill(); }
  },
  laundry(ctx, w, h, rng) {
    wallBase(ctx, w, h, '#eaf6ff', '#bcd6e6'); for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) {
      const cx = w * (0.12 + i * 0.19), cy = h * (0.3 + r * 0.38), s = h * 0.15;
      ctx.fillStyle = '#f7f9fa'; roundRect(ctx, cx - s * 1.05, cy - s * 1.15, s * 2.1, s * 2.3, 6); ctx.fill();
      ctx.fillStyle = '#b8c4cc'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.82, 0, 7); ctx.fill(); ctx.fillStyle = rng.pick(['#3a5a78', '#4a6f8a', '#2d4760', '#6c8fb0']); ctx.beginPath(); ctx.arc(cx, cy, s * 0.62, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.arc(cx - s * 0.2, cy - s * 0.2, s * 0.2, 0, 7); ctx.fill();
    }
  },
  claw(ctx, w, h, rng) {
    wallBase(ctx, w, h, '#ffd6ec', '#f08fc0');
    for (let i = 0; i < 6; i++) { const x = w * (0.03 + i * 0.162), bw = w * 0.14; ctx.fillStyle = rng.pick(['#ff5fa2', '#5fc9ff', '#ffd23f', '#9b7bff']); roundRect(ctx, x, h * 0.2, bw, h * 0.74, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; roundRect(ctx, x + 4, h * 0.3, bw - 8, h * 0.34, 4); ctx.fill();
      for (let k = 0; k < 7; k++) { ctx.fillStyle = rng.pick(PRODUCT); ctx.beginPath(); ctx.arc(x + rng.range(10, bw - 10), h * rng.range(0.5, 0.62), rng.range(5, 10), 0, 7); ctx.fill(); }
      ctx.fillStyle = '#fff7c2'; ctx.fillRect(x + 4, h * 0.22, bw - 8, h * 0.05); }
  },
  salon(ctx, w, h, rng) {
    wallBase(ctx, w, h, '#f3e1d0', '#c79f86'); for (let i = 0; i < 3; i++) { const x = w * (0.1 + i * 0.3); ctx.fillStyle = '#8a6a52'; roundRect(ctx, x - 6, h * 0.12, w * 0.2 + 12, h * 0.5 + 12, 10); ctx.fill();
      const g = ctx.createLinearGradient(x, 0, x + w * 0.2, h); g.addColorStop(0, '#dff3f5'); g.addColorStop(1, '#9fc3cc'); ctx.fillStyle = g; roundRect(ctx, x, h * 0.12 + 6, w * 0.2, h * 0.5, 8); ctx.fill();
      ctx.fillStyle = '#3b2f2f'; roundRect(ctx, x + w * 0.04, h * 0.68, w * 0.12, h * 0.26, 8); ctx.fill(); }
  },
  eatery(ctx, w, h, rng) {
    wallBase(ctx, w, h, '#f5e3bd', '#c39b62');
    ctx.fillStyle = '#b3261e'; roundRect(ctx, w * 0.05, h * 0.06, w * 0.9, h * 0.3, 6); ctx.fill();
    ctx.fillStyle = '#fff3d6'; ctx.font = `700 ${h * 0.075}px ${FONT.kai}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ['陽春麵', '滷肉飯', '餛飩湯', '燙青菜', '貢丸湯', '乾拌麵'].forEach((t, i) => ctx.fillText(t, w * (0.2 + (i % 3) * 0.3), h * (0.14 + Math.floor(i / 3) * 0.13)));
    ctx.fillStyle = '#e9e2d0'; ctx.fillRect(0, h * 0.42, w, h * 0.2); ctx.fillStyle = '#7b5a3a'; ctx.fillRect(0, h * 0.62, w, h * 0.38);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = '#d7d2c4'; roundRect(ctx, w * (0.08 + i * 0.23), h * 0.66, w * 0.16, h * 0.05, 3); ctx.fill(); }
  },
  home(ctx, w, h, rng) { wallBase(ctx, w, h, '#e9dcc0', '#a8936b'); ctx.fillStyle = '#6d5a43'; ctx.fillRect(w * 0.1, h * 0.5, w * 0.35, h * 0.5); ctx.fillStyle = '#c94f3d'; ctx.fillRect(w * 0.6, h * 0.2, w * 0.22, h * 0.3); },
  temple(ctx, w, h, rng) {
    wallBase(ctx, w, h, '#b3261e', '#5c120d'); ctx.fillStyle = '#e8b23a';
    for (let i = 0; i < 3; i++) { roundRect(ctx, w * (0.16 + i * 0.25), h * 0.18, w * 0.18, h * 0.5, 12); ctx.fill(); }
    ctx.fillStyle = '#7a1510'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(w * (0.25 + i * 0.25), h * 0.38, w * 0.05, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#f6d98a'; ctx.fillRect(w * 0.08, h * 0.72, w * 0.84, h * 0.05); ctx.fillStyle = '#8c1d14'; ctx.fillRect(w * 0.06, h * 0.77, w * 0.88, h * 0.23);
  },
};

// front: 'glass' | 'open' | 'shutter' | 'home'.  light: colour of the light spilling into the arcade.
export const SHOPS = {
  bookstore: { name: '知更鳥書店', sub: 'ROBIN BOOKS', v: '書店', front: 'glass', bg: '#1f4d45', fg: '#f6e7c1', accent: '#e9b44c', font: 'serif', backdrop: 'books', light: [1.0, 0.72, 0.42] },
  douhua: { name: '阿滿姨豆花', sub: '古早味・手工', v: '豆花', front: 'open', bg: '#e6d9b8', fg: '#8a2b1d', accent: '#c8502e', font: 'kai', backdrop: 'eatery', light: [1.0, 0.8, 0.5] },
  tea: { name: '青霧茶舖', sub: 'QINGWU TEA', v: '茶', front: 'open', bg: '#2e6b57', fg: '#fff6da', accent: '#f2c230', font: 'sans', backdrop: 'tea', light: [1.0, 0.86, 0.6] },
  breakfast: { name: '日日晨光早餐', sub: '蛋餅・豆漿・飯糰', v: '早餐', front: 'open', bg: '#f2c230', fg: '#b3261e', accent: '#b3261e', font: 'sans', backdrop: 'eatery', light: [1.0, 0.85, 0.6] },
  noodle: { name: '福來麵店', sub: '陽春麵・滷肉飯', v: '麵', front: 'open', bg: '#b3261e', fg: '#fff3d6', accent: '#f2c230', font: 'kai', backdrop: 'eatery', light: [1.0, 0.74, 0.44] },
  fruit: { name: '好時光水果行', sub: '當季鮮果・現切', v: '水果', front: 'open', bg: '#2f8f4e', fg: '#fff9e0', accent: '#f6d743', font: 'sans', backdrop: 'store', light: [1.0, 0.9, 0.72] },
  pharmacy: { name: '永安藥局', sub: '健保特約・處方箋', v: '藥局', front: 'glass', bg: '#d9e8dc', fg: '#157a40', accent: '#1f8a4c', font: 'sans', backdrop: 'pharmacy', light: [0.8, 1.0, 0.9] },
  hardware: { name: '順發五金行', sub: '水電材料・油漆', v: '五金', front: 'open', bg: '#1f4f9a', fg: '#ffffff', accent: '#f2c230', font: 'sans', backdrop: 'hardware', light: [1.0, 0.86, 0.62] },
  mart: { name: '晴天便利店', sub: 'SUNNY MART 24H', v: '晴天', front: 'glass', bg: '#e4e2d6', fg: '#d9541f', accent: '#2f9e77', font: 'sans', backdrop: 'store', light: [0.86, 0.96, 1.0], wide: true },
  claw: { name: '夾夾樂', sub: '選物販賣機', v: '夾娃娃', front: 'open', bg: '#ff5fa2', fg: '#fff7c2', accent: '#5fc9ff', font: 'sans', backdrop: 'claw', light: [1.0, 0.62, 0.86] },
  scooter: { name: '阿明機車行', sub: '保養・補胎・換機油', v: '機車', front: 'open', bg: '#f2c230', fg: '#16181a', accent: '#b3261e', font: 'sans', backdrop: 'hardware', light: [0.9, 0.95, 1.0] },
  salon: { name: '美美髮廊', sub: '洗・剪・燙・染', v: '髮廊', front: 'glass', bg: '#d95d8c', fg: '#ffffff', accent: '#ffe2ef', font: 'sans', backdrop: 'salon', light: [1.0, 0.8, 0.82] },
  lottery: { name: '金旺彩券行', sub: '好運旺旺來', v: '彩券', front: 'glass', bg: '#f2c230', fg: '#b3261e', accent: '#b3261e', font: 'sans', backdrop: 'store', light: [1.0, 0.92, 0.6] },
  grocery: { name: '金泉柑仔店', sub: '菸酒・雜貨・冰品', v: '雜貨', front: 'open', bg: '#8a2b1d', fg: '#f6e7c1', accent: '#e9b44c', font: 'kai', backdrop: 'store', light: [1.0, 0.78, 0.5] },
  laundry: { name: '幸福洗衣', sub: '自助洗衣・烘乾', v: '洗衣', front: 'glass', bg: '#2f7fc1', fg: '#ffffff', accent: '#bfe6ff', font: 'sans', backdrop: 'laundry', light: [0.82, 0.94, 1.0] },
  bakery: { name: '麥香烘焙', sub: '手工麵包・蛋糕', v: '麵包', front: 'glass', bg: '#6b3f22', fg: '#ffe9c2', accent: '#f2a541', font: 'serif', backdrop: 'books', light: [1.0, 0.74, 0.4] },
  clinic: { name: '林小兒科診所', sub: '週一至週六看診', v: '診所', front: 'glass', bg: '#d6e2ec', fg: '#1f5f9e', accent: '#2a6fb0', font: 'sans', backdrop: 'pharmacy', light: [0.85, 0.95, 1.0] },
  rice: { name: '豐年米行', sub: '在地好米', v: '米', front: 'open', bg: '#e2d5b4', fg: '#3a2a1a', accent: '#b3261e', font: 'kai', backdrop: 'hardware', light: [1.0, 0.82, 0.55] },
  photo: { name: '時光照相館', sub: '證件快照・沖印', v: '照相', front: 'glass', bg: '#23323f', fg: '#f2e6c9', accent: '#d9a441', font: 'serif', backdrop: 'salon', light: [1.0, 0.82, 0.6] },
  herb: { name: '回春青草茶', sub: '苦茶・仙草・洛神', v: '青草茶', front: 'open', bg: '#3c7a3a', fg: '#fdf6d8', accent: '#f2c230', font: 'kai', backdrop: 'tea', light: [1.0, 0.86, 0.56] },
};
export const UPPER_SIGNS = [ // tenants upstairs: vertical signs only
  { text: '文心補習班', sub: '國小・國中', bg: '#e6dfc6', fg: '#b3261e', accent: '#1f4f9a' }, { text: '芳療按摩', sub: '2F', bg: '#7b4fa3', fg: '#fff', accent: '#f6d743' },
  { text: '牙醫診所', sub: 'DENTAL', bg: '#dbe6e6', fg: '#1f8a8a', accent: '#1f8a8a' }, { text: '代書事務所', sub: '土地・登記', bg: '#1f4f9a', fg: '#fff', accent: '#f2c230' },
  { text: '民宿', sub: 'B&B', bg: '#2e6b57', fg: '#fff6da', accent: '#f2c230' }, { text: '音樂教室', sub: '鋼琴・小提琴', bg: '#f2c230', fg: '#23323f', accent: '#b3261e' },
  { text: '宮廟金紙', sub: '香燭', bg: '#b3261e', fg: '#f6d98a', accent: '#f6d98a' }, { text: '眼鏡', sub: 'OPTICAL', bg: '#16181a', fg: '#ffffff', accent: '#5fc9ff' },
];
export const COUPLETS = ['風調雨順', '國泰民安', '五穀豐登', '家和萬事興', '平安喜樂', '春滿人間', '歲歲平安', '招財進寶'];
export const rngFor = (seed) => new RNG(seed);
