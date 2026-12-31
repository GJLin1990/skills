// 六位小動物賽手。數值完全一樣，比的是技術；差別只有長相、車子和聲音。
// color：介面代表色　hull/trim/carbon/neon：儀表與泳圈配色　ring：海上泳圈　size：畫面大小
export const CHARS = [
  {
    id: 'shiba', name: '狗狗', car: '漢堡肉肉號', no: '07', note: '後斗載滿漢堡和肉肉，紅色小皮卡一開過去，整條路都是香味。',
    color: '#f0503a', hull: '#e63b2a', trim: '#fff3df', carbon: '#3a1c14', neon: '#ff7a5e', plate: '狗寶', ring: ['#e63b2a', '#fff3df'], size: 1.2,
  },
  {
    id: 'sparrow', name: '麻雀', car: '雲朵飛機號', no: '22', note: '車頭有螺旋槳、旁邊有小翅膀。跳台飛起來的時候最得意。',
    color: '#ff8a4a', hull: '#4c8df0', trim: '#fffaf4', carbon: '#1f3557', neon: '#8fbcff', ring: ['#4c8df0', '#fffaf4'], size: 1.14,
  },
  {
    id: 'cavy', name: '天竺鼠', car: '胡蘿蔔火箭號', no: '11', note: '一根大胡蘿蔔裝上輪子就出發了。肚子餓的時候，不可以啃車。',
    color: '#ffa94d', hull: '#ff8a2b', trim: '#fff6ea', carbon: '#4a2412', neon: '#ffa24d', ring: ['#ff8a2b', '#8fd457'], size: 1.16,
  },
  {
    id: 'elephant', name: '大象', car: '泡泡浴缸號', no: '64', note: '邊泡澡邊賽車的浴缸車，一路噗嚕噗嚕冒泡泡。',
    color: '#ff8fae', hull: '#ff9fb6', trim: '#fffaf4', carbon: '#4a3040', neon: '#ffb3c7', ring: ['#8fd0ff', '#fffaf4'], size: 1.22,
  },
  {
    id: 'bear', name: '黑熊', car: '蜂蜜大腳號', no: '99', note: '大輪子越野車，後面綁著一罐捨不得吃的蜂蜜。',
    color: '#ffc42e', hull: '#e9a13b', trim: '#fff3d6', carbon: '#3a2418', neon: '#ffc94d', ring: ['#3a2a22', '#ffc42e'], size: 1.2,
  },
  {
    id: 'cat', name: '貓咪', car: '鮪魚罐頭號', no: '88', note: '罐頭改裝的小跑車。開到一半會不會停下來舔毛，要看心情。',
    color: '#39c4cf', hull: '#2bb3c0', trim: '#fff6e6', carbon: '#17343a', neon: '#5fe6ef', ring: ['#2bb3c0', '#ff7a59'], size: 1.2,
  },
];
export const charById = (id) => CHARS.find((c) => c.id === id) ?? CHARS[0];
