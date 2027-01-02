// 環境：三種時段的色彩設定、天空著色、所有材質共用的「空氣感 + 烘焙日照」
import * as THREE from 'three';
import { WORLD_SIZE } from '../sim/world.js';

const D = Math.PI / 180;
const dir = (az, el) => new THREE.Vector3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D));
const c = (h) => new THREE.Color(h);

export const TIMES = {
  day: {
    label: '晴午',
    sun: dir(128, 38),
    sunCol: c('#fff0d2'),
    sunI: 3.6,
    zenith: c('#1f6fc4'),
    mid: c('#5fb0e6'),
    horizon: c('#cfe9f2'),
    glow: c('#fff1cf'),
    glowPow: 0.35,
    ground: c('#6d8b8a'),
    hemi: 1.15,
    deep: c('#063e60'),
    scatter: c('#12808f'),
    sand: c('#ecdfb8'),
    sss: c('#46cdb4'),
    cloud: c('#ffffff'),
    cloudShade: c('#a9c0d2'),
    cover: 0.7,
    fog: 0.0013,
    exposure: 1.0,
    night: 0,
  },
  dusk: {
    label: '夕照',
    sun: dir(104, 9),
    sunCol: c('#ffb061'),
    sunI: 4.0,
    zenith: c('#3a55a0'),
    mid: c('#c27a96'),
    horizon: c('#ffb27a'),
    glow: c('#ff9a4a'),
    glowPow: 1.0,
    ground: c('#6b4a58'),
    hemi: 1.15,
    deep: c('#16356a'),
    scatter: c('#3f86a8'),
    sand: c('#d8a98a'),
    sss: c('#ff9d6b'),
    cloud: c('#ffc79a'),
    cloudShade: c('#7a5a8c'),
    cover: 0.66,
    fog: 0.0016,
    exposure: 1.0,
    night: 0.25,
  },
  night: {
    label: '花火夜',
    sun: dir(118, 27),
    sunCol: c('#a9c6ff'),
    sunI: 2.9,
    zenith: c('#0e1d4c'),
    mid: c('#20427e'),
    horizon: c('#4a78ae'),
    glow: c('#6f93cf'),
    glowPow: 0.3,
    ground: c('#26375a'),
    hemi: 2.3,
    deep: c('#07284c'),
    scatter: c('#0b4f6c'),
    sand: c('#4f7290'),
    sss: c('#19c8d8'),
    cloud: c('#4f659a'),
    cloudShade: c('#1c2b56'),
    cover: 0.62,
    fog: 0.0014,
    exposure: 1.25,
    night: 1,
    fill: c('#a8a6b0'), // 車手身上的補光，晚上也看得清楚表情
  },
};

