// 六位賽手。persona 影響 AI 風格；stats 差異很小，手感差別大於強弱。
// color：介面代表色　hull/trim/carbon：車體塗裝　suit：賽車服
export const CHARS = [
  { id: 'hound', name: '獵犬', no: '07', note: '直線一咬住就不放', color: '#ff4a22', hull: '#e0341a', trim: '#f5f7f8', carbon: '#14181c', neon: '#ff5a2a', suit: '#15191d', gear: 'hound', stats: { speed: 1.012, turn: 0.97, nitro: 1.0 }, persona: { drift: 0.55, nitro: 0.7, line: 0.4 } },
  { id: 'magpie', name: '藍鵲', no: '22', note: '過彎輕快，長尾從不亂', color: '#3b8bff', hull: '#1550d6', trim: '#f5f7f8', carbon: '#10151c', neon: '#38b0ff', suit: '#122b5e', gear: 'magpie', stats: { speed: 0.996, turn: 1.06, nitro: 1.0 }, persona: { drift: 0.9, nitro: 0.5, line: -0.5 } },
  { id: 'basalt', name: '玄武', no: '64', note: '穩如岩柱，怎麼撞都不歪', color: '#3fd18a', hull: '#27332e', trim: '#3fd18a', carbon: '#111614', neon: '#4dffa6', suit: '#1c2521', gear: 'basalt', stats: { speed: 1.0, turn: 1.0, nitro: 0.985 }, persona: { drift: 0.35, nitro: 0.35, line: 1.2 } },
  { id: 'ink', name: '墨影', no: '11', note: '氮氣噴得又急又兇', color: '#ff4f9a', hull: '#1d1830', trim: '#ff3d8f', carbon: '#100e18', neon: '#ff5aa8', suit: '#191526', gear: 'ink', stats: { speed: 0.99, turn: 1.01, nitro: 1.045 }, persona: { drift: 0.5, nitro: 1.0, line: -1.4 } },
  { id: 'thorn', name: '黑棘', no: '99', note: '專搶內線，靠近就被扎', color: '#9a7bff', hull: '#5a2fd0', trim: '#14121c', carbon: '#121019', neon: '#a88bff', suit: '#17141f', gear: 'thorn', stats: { speed: 1.006, turn: 1.0, nitro: 1.0 }, persona: { drift: 0.7, nitro: 0.6, line: 0.0 } },
  { id: 'crab', name: '橫行', no: '88', note: '側著車身過彎的甩尾高手', color: '#ffc21f', hull: '#ffb400', trim: '#14181c', carbon: '#15181b', neon: '#ffd24a', suit: '#2a2320', gear: 'crab', stats: { speed: 0.998, turn: 1.04, nitro: 1.0 }, persona: { drift: 1.0, nitro: 0.45, line: 0.9 } },
];
export const charById = (id) => CHARS.find((c) => c.id === id) ?? CHARS[0];
