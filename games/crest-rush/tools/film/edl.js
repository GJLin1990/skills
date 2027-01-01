// 宣傳片的剪接表：b＝第幾拍開始、n＝幾拍（128 BPM，主題曲的拍子）、c＝用哪段素材、at＝素材從第幾格開始
export const FPS = 60;
export const BEAT = 60 / 128;
export const BEATS = 96;
export const TAIL = 1.35; // 最後一拍之後再停一下
export const INTRO = 252; // 最前面的工作室開場動畫（splash.mjs 拍的），播完第一拍才進遊戲畫面
export const TOTAL = INTRO + Math.round((BEATS * BEAT + TAIL) * FPS);
export const sec = (b) => b * BEAT;

const MODE = {
  race: { bg: '#ff4a22', ink: '#fff', name: '競速賽', sub: '甩尾集氮氣，直線一口氣衝出去' },
  item: { bg: '#ffc21f', ink: '#3f2718', name: '道具賽', sub: '八種道具，最後一名也能翻盤' },
  trial: { bg: '#fff7e8', ink: '#3f2718', name: '計時賽', sub: '跟自己最快的影子比' },
  online: { bg: '#2f8fd8', ink: '#fff', name: '多人連線', sub: '唸四位數房號，2～6 人一起玩' },
};
const map = (name, sub, hot) => ({ map: { name, sub, hot } });

export const EDL = [
  { b: 0, n: 4, c: 'chase' },
  { b: 4, n: 2, c: 'wave' },
  { b: 6, n: 2, c: 'rush' },
  { b: 8, n: 4, c: 'rainbow', logo: '可愛動物賽車' },
  { b: 12, n: 4, cast: [['shiba', '狗狗'], ['sparrow', '麻雀'], ['cavy', '天竺鼠'], ['elephant', '大象'], ['bear', '黑熊'], ['cat', '貓咪']], mode: { bg: '#3f2718', ink: '#fff7e8', name: '六隻小動物', sub: '每一隻都有自己的小車' } },
  { b: 16, n: 4, c: 'p_drift', mode: MODE.race },
  { b: 20, n: 4, c: 'p_nitro', mode: MODE.race },
  { b: 24, n: 8, c: 'p_cloud', mode: MODE.item },
  { b: 32, n: 4, c: 'p_ufo', mode: MODE.item },
  { b: 36, n: 4, c: 'p_rice', mode: MODE.item },
  { b: 40, n: 2, c: 'p_ghost', at: 20, mode: MODE.trial },
  { b: 42, n: 2, c: 'ghost', at: 10, mode: MODE.trial },
  { b: 44, n: 4, lobby: 4, mode: MODE.online },
  { b: 48, n: 4, c: 'net', mode: MODE.online },
  { b: 52, n: 4, c: 'm_forest', ...map('螢火森林', '繞著巨木一圈一圈往下衝', '#2f8f3f') },
  { b: 56, n: 4, c: 'm_tale', ...map('愛心童話國', '彩虹雲霄飛車', '#e0487f') },
  { b: 60, n: 4, c: 'm_pixel', ...map('像素大冒險', '躲開魔王的火球', '#d2542a') },
  { b: 64, n: 4, c: 'm_egypt', ...map('流金埃及', '開進大金字塔', '#1b7fa6') },
  { b: 68, n: 4, c: 'p_ruins', ...map('廢墟怪獸街', '大怪獸會從旁邊衝出來', '#6b4bb3') },
  { b: 72, n: 2, c: 'm_city', ...map('花火神社', '煙火，還有金魚隧道', '#d92b78') },
  { b: 74, n: 2, c: 'm_city2', same: true, ...map('花火神社', '煙火，還有金魚隧道', '#d92b78') },
  { b: 76, n: 4, c: 'm_snow', ...map('極光雪國', '極光下滑過冰湖', '#c2374a') },
  { b: 80, n: 4, c: 'm_sea', ...map('浪尖澎湖', '衝上比房子還高的巨浪', '#e2511f') },
  { b: 84, n: 4, c: 'p_finish', at: 30 },
  { b: 88, n: 12, c: 'end', end: true },
];