/** 陸地地圖各自的天色：蓋在 TIMES 上面 */
const LAND = {
  forest: {
    day: { sun: dir(140, 46), sunCol: c('#fff0c8'), sunI: 3.5, zenith: c('#2f82d2'), mid: c('#7fc4ea'), horizon: c('#e2f0d8'), ground: c('#6b8a45'), hemi: 1.3, fog: 0.0024, cover: 0.55 },
    dusk: { sun: dir(112, 24), sunCol: c('#ffb768'), sunI: 3.8, zenith: c('#4766ac'), mid: c('#d59a8c'), horizon: c('#ffd09a'), ground: c('#7c6a42'), hemi: 1.25, fog: 0.0028, night: 0.3 },
    night: { sun: dir(118, 40), sunI: 2.5, zenith: c('#101f4c'), mid: c('#22527e'), horizon: c('#4a848c'), ground: c('#345a40'), hemi: 2.1, fog: 0.0022, fill: c('#b2aeb0') },
  },
  city: {
    day: { label: '夏日午後', sun: dir(140, 46), sunCol: c('#ffeed0'), sunI: 3.3, zenith: c('#2a7ed6'), mid: c('#7cc2ee'), horizon: c('#e6f1f0'), glow: c('#fff0cc'), ground: c('#8a8468'), hemi: 1.25, cloud: c('#ffffff'), cloudShade: c('#a9bdd6'), fog: 0.0016, cover: 0.5 },
    dusk: { label: '夕涼', sun: dir(112, 22), sunCol: c('#ffab66'), sunI: 2.5, zenith: c('#27326f'), mid: c('#94587e'), horizon: c('#e89a68'), glow: c('#ffa860'), ground: c('#7c5a50'), hemi: 1.05, cloud: c('#ffcaa8'), cloudShade: c('#8a6a9a'), fog: 0.0021, night: 0.7, fill: c('#6e5e5c') },
    // 夜市的夜：天和林子沉下去，光只從燈籠和攤子裡透出來；車手身上另外有補光（fill），再暗也看得到臉
    night: { label: '花火夜', sun: dir(118, 42), sunCol: c('#b4c0ff'), sunI: 0.95, zenith: c('#060a20'), mid: c('#0f1a42'), horizon: c('#29264c'), glow: c('#ff9a5a'), glowPow: 0.2, ground: c('#3a2f3c'), hemi: 1.05, fill: c('#e6d2c8'), cloud: c('#232a54'), cloudShade: c('#0b0f2a'), fog: 0.0023, cover: 0.34, exposure: 1.25 },
  },
  tale: {
    day: { sun: dir(140, 44), sunCol: c('#ffe2ba'), sunI: 2.9, zenith: c('#2f66bd'), mid: c('#6f9fdc'), horizon: c('#c9a6d6'), glow: c('#ffd2a8'), ground: c('#6d7a66'), hemi: 1.0, cloud: c('#ffeef0'), cloudShade: c('#a58cc6'), fog: 0.0015, cover: 0.55, exposure: 0.95 },
    dusk: { sun: dir(112, 25), sunCol: c('#ffc08a'), sunI: 3.5, zenith: c('#7480da'), mid: c('#e6a0cc'), horizon: c('#ffd6b8'), glow: c('#ffb070'), ground: c('#a87f8c'), hemi: 1.3, cloud: c('#ffd9d6'), cloudShade: c('#b586c0'), fog: 0.0021, night: 0.35 },
    night: { sun: dir(118, 42), sunCol: c('#cdbdff'), sunI: 1.8, zenith: c('#15124a'), mid: c('#3d3286'), horizon: c('#8f68b8'), glow: c('#ffb0e0'), ground: c('#4a3a68'), hemi: 2.0, fill: c('#9a8aa8'), cloud: c('#7a62b0'), cloudShade: c('#2c2460'), fog: 0.0021, exposure: 1.18 },
  },
};
LAND.egypt = {
  day: { sun: dir(26, 42), sunCol: c('#ffeec6'), sunI: 3.6, zenith: c('#2678c8'), mid: c('#7cc0e6'), horizon: c('#f8e9cb'), glow: c('#ffe2a8'), glowPow: 0.5, ground: c('#b6935e'), hemi: 1.22, cloud: c('#fffaf0'), cloudShade: c('#c4bfca'), fog: 0.0014, cover: 0.34 },
  dusk: { sun: dir(-34, 17), sunCol: c('#ffc892'), sunI: 3.5, zenith: c('#5468bc'), mid: c('#e39a94'), horizon: c('#ffd9ac'), glow: c('#ffbc74'), ground: c('#9a7048'), hemi: 1.3, cloud: c('#ffd8b0'), cloudShade: c('#a0749a'), fog: 0.0018, night: 0.32, cover: 0.42, fill: c('#5a5048') },
  night: { sun: dir(24, 42), sunCol: c('#b4caff'), sunI: 2.7, zenith: c('#131f5c'), mid: c('#2d5096'), horizon: c('#7f92c0'), glow: c('#b8c0e8'), ground: c('#6c6070'), hemi: 2.3, fog: 0.0015, cover: 0.36, fill: c('#b4aeb0') },
};
// 廢墟：藍綠帶紫的薄暮，遠處起霧；陰陰的，但路燈和月亮夠亮，看得清楚每個人的臉
LAND.ruins = {
  day: { label: '大霧', sun: dir(-40, 44), sunCol: c('#dfe3d2'), sunI: 1.9, zenith: c('#5d6a6e'), mid: c('#8b9891'), horizon: c('#c3cbb8'), glow: c('#e6e6c8'), glowPow: 0.35, ground: c('#5c6058'), hemi: 1.6, cloud: c('#aab3aa'), cloudShade: c('#5d686a'), fog: 0.0048, mist: 0.026, cover: 0.95, night: 0.3, fill: c('#77736e') },
  dusk: { label: '起霧的月夜', sun: dir(-36, 34), sunCol: c('#c4dccb'), sunI: 2.3, zenith: c('#0e1830'), mid: c('#274450'), horizon: c('#86ac8e'), glow: c('#dcecb0'), glowPow: 0.4, ground: c('#415247'), hemi: 1.95, cloud: c('#50685f'), cloudShade: c('#16232e'), fog: 0.0044, mist: 0.024, cover: 0.72, night: 0.85, fill: c('#b0a8a4') },
  night: { label: '紅月亮', sun: dir(-36, 30), sunCol: c('#ffb49c'), sunI: 2.3, zenith: c('#1c0a1e'), mid: c('#4e1f34'), horizon: c('#a85348'), glow: c('#ff8a5c'), glowPow: 0.5, ground: c('#4a2c38'), hemi: 1.9, cloud: c('#6e3240'), cloudShade: c('#26101f'), fog: 0.0042, mist: 0.020, cover: 0.62, fill: c('#b8a8a8') },
};
// 極光雪國：雪會反光，夜裡也亮；月亮掛在鏡頭後面偏右，動物的臉都吃得到光
LAND.snow = {
  day: { label: '雪晴', sun: dir(-34, 36), sunCol: c('#fff0d4'), sunI: 3.0, zenith: c('#2a74c6'), mid: c('#7dbdea'), horizon: c('#e4f0f8'), glow: c('#fff0d0'), glowPow: 0.45, ground: c('#a8bcd8'), hemi: 1.15, cave: 0.85, cloud: c('#ffffff'), cloudShade: c('#b4c6de'), fog: 0.0015, cover: 0.5, exposure: 1.06 },
  dusk: { label: '粉紅暮色', sun: dir(-44, 19), sunCol: c('#ffc4a8'), sunI: 2.9, zenith: c('#3f57b4'), mid: c('#b48ccc'), horizon: c('#ffc9c4'), glow: c('#ffb59a'), glowPow: 0.7, ground: c('#8d86b4'), hemi: 1.05, cloud: c('#ffd2d0'), cloudShade: c('#9a80b8'), fog: 0.0017, night: 0.4, cover: 0.4, fill: c('#5c565c'), cave: 0.75, aurora: 0.55 },
  night: { label: '極光夜', sun: dir(-32, 40), sunCol: c('#cfe0ff'), sunI: 2.2, zenith: c('#0a1440'), mid: c('#163a6c'), horizon: c('#4f8fa4'), glow: c('#a8e8d8'), glowPow: 0.3, ground: c('#5a6a9c'), hemi: 1.75, cloud: c('#3e5a8c'), cloudShade: c('#142048'), fog: 0.0015, cover: 0.2, fill: c('#a8a4aa'), exposure: 1.12, cave: 0.42, aurora: 1 },
};
// 像素大冒險：一路開到火山那一帶，天色慢慢換成 mood 裡的紅色，破關以後再回到藍天（stage.js）
LAND.pixel = {
  day: { label: '大晴天', sun: dir(-28, 46), sunCol: c('#fff2d2'), sunI: 3.3, zenith: c('#2f7fe0'), mid: c('#6fb8f4'), horizon: c('#d2efff'), glow: c('#fff0c0'), glowPow: 0.35, ground: c('#8fae62'), hemi: 1.3, cave: 0.95, cloud: c('#ffffff'), cloudShade: c('#c4d8f4'), fog: 0.0013, cover: -1, exposure: 0.94 },
  dusk: { label: '夕陽', sun: dir(-34, 20), sunCol: c('#ffc890'), sunI: 3.2, zenith: c('#5a63c8'), mid: c('#e898a8'), horizon: c('#ffd3a0'), glow: c('#ffb868'), glowPow: 0.6, ground: c('#9a7a5a'), hemi: 1.25, cave: 0.95, cloud: c('#ffe0c8'), cloudShade: c('#b488b0'), fog: 0.0015, cover: -1, night: 0.35, fill: c('#5a5250') },
  night: { label: '星星夜', sun: dir(-30, 44), sunCol: c('#b4c6ff'), sunI: 1.25, zenith: c('#0a0e38'), mid: c('#1b2668'), horizon: c('#4a559c'), glow: c('#98a8e4'), glowPow: 0.25, ground: c('#37426a'), hemi: 1.25, cave: 0.75, cloud: c('#454f88'), cloudShade: c('#1c2150'), fog: 0.0015, cover: -1, fill: c('#a8a6b4'), exposure: 1.06 },
};
const FIRE = { zenith: c('#241a4a'), mid: c('#5c3a7a'), horizon: c('#f08a6a'), glow: c('#ffa860'), sunCol: c('#ffe0c8'), ground: c('#8a6078'), sky: c('#b9a2c8') };
/** 火山那一帶的天色：k = 0 原本的天空，1 全紅 */
export function moodTime(t, k) {
  U.uZenith.value.copy(t.zenith).lerp(FIRE.zenith, k);
  U.uMid.value.copy(t.mid).lerp(FIRE.mid, k);
  U.uHorizon.value.copy(t.horizon).lerp(FIRE.horizon, k);
  U.uGlow.value.copy(t.glow).lerp(FIRE.glow, k);
  U.uSunCol.value.copy(t.sunCol).lerp(FIRE.sunCol, k).multiplyScalar(t.sunI * (1 - 0.22 * k));
  U.uMood.value = k;
  U.uHemi.value.copy(U.uMid.value).lerp(U.uHorizon.value, 0.5).multiplyScalar(t.night > 0.5 ? 1.1 : t.hemi);
  return FIRE;
}
const NONE = new THREE.Color(0, 0, 0);
export const timeOf = (map, key) => ({ ...TIMES[key], ...LAND[map]?.[key] });

