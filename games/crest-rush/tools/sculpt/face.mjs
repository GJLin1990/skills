// 貼在東西上的大表情，遠遠就看得到。攤車招牌、埃及、花東的擺飾都用它。
import { hex as H } from './sdf.mjs';
import { T, S, ball, pill, torus } from './hard.mjs';

const { PI } = Math;
const P = (c, rough = 0.5, o) => ({ c: typeof c === 'string' ? H(c) : c, rough, ...o });
const INK = '#33211c';

/** 大表情：遠遠就看得到。o.sleepy 閉著眼睡　o.wow 圓嘴巴　o.grump 皺眉 */
export const face = (y, z, s = 1, o = {}) => {
  const w = 0.2 * s * (o.wide ?? 1);
  const eye = o.sleepy
    ? { g: S(T(torus(0.085 * s, 0.024 * s, 14, 6, PI), w, y - 0.02 * s, z, 0, o.turn ? o.turn * 0.4 : 0, PI)), ...P(INK, 0.4) }
    : { g: S(T(ball(0.085 * s, 14, 10), w, y, z, 0, o.turn ? o.turn * 0.4 : 0, 0, 1, 1.3, 0.5)), ...P(INK, 0.08) };
  return [
    eye,
    ...(o.sleepy ? [] : [{ g: S(T(ball(0.028 * s, 8, 6), w - 0.02 * s, y + 0.045 * s, z + 0.036 * s)), ...P('#ffffff', 0.1, { glow: 0.6 }) }]),
    ...(o.grump ? [{ g: S(T(pill(0.02 * s, 0.11 * s, 3, 7), w * 0.95, y + 0.16 * s, z + 0.02 * s, 0, 0, PI / 2 - 0.35)), ...P(INK, 0.5) }] : []),
    o.wow
      ? { g: T(ball(0.05 * s, 12, 8), 0, y - 0.13 * s, z + 0.02 * s, 0, 0, 0, 0.9, 1.15, 0.4), ...P('#7a2f2a', 0.4) }
      : { g: T(torus(0.07 * s, 0.021 * s, 14, 6, PI), 0, y - (o.grump ? 0.15 : 0.09) * s, z + 0.02 * s, 0, 0, o.grump ? 0 : PI), ...P(INK, 0.4) },
    { g: S(T(ball(0.075 * s, 10, 7), w * 1.75, y - 0.1 * s, z - (o.cheek ?? 0.04) * s, 0, o.turn ?? 0.4, 0, 1.2, 0.72, 0.35)), ...P(o.blush ?? '#ff9a92', 0.6) },
  ];
};
