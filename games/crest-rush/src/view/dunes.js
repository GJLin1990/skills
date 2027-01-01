// 沙丘：一道一道的長稜線，迎風面緩、背風面陡。城鎮、神殿、水邊和金字塔腳下是平的。
import { noise2, smooth } from '../sim/world.js';

const ridge = (v) => { const f = v - Math.floor(v); return f < 0.68 ? 0.5 * (f / 0.68) ** 1.4 + 0.5 * smooth(0, 0.72, f) : smooth(1, 0.6, f) ** 0.9 * 0.985; };
export function duneAt(x, z) {
  const far = Math.hypot(x, z * 1.02);
  let k = smooth(150, 235, -z) * smooth(230, 170, x) + 0.85 * smooth(285, 340, far); // 北邊整片都是沙丘，地圖外圍也是
  k *= smooth(96, 150, Math.hypot(x + 150, z + 85) + (z < -150 ? 46 : 0)) * smooth(40, 90, Math.hypot(x + 236, z - 160)) * smooth(36, 84, Math.abs(x - 172));
  if (k < 0.01) return 0;
  const a = (x * 0.64 + z * 0.77) / 78 + 0.62 * noise2(x * 0.0062 + 4, z * 0.0062) + 0.10 * noise2(x * 0.021, z * 0.021 + 3);
  const big = 0.5 + 0.5 * noise2(x * 0.0055 + 7, z * 0.0055 + 2); // 有的一大座、有的矮矮的，不會每一道都一樣高
  return k * (ridge(a) * (5 + 13 * big) + 4 * noise2(x * 0.009, z * 0.009 + 5) - 3);
}