/** 全域共用 uniform：水、天空、地形、摩托全部指向同一份 */
export const U = {
  uTime: { value: 0 },
  uMood: { value: 0 },
  uSun: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color() },
  uZenith: { value: new THREE.Color() },
  uMid: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uGlowPow: { value: 1 },
  uFog: { value: 0.001 },
  uNight: { value: 0 },
  uMist: { value: 0 },
  uQuake: { value: new THREE.Vector4() }, // 廢墟怪獸拍地板，見 QUAKE_GLSL
  uNoise: { value: null },
  uFine: { value: null }, // 近看的細紋（textures.js 的 fineData），只有用到的地圖才會做
  uDet: { value: 0 }, // 這張地圖要不要把細紋畫上去
  uSea: { value: null },
  uCloud: { value: new THREE.Color() },
  uCloudShade: { value: new THREE.Color() },
  uCover: { value: 0.5 },
  uAurora: { value: 0 }, // 極光多亮；0 = 沒有
  uHemi: { value: new THREE.Color() },
  uFill: { value: new THREE.Color(0) }, // 夜裡打在車手身上的補光
};

export function applyTime(t) {
  U.uMood.value = 0;
  U.uSun.value.copy(t.sun);
  U.uSunCol.value.copy(t.sunCol).multiplyScalar(t.sunI);
  U.uZenith.value.copy(t.zenith);
  U.uMid.value.copy(t.mid);
  U.uHorizon.value.copy(t.horizon);
  U.uGlow.value.copy(t.glow);
  U.uGlowPow.value = t.glowPow;
  U.uFog.value = t.fog;
  U.uNight.value = t.night;
  U.uMist.value = t.mist ?? 0;
  U.uCloud.value.copy(t.cloud);
  U.uCloudShade.value.copy(t.cloudShade);
  U.uCover.value = t.cover;
  U.uAurora.value = t.aurora ?? 0;
  U.uFill.value.copy(t.fill ?? NONE);
  U.uHemi.value.copy(t.mid).lerp(t.horizon, 0.5).multiplyScalar(t.night > 0.5 ? 1.1 : t.hemi);
}

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSun, uSunCol, uZenith, uMid, uHorizon, uGlow;
uniform float uGlowPow, uFog, uMist, uNight, uTime;
vec3 skyBase(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uMid, 1.0 - exp(-h * 9.0));
  col = mix(col, uZenith, 1.0 - exp(-h * 2.6));
  float s = max(dot(d, uSun), 0.0);
  float low = exp(-h * 5.0);
  col += uGlow * uGlowPow * (pow(s, 5.0) * 0.34 * low + pow(s, 28.0) * 0.32);
  return col;
}
vec3 aerial(vec3 col, vec3 toFrag, float dist) {
  col = min(max(vec3(0.0), col), vec3(10.0)); // 三角形只蓋到半格時，插值會跑出範圍：變成負的、或亮到一百多，光暈會把那一格放大成一閃
  float od = pow(dist * uFog, 1.35);
  if (uMist > 0.0) { // 貼著地面的薄霧：越低越濃，近的地方留清楚
    vec2 w = cameraPosition.xz + toFrag.xz;
    float y = max(cameraPosition.y + toFrag.y, 0.0), k = 0.5 * (exp(-y * 0.20) + exp(-max(cameraPosition.y, 0.0) * 0.20));
    od += uMist * max(dist - 16.0, 0.0) * exp(-dist * 0.004) * k * (0.9 + 0.5 * sin(w.x * 0.047 + uTime * 0.11) * sin(w.y * 0.053 - uTime * 0.08));
  }
  float f = 1.0 - exp(-od);
  vec3 d = normalize(vec3(toFrag.x, max(toFrag.y, 0.0) + 0.035, toFrag.z));
  return mix(col, skyBase(d), f);
}
`;

/**
 * 極光：幾片從高空垂下來的光幕。光幕在天上是一條彎彎的長線，底邊整齊、往上慢慢散掉；
 * 底邊偏粉紫、中間綠、最上面偏紫紅，一條一條的直紋慢慢飄。只會慢慢變，不會閃。
 */
export const AURORA_GLSL = /* glsl */ `
uniform float uAurora;
vec3 curtain(vec3 d, vec2 n, float c, float seed, float tall) {
  vec2 e = vec2(-n.y, n.x);
  float dn = dot(d.xz, n);
  if (dn < 0.03) return vec3(0.0);
  float t = c / dn, x = 0.0;
  for (int i = 0; i < 2; i++) { // 光幕是彎的：先猜一個距離，再照那裡彎多少修正
    x = t * dot(d.xz, e);
    t = (c + 0.62 * sin(x * 0.62 + seed + uTime * 0.045) + 0.30 * sin(x * 1.47 - uTime * 0.062 + seed * 2.3) + 0.11 * sin(x * 3.3 + uTime * 0.05 + seed)) / dn;
  }
  float z = t * d.y - 1.0; // 比底邊高多少
  float far = smoothstep(26.0, 9.0, t);
  if (z < -0.06 || far <= 0.0) return vec3(0.0);
  float big = texture2D(uNoise, vec2(x * 0.021 + seed * 0.13 + uTime * 0.0006, seed * 0.37)).r;
  float ray = texture2D(uNoise, vec2(x * 0.20 + uTime * 0.0022, seed * 0.61 + 0.2)).b * 0.62 + texture2D(uNoise, vec2(x * 0.53 - uTime * 0.0016, seed * 0.23)).b * 0.38;
  float H = tall * (0.45 + 1.05 * ray) * (0.6 + 0.8 * big);
  float body = smoothstep(-0.05, 0.09, z) * exp(-max(z, 0.0) / H);
  float a = body * (0.30 + 1.10 * smoothstep(0.28, 0.72, ray)) * smoothstep(0.30, 0.58, big) * far;
  float k = clamp(z / (H * 2.4), 0.0, 1.0);
  vec3 col = mix(vec3(0.16, 1.00, 0.50), vec3(0.12, 0.72, 0.80), smoothstep(0.10, 0.42, k));
  col = mix(col, vec3(0.62, 0.26, 0.92), smoothstep(0.36, 0.95, k));
  col = mix(vec3(0.95, 0.34, 0.66), col, smoothstep(-0.02, 0.13, z));
  return col * a;
}
vec3 aurora(vec3 d) {
  if (d.y < 0.015) return vec3(0.0);
  vec3 s = curtain(d, normalize(vec2(-0.25, -1.0)), 3.3, 1.0, 0.95) * 0.95;
  s += curtain(d, normalize(vec2(0.35, 1.0)), 3.9, 4.0, 1.0) * 0.9;
  s += curtain(d, normalize(vec2(-1.0, 0.18)), 4.3, 7.0, 1.15) * 0.8;
  s += curtain(d, normalize(vec2(1.0, -0.30)), 3.6, 11.0, 0.9) * 0.8;
  return s * smoothstep(0.015, 0.10, d.y) * uAurora;
}
`;

export const SEA_GLSL = /* glsl */ `
uniform sampler2D uSea;
vec4 seaMap(vec2 xz) { return texture2D(uSea, (xz / ${(WORLD_SIZE * 1.0).toFixed(1)} + 0.5) * ${(415 / 416).toFixed(6)} + ${(0.5 / 416).toFixed(6)}); }
float sunShade(vec3 w) {
  float h = seaMap(w.xz).a;
  return smoothstep(h - 1.6, h + 0.7, w.y);
}
`;

// 車子擋在鏡頭正前方時整台一起淡出。一定要整台同一個濃度：照距離一點一點挖掉，會看到模型裡面是空的，像破圖
// uFade：x 濃度（1 完整）、y 整台微微發亮
const FADE = { value: new THREE.Vector2(1, 0) };
const DISSOLVE = /* glsl */ `if (uFade.x < 0.995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > uFade.x) discard;`;
/** 同一個材質、同一支著色器，但是濃度自己管；每台車各用一份 */
export function fadeTwin(mat, uFade) {
  const m = mat.clone();
  m.onBeforeCompile = (sh, r) => {
    mat.onBeforeCompile(sh, r);
    sh.uniforms.uFade = uFade;
  };
  m.customProgramCacheKey = mat.customProgramCacheKey;
  return m;
}

/** 依照細紋的高低（公尺）把法線推歪，光照下去才有凹凸。寫成巨集，省得搬函式 */
const RELIEF = /* glsl */ `
#define relief(h, k) { vec3 rp = -vViewPosition, rx = dFdx(rp), ry = dFdy(rp), r1 = cross(ry, normal), r2 = cross(normal, rx); float rd = dot(rx, r1); vec3 rn = abs(rd) * normal - (k) * sign(rd) * (dFdx(h) * r1 + dFdy(h) * r2); float rl = dot(rn, rn); if (rl > 1e-20 && rl < 1e20) normal = rn / sqrt(rl); }`;

