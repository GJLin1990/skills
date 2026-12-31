// 烘焙好的硬表面模型（車、配件、場景道具）與它們共用的材質
import * as THREE from 'three';
import bin from '../assets/cars.bin?inline';
import props from '../assets/props.bin?inline';
import { unpack, geometry } from './models.js';
import { patchMaterial } from './env.js';

/** 街燈打在牆上的顏色與隨高度衰減 */
export const STREET = { value: new THREE.Vector4(0, 0, 0, 0.1) };
let models;
let geos;
let mat;
let mat2;

/** 頂點上帶粗糙、金屬、發光參數的共用材質：車、道具、建築都用這一個 */
export function solidMaterial(double = false) {
  if (double) {
    if (!mat2) {
      mat2 = make();
      mat2.side = THREE.DoubleSide;
    }
    return mat2;
  }
  return (mat ??= make());
}
/** 賽車用的：太靠近鏡頭會淡出 */
let mat3;
export const kartMaterial = () => (mat3 ??= make({ key: 'kart', fade: true }));
const make = (more) =>
  patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), {
    key: 'solid',
    vertPars: 'attribute vec4 surf; varying vec3 vSurf; varying float vKid, vLeaf; uniform float uTime; float h1(float n) { return fract(sin(n) * 43758.5453); }',
    // surf.w：0 用自己的顏色，0.5 吃每個實例的顏色，1 再加上隨風搖
    begin: /* glsl */ `vSurf = surf.xyz; vKid = 0.4;
      #ifdef USE_INSTANCING
        vKid = 0.0;
        // 夜裡每棟樓、每一層的燈各自有開有關
        if (position.y > 3.6) vSurf.z *= mix(0.07, 1.0, step(0.52, h1(floor(position.y / 3.05) * 7.13 + floor(instanceMatrix[3].x * 3.0) * 1.37 + floor(instanceMatrix[3].z * 3.0) * 2.11 + sign(position.x) * 0.7)));
      #endif
      vLeaf = step(0.75, surf.w);
      #if defined(USE_INSTANCING_COLOR)
        if (surf.w < 0.25) vColor.rgb = color.rgb;
      #endif
      #ifdef USE_INSTANCING
        if (surf.w > 0.75) transformed.xz += vec2(sin(uTime * 1.3 + instanceMatrix[3].x), cos(uTime * 1.1 + instanceMatrix[3].z)) * 0.012 * max(position.y, 0.0);
      #endif`,
    fragPars: 'varying vec3 vSurf; varying float vKid, vLeaf; uniform vec4 uStreet;',
    // 樹葉：大片明暗加上細碎的葉隙，放大了也不會像光滑的氣球
    color: /* glsl */ `if (vLeaf > 0.5) {
      vec3 nw = abs(cross(dFdx(vWPos), dFdy(vWPos)));
      float ny = smoothstep(0.45, 0.75, nw.y / max(length(nw), 1e-6));
      vec2 q0 = vWPos.xz, q1 = vec2(vWPos.x + vWPos.z * 0.8, vWPos.y);
      float a = mix(texture2D(uNoise, q1 * 0.085).b, texture2D(uNoise, q0 * 0.085).b, ny);
      float b = mix(texture2D(uNoise, q1 * 0.33 + 0.2).b, texture2D(uNoise, q0 * 0.33 + 0.2).b, ny);
      diffuseColor.rgb *= 0.66 + 0.42 * a + 0.34 * smoothstep(0.30, 0.72, b);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.12, 0.72), smoothstep(0.5, 0.75, a) * 0.5);
    }`,
    rough: 'roughnessFactor = max(0.05, vSurf.x);',
    metal: 'metalnessFactor = vSurf.y;',
    emissive: /* glsl */ `
      totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * 8.0 * (0.35 + 0.12 * uNight);
      totalEmissiveRadiance += diffuseColor.rgb * uFill * vKid;
      { float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.5);
        totalEmissiveRadiance += diffuseColor.rgb * uMid * rim * 0.35;
        // 夜裡街燈從下往上打亮牆面與樹幹
        totalEmissiveRadiance += diffuseColor.rgb * uStreet.rgb * uNight * exp(-max(vWPos.y, 0.0) * uStreet.a) * (0.55 + 0.45 * texture2D(uNoise, vWPos.xz * 0.011).r * 2.0); }`,
    uniforms: { uStreet: STREET },
    ...more,
  });

/** lod：0 近看、1 對手與中景、2 遠景（沒有那一級就往精緻的找） */
export const model = (id, lod = 0) => {
  models ??= { ...unpack(bin), ...unpack(props) };
  geos ??= {};
  let k = id;
  for (let l = lod; l > 0; l--)
    if (models[`${id}~${l}`]) {
      k = `${id}~${l}`;
      break;
    }
  return { meta: models[id], geo: (geos[k] ??= share(geometry(models[k]))) };
};
/** 換地圖時不要釋放：整個遊戲共用 */
const share = (g) => ((g.userData.shared = true), g);

/** 執行時做的幾何（橋墩、樹洞…）也能用同一個材質：補上顏色與質感屬性 */
export function paint(geo, color, { rough = 0.75, metal = 0, glow = 0, tint = 0 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.position.count;
  if (color !== null) {
    const c = new THREE.Color(color);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  }
  g.setAttribute('surf', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => [rough, metal, glow / 8, tint][i % 4]), 4));
  return g;
}

let fan;
/** 觀眾的興奮程度，所有陸地地圖共用 */
export const CHEER = { value: 0 };
/** 觀眾：跟道具同一套外觀，加上原地蹦跳 */
export function fanMaterial() {
  if (!fan) {
    fan = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), {
      key: 'fan',
      vertPars: 'uniform float uTime, uCheer;',
      begin: `{ float ph = instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 1.3; float j = abs(sin(uTime * (4.4 + fract(ph) * 1.6) + ph)); float h = j * 0.22 * (1.0 + uCheer);
        transformed.xz *= 1.0 + 0.10 * (1.0 - j); transformed.y *= 0.92 + 0.10 * j; transformed.y += h; transformed.x += sin(uTime * 3.0 + ph) * 0.05 * transformed.y; }`,
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.25 * uNight);',
      uniforms: { uCheer: CHEER },
    });
  }
  return fan;
}
