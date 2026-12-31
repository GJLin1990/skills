// 畫質分級。先依裝置猜一級，跑起來再用動態解析度與「關後製」往下調。
export const TIERS = [
  { level: 0, label: '流暢', dpr: 1, minScale: 0.62, post: false, msaa: 0, waterRings: 92, waterSegs: 108, waterDetail: 0, wake: 256, spray: 1100, sprayGain: 0.3, terrainStep: 2, plants: 160, crowd: 60 },
  { level: 1, label: '均衡', dpr: 1.35, minScale: 0.6, post: true, msaa: 0, waterRings: 124, waterSegs: 144, waterDetail: 1, wake: 384, spray: 2600, sprayGain: 0.6, terrainStep: 1, plants: 420, crowd: 110 },
  { level: 2, label: '精緻', dpr: 1.75, minScale: 0.6, post: true, msaa: 4, waterRings: 172, waterSegs: 200, waterDetail: 1, wake: 512, spray: 6000, sprayGain: 1, terrainStep: 1, plants: 900, crowd: 170 },
];

export function guessTier(gl) {
  let name = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).toLowerCase();
  } catch {
    /* 拿不到就用其他線索 */
  }
  const touch = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (/swiftshader|llvmpipe|software|basic render/.test(name)) return 0;
  if (touch) {
    if (/adreno \(tm\) [2-5]\d\d|mali-g[3-5]\d|mali-t|powervr/.test(name) || cores <= 4) return 0;
    return 1;
  }
  if (/intel|uhd|iris|vega [3-8]\b/.test(name) || cores <= 4) return 1;
  return 2;
}