/** 拍完地板後的餘震 [第幾秒, 多大] */
export const AFTER = [[0.65, 0.66], [1.35, 0.46]];

/** 地板被拍了一下：一圈隆起來的波浪從震央往外跑。uQuake：震央 x、z、跑到多遠、多高（公尺）。路面、地形、房子、車子都用同一個公式，才會一起動 */
export const QUAKE_GLSL = /* glsl */ `
uniform vec4 uQuake;
float quake(vec2 p) {
  if (uQuake.w < 0.004) return 0.0;
  float d = length(p - uQuake.xy) - uQuake.z;
  if (d > 15.0) return 0.0;
  return uQuake.w * (d > 0.0 ? exp(-d * d * 0.018) : exp(d * 0.021)) * cos(d * 0.52) * clamp((170.0 - uQuake.z) / 50.0, 0.0, 1.0); // 像抖地毯：最前面那一波最高，後面拖著長長的餘波
}
// 貼在路面上的影子和胎痕：多浮起來一點點，波浪經過時才不會被路面吃掉
float quakeTop(vec2 p) { float q = quake(p); return q + 0.24 * min(1.0, abs(q) * 4.0); }
`;

/** 讓內建 PBR 材質也吃烘焙日照與大氣透視。extra 可再插入自訂片段 */
export function patchMaterial(mat, extra = {}) {
  mat.onBeforeCompile = (sh) => {
    for (const k of ['uSun', 'uSunCol', 'uZenith', 'uMid', 'uHorizon', 'uGlow', 'uGlowPow', 'uFog', 'uMist', 'uNight', 'uTime', 'uSea', 'uNoise', 'uFine', 'uDet', 'uFill', 'uQuake']) sh.uniforms[k] = U[k];
    if (extra.fade) sh.uniforms.uFade = FADE;
    Object.assign(sh.uniforms, extra.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\n${QUAKE_GLSL}\n${extra.vertPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${extra.begin ?? ''}`)
      .replace(
        '#include <project_vertex>',
        `${extra.vert ?? ''}
        vec4 wpos4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpos4 = instanceMatrix * wpos4;
        #endif
        wpos4 = modelMatrix * wpos4;
        vWPos = wpos4.xyz;
        #include <project_vertex>
        { float qh = quake(wpos4.xz); if (qh != 0.0) { mvPosition.xyz += viewMatrix[1].xyz * qh; gl_Position = projectionMatrix * mvPosition; } }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nuniform sampler2D uNoise, uFine; uniform vec3 uFill; uniform float uDet;\n${SKY_GLSL}\n${SEA_GLSL}\n${extra.fragPars ?? ''}
${extra.fade ? 'uniform vec2 uFade;' : ''}`)
      .replace('#include <clipping_planes_fragment>', extra.fade ? DISSOLVE : '#include <clipping_planes_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${extra.color ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${extra.normal ? `${RELIEF}\n${extra.normal}` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${extra.rough ?? ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${extra.metal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${extra.emissive ?? ''}`)
      .replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sunShade(vWPos);',
        ),
      )
      // 金屬和糖果的反光只有一兩個像素卻亮到幾百倍，光暈會把它炸成一格白閃
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(3.0)); reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(3.0));')
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        ${extra.fade ? 'gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.97, 0.90), uFade.y);' : ''}
        { vec3 tf = vWPos - cameraPosition; float dd = length(tf); gl_FragColor.rgb = aerial(gl_FragColor.rgb, tf / dd, dd); }`,
      );
  };
  mat.userData.fade = !!extra.fade;
  mat.customProgramCacheKey = () => (extra.key ?? 'std') + (mat.type ?? '');
  return mat;
}

export class Sky {
  constructor() {
    const geo = new THREE.SphereGeometry(1, 40, 24);
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { ...U },
      vertexShader: /* glsl */ `
        varying vec3 vD;
        void main() {
          vD = position;
          vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 500.0, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD;
        uniform sampler2D uNoise;
        uniform vec3 uCloud, uCloudShade;
        uniform float uCover;
        ${SKY_GLSL}
        ${AURORA_GLSL}
        float dens(vec2 p) {
          float a = texture2D(uNoise, p).r;
          float b = texture2D(uNoise, p * 2.7 + 0.31).b;
          return a * 0.74 + b * 0.32;
        }
        void main() {
          vec3 d = normalize(vD);
          vec3 col = skyBase(vec3(d.x, max(d.y, 0.0), d.z));
          float s = max(dot(d, uSun), 0.0);
          if (uNight > 0.1 && d.y > 0.0) {
            // 星星：用球面格子撒點，亮度微微閃爍
            vec3 g = floor(d * 190.0);
            float r = fract(sin(dot(g, vec3(12.98, 78.23, 37.71))) * 43758.5);
            vec3 q = fract(d * 190.0) - 0.5;
            float st = smoothstep(0.32, 0.0, length(q)) * step(0.9965, r);
            col += st * (0.6 + 0.4 * sin(uTime * 2.0 + r * 900.0)) * smoothstep(0.02, 0.3, d.y) * uNight * 1.6;
          }
          if (uAurora > 0.0) col += aurora(d);
          if (d.y > 0.004 && uCover >= 0.0) { // 負的 = 這張地圖有自己的雲
            vec2 p = d.xz / (d.y + 0.16) * 0.085 + uTime * vec2(0.00022, 0.0001);
            float c = dens(p);
            float edge = 1.0 - uCover * 0.62;
            float a = smoothstep(edge - 0.02, edge + 0.17, c);
            float lit = dens(p + uSun.xz * 0.012);
            float sh = clamp((c - lit) * 4.5 + 0.55, 0.0, 1.0);
            vec3 cc = mix(uCloudShade, uCloud, sh);
            cc += uGlow * pow(s, 8.0) * 0.55 * (1.0 - a * 0.6);
            col = mix(col, cc, a * smoothstep(0.004, 0.16, d.y) * 0.92);
          }
          // 遠方海平線上堆起來的積雲：底平、頂蓬，受光面亮
          if (d.y > 0.0 && d.y < 0.30 && uCover >= 0.0) {
            float az = atan(d.x, d.z) * 0.1591549 + uTime * 0.00004; // 一圈 = 1，倍率用整數才沒有接縫
            float big = textureLod(uNoise, vec2(az * 3.0 + 0.13, 0.37), 2.0).r;
            float top = 0.015 + 0.24 * smoothstep(0.42, 0.70, big);
            vec2 q = vec2(az * 9.0, d.y * 1.5);
            float puff = textureLod(uNoise, q, 1.0).r * 0.70 + textureLod(uNoise, q * 3.0 + 0.2, 1.0).r * 0.30;
            vec2 o = vec2(clamp(uSun.x, -1.0, 1.0) * 0.010, 0.014);
            float up = textureLod(uNoise, q + o, 1.0).r * 0.70 + textureLod(uNoise, (q + o) * 3.0 + 0.2, 1.0).r * 0.30;
            float a = smoothstep(0.0, 0.17, puff - 0.20 - 0.46 * d.y / top) * smoothstep(0.010, 0.035, d.y);
            float lit = clamp(0.40 + (puff - up) * 4.2 + d.y / top * 0.42, 0.0, 1.0);
            vec3 cc = mix(mix(uCloudShade, uHorizon, 0.5), uCloud, lit) + uGlow * pow(s, 6.0) * 0.4;
            col = mix(col, cc, a * 0.82 * (1.0 - 0.9 * min(1.0, uAurora * 1.6)));
          }
          // 太陽 / 月亮
          float disc = smoothstep(0.99958, 0.99975, dot(d, uSun));
          float halo = pow(s, 900.0) * 0.8;
          col += uSunCol * mix(5.0, 1.8, uNight) * disc + uSunCol * halo * 0.6;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5; // 不透明物之後畫，靠深度測試省填充
  }
}
