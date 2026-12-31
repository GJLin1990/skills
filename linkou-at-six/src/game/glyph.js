// 圖案：畫法範本與辨識。座標是螢幕方向（x 向右、y 向下，-1～1）
const arc = (cx, cy, rx, ry, a0, a1, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const T = Math.PI * 2;
const heart = Array.from({ length: 61 }, (_, i) => { const t = i / 60 * T; return [16 * Math.sin(t) ** 3 / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 - 0.1]; });
const star = [0, 2, 4, 1, 3, 0].map(i => { const a = -Math.PI / 2 + i * T / 5 + Math.PI * 4 / 5 * 0; return [Math.cos(a + T * 2 / 5 * 0), Math.sin(a)]; });
export const GLYPHS = {
  line: { name: '晨光', tip: '一直線', p: [[-0.9, 0.25], [0.9, -0.25]] },
  wind: { name: '乘風', tip: '往上的尖尖', p: [[-0.8, 0.6], [0, -0.7], [0.8, 0.6]] },
  circle: { name: '護盾', tip: '一個圓', p: arc(0, 0, 0.85, 0.85, -Math.PI / 2, T - Math.PI / 2) },
  fire: { name: '火花', tip: '三角形', p: [[0, -0.85], [0.88, 0.7], [-0.88, 0.7], [0, -0.85]] },
  spiral: { name: '漩渦', tip: '蚊香一樣的螺旋', p: Array.from({ length: 71 }, (_, i) => { const t = i / 70, a = t * T * 2.4; return [Math.cos(a) * (0.08 + 0.82 * t), Math.sin(a) * (0.08 + 0.82 * t)]; }) },
  bolt: { name: '雷光', tip: '閃電', p: [[0.45, -0.95], [-0.45, 0.05], [0.42, -0.02], [-0.42, 0.95]] },
  heart: { name: '暖心', tip: '一顆心', p: heart },
  star: { name: '流星', tip: '一筆畫的星星', p: star },
};
export const ORDER = ['line', 'wind', 'circle', 'fire', 'spiral', 'bolt', 'heart', 'star'];
export const svgPath = (k) => 'M' + GLYPHS[k].p.map(p => p.map(v => (v * 40 + 50).toFixed(1)).join(' ')).join('L');

