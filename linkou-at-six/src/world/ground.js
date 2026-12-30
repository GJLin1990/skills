// 地面：真實地形＋一張「離路緣多遠」的地圖，近看路緣、人行道、柏油、草地都是清楚的；雨後的路面會倒映街景
import * as THREE from 'three';
import { HM, RECT, A, areas, roads, buildings, groundY, segDist, roadDist } from './data.js';
import { G, patch, NOISE } from '../fx/env.js';
import { fbm } from '../lib/util.js';
import { TX } from './pbr.js';

const M0 = 40, BX = RECT.x0 - M0, BZ = RECT.z0 - M0, BW = RECT.x1 - RECT.x0 + M0 * 2, BD = RECT.z1 - RECT.z0 + M0 * 2;
const AREA_COL = { [A.PARK]: '#5c7436', [A.WOOD]: '#38491f', [A.PITCH]: '#a96f4d', [A.TRACK]: '#a8492f', [A.SCHOOL]: '#a59c86', [A.PLAZA]: '#b3a490', [A.DIRT]: '#8d7553', [A.INDUSTRY]: '#8c8c8a', [A.HOMES]: '#979084', [A.WATER]: '#1c3a40' };

function sdfMap(renderer, W) {   // 用顯示卡把每段路的距離一次畫好：R＝大路、G＝巷弄與步道
  const H = Math.round(W * BD / BW), pos = [], a = [], b = [], w = [], idx = []; const R = 9;
  const add = (r, p, q) => { const hw = r.w / 2, e = hw + R, dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, o = pos.length / 3; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = (s < 0 ? p[0] : q[0]) + ux * s * e - uz * t * e, z = (s < 0 ? p[1] : q[1]) + uz * s * e + ux * t * e; pos.push((x - BX) / BW * 2 - 1, (z - BZ) / BD * 2 - 1, 0); a.push(p[0], p[1], q[0], q[1]); b.push(x, z); w.push(hw, r.c <= 3 ? 1 : 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const r of roads) { if (r.br || r.c === 6) continue; for (let i = 1; i < r.p.length; i++) add(r, r.p[i - 1], r.p[i]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(a, 4)); g.setAttribute('aP', new THREE.Float32BufferAttribute(b, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'attribute vec4 aS; attribute vec2 aP, aW; varying vec4 vS; varying vec2 vP, vW; void main(){ vS = aS; vP = aP; vW = aW; gl_Position = vec4(position, 1.0); }',
    fragmentShader: 'varying vec4 vS; varying vec2 vP, vW; void main(){ vec2 d = vS.zw - vS.xy; float t = clamp(dot(vP - vS.xy, d) / max(dot(d, d), 1e-4), 0.0, 1.0); float s = clamp((distance(vP, vS.xy + d * t) - vW.x + 8.0) / 16.0, 0.0, 1.0); gl_FragColor = vW.y > 0.5 ? vec4(s, 1.0, 1.0, 1.0) : vec4(1.0, s, 1.0, 1.0); }' });
  m.onBeforeCompile = () => {}; const me = new THREE.Mesh(g, m); me.frustumCulled = false; const sc = new THREE.Scene(); sc.add(me);
  const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }); const c0 = renderer.getClearColor(new THREE.Color()), a0 = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(null); renderer.setClearColor(c0, a0); g.dispose(); m.dispose(); return rt.texture;
}
function paint(W) {
  const H = Math.round(W * BD / BW), k = W / BW; const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const col = mk(), mask = mk(), x = col.getContext('2d'), y = mask.getContext('2d'); x.fillStyle = '#8f8a80'; x.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
  const path = (c, p) => { c.beginPath(); p.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo']((a - BX) * k, (b - BZ) * k)); c.closePath(); };
  const ch = (rgb) => { y.globalCompositeOperation = 'source-over'; y.fillStyle = rgb; };
  for (const a of areas) { path(x, a.p); x.fillStyle = AREA_COL[a.k]; x.fill(); path(y, a.p); ch(a.k === A.PARK || a.k === A.WOOD ? '#f00' : a.k === A.PLAZA || a.k === A.SCHOOL ? '#00f' : '#000'); y.fill(); }
  y.globalCompositeOperation = 'lighter'; y.filter = 'blur(1px)'; y.fillStyle = '#0f0'; y.beginPath(); for (const b of buildings) { b.p.forEach(([a, c], i) => y[i ? 'lineTo' : 'moveTo']((a - BX) * k, (c - BZ) * k)); y.closePath(); } y.fill();
  const t = (c, srgb) => { const q = new THREE.CanvasTexture(c); q.flipY = false; q.generateMipmaps = true; q.minFilter = THREE.LinearMipmapLinearFilter; q.anisotropy = 4; if (srgb) q.colorSpace = THREE.SRGBColorSpace; return q; };
  return { col: t(col, true), mask: t(mask, false), maskCtx: y, k };
}
function noiseTex() {
  const N = 256, d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4; d[o] = fbm(x / N * 6, y / N * 6, 4, 5, 6) * 255; d[o + 1] = fbm(x / N * 14 + 3, y / N * 14, 4, 9, 14) * 255; d[o + 2] = fbm(x / N * 48, y / N * 48, 2, 13, 48) * 255; d[o + 3] = Math.random() * 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function createGround(renderer, Q) {
  const sdf = sdfMap(renderer, Q.map), pt = paint(Math.min(2048, Q.map)), nt = noiseTex();
  const U = { uMap: { value: sdf }, uCol: { value: pt.col }, uMask: { value: pt.mask }, uNz: { value: nt }, uRect: { value: new THREE.Vector4(BX, BZ, 1 / BW, 1 / BD) }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uPlane: { value: 0 } };
  const { nx, nz, step, h } = HM; const pos = new Float32Array(nx * nz * 3), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = (j * nx + i) * 3; pos[o] = HM.x + i * step; pos[o + 1] = h[j * nx + i]; pos[o + 2] = HM.z + j * step; }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const PARS = TX + /* glsl */`
    uniform sampler2D uMap, uCol, uMask, uNz, uRefl; uniform vec4 uRect; uniform mat4 uReflM; uniform float uReflOn, uPlane; float gPud, gWet, gRing, gRg; vec3 gN; vec2 gB;
    vec2 ring(vec2 uv, float t){ vec2 c = floor(uv), f = fract(uv), a = vec2(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 o = vec2(float(i), float(j)); vec2 r = texture2D(uNz, (c + o) * 0.137).ba; float l = fract(t * (0.7 + r.x * 0.6) + r.y * 9.0); vec2 d = o + 0.15 + 0.7 * r - f; float q = length(d), w = q - l * 0.9; float s = sin(w * 30.0) * exp(-w * w * 70.0) * (1.0 - l) * (1.0 - l); a += d / max(q, 1e-3) * s; gRing += max(s, 0.0); } return a; }`;
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), 'ground', (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + PARS)
      .replace('#include <map_fragment>', /* glsl */`
        vec2 P = vFogWorld.xz; vec2 uvm = (P - uRect.xy) * uRect.zw; vec4 m = texture2D(uMap, uvm); vec4 mk = texture2D(uMask, uvm); float sd = m.r * 16.0 - 8.0, sp = m.g * 16.0 - 8.0; float dist = distance(vFogWorld, cameraPosition);
        vec3 n1 = mix(texture2D(uNz, P * 0.0313).rgb, texture2D(uNz, vec2(P.y, -P.x) * 0.0117 + 0.31).rgb, 0.5); n1 = clamp((n1 - 0.5) * 1.45 + 0.5, 0.0, 1.0); vec3 n2 = texture2D(uNz, mat2(0.8, 0.6, -0.6, 0.8) * P * 0.21).rgb, n3 = texture2D(uNz, P * 1.9).rgb; vec3 base = texture2D(uCol, uvm).rgb;
        float aa = clamp(dist * 0.004, 0.02, 0.6); float park = smoothstep(0.45, 0.58, mk.r), road = smoothstep(aa, -aa, sd), lane = smoothstep(aa, -aa, sp) * (1.0 - road);
        float walk = (1.0 - road) * smoothstep(3.1 + aa, 3.1 - aa, sd) * (1.0 - lane * 0.8);
        // 草地／林地
        float nk = smoothstep(140.0, 30.0, dist); vec3 kn = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz); float face = smoothstep(0.93, 0.80, kn.y) * smoothstep(3.6, 3.2, sd) * smoothstep(-0.4, -0.15, sd) * (1.0 - smoothstep(90.0, 60.0, dist)); gB = vec2(0.0); gRg = 0.9; mat2 R2 = mat2(0.8, 0.6, -0.6, 0.8);
        vec3 ga = mix(txc(TX_GRASS, P * 0.42), txc(TX_GRASS, R2 * P * 0.17), 0.45), fo = mix(txc(TX_FOREST, P * 0.36), txc(TX_FOREST, R2 * P * 0.13), 0.4); float wd = smoothstep(0.10, 0.06, base.g); vec3 gt = mix(ga, fo, wd); vec3 gr = mix(base * (0.55 + 0.9 * n1.r) * (0.72 + 0.56 * n3.g), gt * mix(vec3(0.62, 0.95, 0.36), vec3(0.75, 0.85, 0.5), wd) * (0.65 + 0.7 * n1.r), 0.75 * nk + 0.1); gr = mix(gr, gr * vec3(1.35, 1.12, 0.7), n2.g * 0.6); vec3 gnn = mix(txn(TX_GRASS, P * 0.42), txn(TX_FOREST, P * 0.36), wd);
        // 空地：水泥、抿石子、磚
        vec2 tl = P * 1.65; vec2 tf = abs(fract(tl) - 0.5); float joint = smoothstep(0.455, 0.49, max(tf.x, tf.y)) * smoothstep(34.0, 9.0, dist);
        vec3 lot = base * (0.72 + 0.5 * n1.g) * (0.86 + 0.28 * n3.b); vec3 lt = txc(TX_PAVING, P * 0.40), ln = txn(TX_PAVING, P * 0.40), lc = txc(TX_CONCRETE, R2 * P * 0.23), lcn = txn(TX_CONCRETE, R2 * P * 0.23); lot *= mix(vec3(1.0), mix(lc / 0.214, lt / 0.26, mk.b), 0.85 * nk); 
        vec3 c = mix(lot, gr, park);
        // 人行道：紅灰相間的透水磚＋導盲磚
        vec2 bk = vec2(P.x * 0.7071 + P.y * 0.7071, -P.x * 0.7071 + P.y * 0.7071) * vec2(5.0, 10.0); bk.x += step(1.0, mod(bk.y, 2.0)) * 0.5; vec2 bf = abs(fract(bk) - 0.5); float bj = smoothstep(0.42, 0.48, max(bf.x, bf.y)) * smoothstep(22.0, 6.0, dist); vec4 btt = texture2D(uNz, floor(bk) * 0.071); float bt = btt.a; float bv = smoothstep(26.0, 7.0, dist); vec2 bq = fract(bk) - 0.5; vec2 bn = sign(bq) * smoothstep(vec2(0.38, 0.33), vec2(0.5), abs(bq)) * 0.5 + (btt.xy - 0.5) * 0.12; bn = vec2(bn.x * 0.7071 - bn.y * 0.7071, bn.x * 0.7071 + bn.y * 0.7071) * bv; vec3 aC = mix(txc(TX_ASPHALT, P * 0.55), txc(TX_ASPHALT, R2 * P * 0.23), 0.4) / 0.214, aN = txn(TX_ASPHALT, P * 0.55), aM = txn(TX_ASPHALT, R2 * P * 1.9);
        vec3 pav = mix(vec3(0.30, 0.175, 0.135), vec3(0.30, 0.285, 0.265), step(0.62, bt * 0.5 + n1.r * 0.6)) * (0.8 + 0.4 * bt) * (1.0 - bj * 0.45); pav *= mix(vec3(1.0), aC, 0.5 * nk); float guide = smoothstep(aa, -aa, abs(sd - 1.55) - 0.16); vec2 gd = fract(P * 9.0) - 0.5; float dome = smoothstep(0.34, 0.2, length(gd)) * bv * guide; bn = mix(bn, gd * step(length(gd), 0.34) * 2.2 * bv, guide); pav = mix(pav, vec3(0.62, 0.42, 0.10) * (0.85 + 0.3 * n3.r), guide * 0.85);
        c = mix(c, pav, walk); float curb = smoothstep(aa, -aa, abs(sd - 0.09) - 0.09); curb = max(curb, face); c = mix(c, vec3(0.36, 0.35, 0.33) * mix(vec3(1.0), lc / 0.214, nk), curb); float cj = smoothstep(0.485, 0.495, abs(fract((P.x + P.y) * 0.72) - 0.5)) * curb * smoothstep(20.0, 6.0, dist); c *= 1.0 - 0.45 * cj; 
        // 柏油：補丁、裂痕、輪跡
        vec3 asp = vec3(0.066, 0.067, 0.071) * mix(vec3(0.75 + 0.55 * n2.b + 0.35 * n3.b), aC * (0.82 + 0.3 * n2.b), nk); asp *= mix(1.0, 0.72, smoothstep(0.56, 0.60, n1.g)); asp *= 1.0 - 0.5 * smoothstep(0.02, 0.0, abs(n2.g - 0.5)) * smoothstep(40.0, 10.0, dist);
        c = mix(c, asp * 1.6, lane); c = mix(c, asp, road); c *= 1.0 - 0.35 * smoothstep(0.5, 0.0, -sd) * road * step(-0.5, sd);
        road *= 1.0 - face; { vec2 bA = vec2(aN.x, -aN.y) * 0.55 + vec2(aM.x, -aM.y) * 0.45; vec2 bG = vec2(gnn.x, -gnn.y) * 0.9, bL = mix(vec2(lcn.x, -lcn.y) * 0.6, vec2(ln.x, -ln.y) * 0.9, mk.b); gB = mix(mix(bL, bG, park), bn + bA * 0.35, walk); gB = mix(gB, bA, max(road, lane)); gB = mix(gB, vec2(lcn.x, -lcn.y) * 0.5, curb); gB *= nk; gRg = mix(mix(mix(lcn.z, ln.z, mk.b), 0.95, park), aN.z, max(road, max(lane, walk))); }
        gRing = 0.0; float open = 1.0 - smoothstep(0.1, 0.6, mk.g); float hard = max(max(road, walk), max(lane, 1.0 - park)); float pn = n1.r * 0.72 + n2.g * 0.28;
        gWet = (0.55 + 0.45 * road) * hard; gPud = smoothstep(0.55, 0.63, pn + 0.03 * road + 0.05 * smoothstep(0.7, 0.0, -sd) * road) * hard * mix(0.55, 1.0, road) * (1.0 - curb);
        c *= mix(1.0, 0.72, gWet); c *= mix(1.0, 0.45, gPud); c *= mix(1.0, 0.45, smoothstep(0.02, 0.75, mk.g));   // 牆腳的陰影
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.24 + 0.34 * gRg + 0.12 * n2.b, gWet); roughnessFactor = mix(roughnessFactor, 0.045, gPud);')
      .replace('#include <normal_fragment_maps>', /* glsl */`{ float fl = zoneAt(P); vec2 rp = vec2(0.0); if (dist < 45.0 && fl > 0.0) rp = (ring(P * 1.7, uTime) + ring(P * 3.1 + 3.7, uTime * 1.17) * 0.45) * fl; vec2 wv = (texture2D(uNz, P * 0.9 + uTime * vec2(0.05, 0.03) * fl).rg - 0.5) * 0.05; vec3 geoN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        vec2 bump = gB * mix(1.0, 0.62, gWet) * (1.0 - gPud); gN = normalize(vec3(geoN.x + bump.x, geoN.y, geoN.z + bump.y)); vec3 wN = normalize(vec3(rp.x * 0.42 + wv.x, 1.0, rp.y * 0.42 + wv.y)); gN = normalize(mix(gN, wN, gPud)); normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz); }`)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\n radiance *= 1.0 - uReflOn * gPud * smoothstep(150.0, 90.0, dist);\n#endif')
      .replace('#include <opaque_fragment>', /* glsl */`
        if (uReflOn > 0.0) { vec3 V = normalize(cameraPosition - vFogWorld); float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(gN, V), 0.0, 1.0), 4.0); vec4 rc = uReflM * vec4(P.x, uPlane, P.y, 1.0); vec2 ruv = rc.xy / rc.w; float ps = 1.0 / (1.0 + dist * 0.12);
          ruv += gN.xz * vec2(0.10, 0.20) * ps * mix(0.4, 1.0, gPud); float rough = 1.0 - gPud, lod = rough * 2.6, st = (0.014 + 0.06 * ps) * rough;
          vec3 rf = textureLod(uRefl, ruv, lod).rgb * 0.4 + textureLod(uRefl, ruv + vec2(0.0, st), lod).rgb * 0.3 + textureLod(uRefl, ruv - vec2(0.0, st), lod).rgb * 0.3; float k = fr * mix(0.55 * gWet, 1.0, gPud) * smoothstep(150.0, 90.0, dist);
          outgoingLight = outgoingLight * (1.0 - k * 0.6) + min(rf, vec3(6.0)) * k; outgoingLight += vec3(0.5, 0.4, 0.3) * clamp(gRing * 0.25, 0.0, 1.0) * gPud; }
        #include <opaque_fragment>`);
  });
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.castShadow = true; mesh.name = 'ground'; mesh.userData.ground = true;

  // ---- 平面倒影 ----
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  const sz = new THREE.Vector2(); let rt = null; const rc = new THREE.PerspectiveCamera(), n = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), cw = new THREE.Vector3(), vw = new THREE.Vector3(), lk = new THREE.Vector3(), tg = new THREE.Vector3(), rot = new THREE.Matrix4(), pl = new THREE.Plane(), cl = new THREE.Vector4(), qq = new THREE.Vector4();
  function reflect(scene, camera, y, hide) {
    if (!Q.refl) return; if (!rt) { renderer.getDrawingBufferSize(sz); rt = new THREE.WebGLRenderTarget(Math.max(2, sz.x * Q.refl | 0), Math.max(2, sz.y * Q.refl | 0), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.uRefl.value = rt.texture; }
    const t = 60; cw.setFromMatrixPosition(camera.matrixWorld); const on = cw.y - y < t ? 1 : 0; U.uReflOn.value = on; if (!on) return; U.uPlane.value = y; p.set(0, y, 0);
    vw.subVectors(p, cw).reflect(n).negate().add(p); rot.extractRotation(camera.matrixWorld); lk.set(0, 0, -1).applyMatrix4(rot).add(cw); tg.subVectors(p, lk).reflect(n).negate().add(p);
    rc.position.copy(vw); rc.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); rc.lookAt(tg); rc.near = camera.near; rc.far = 700; rc.updateMatrixWorld(); rc.projectionMatrix.copy(camera.projectionMatrix); rc.projectionMatrixInverse.copy(camera.projectionMatrixInverse); rc.projectionMatrix.elements[8] *= -1; rc.projectionMatrix.elements[12] *= -1;
    U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    pl.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(rc.matrixWorldInverse); cl.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const pm = rc.projectionMatrix; qq.x = (Math.sign(cl.x) + pm.elements[8]) / pm.elements[0]; qq.y = (Math.sign(cl.y) + pm.elements[9]) / pm.elements[5]; qq.z = -1; qq.w = (1 + pm.elements[10]) / pm.elements[14]; cl.multiplyScalar(2 / cl.dot(qq)); pm.elements[2] = cl.x; pm.elements[6] = cl.y; pm.elements[10] = cl.z + 1 - 0.003; pm.elements[14] = cl.w;
    U.uReflOn.value = 0; U.uRefl.value = blank; const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); mesh.visible = false; const a = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, rc); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = a; mesh.visible = true; hide.forEach((o, i) => { o.visible = vis[i]; }); U.uReflOn.value = on; U.uRefl.value = rt.texture;
  }
  const resize = () => { if (rt) { rt.dispose(); rt = null; } };
  return { mesh, mat, U, reflect, resize, markings: createMarkings(), mask: pt, map: { x: BX, z: BZ, w: BW, d: BD } };
}

// ---- 標線：雙黃線、車道虛線、路邊白線、斑馬線 ----
function createMarkings() {
  const pos = [], uv = [], ty = [], idx = [];
  const at = (r, L, s) => { let i = 1; while (i < L.length - 1 && L[i] < s) i++; const a = r.p[i - 1], b = r.p[i], l = L[i] - L[i - 1] || 1, t = (s - L[i - 1]) / l; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const strip = (r, L, s0, s1, off, w, type, step = 7) => { const n = Math.max(1, Math.ceil((s1 - s0) / step)); let o = pos.length / 3; for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, [x, z, dx, dz] = at(r, L, s); for (const k of [-1, 1]) { const q = off + k * w / 2, px = x - dz * q, pz = z + dx * q; pos.push(px, groundY(px, pz) + 0.025, pz); uv.push(s, q); ty.push(type); } if (i < n) { const c = o + i * 2; idx.push(c, c + 2, c + 1, c + 1, c + 2, c + 3); } } };
  const main = roads.filter(r => !r.br && r.c >= 0 && r.c <= 3); const ends = []; for (const r of main) for (const e of [r.p[0], r.p[r.p.length - 1]]) ends.push([e, r]); const EH = new Map(); for (const e of ends) { const k = Math.floor(e[0][0] / 20) + ',' + Math.floor(e[0][1] / 20); (EH.get(k) || EH.set(k, []).get(k)).push(e); }
  for (const r of main) {
    const L = [0]; for (let i = 1; i < r.p.length; i++) L.push(L[i - 1] + Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1])); const len = L[L.length - 1]; if (len < 8) continue;
    const cut = []; for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i]; const seen = new Set(); for (let gx = Math.floor((Math.min(a[0], b[0]) - 2) / 20); gx <= Math.floor((Math.max(a[0], b[0]) + 2) / 20); gx++) for (let gz = Math.floor((Math.min(a[1], b[1]) - 2) / 20); gz <= Math.floor((Math.max(a[1], b[1]) + 2) / 20); gz++) for (const [e, o] of EH.get(gx + ',' + gz) || []) { if (o === r || seen.has(e) || segDist(e[0], e[1], a, b) > 1.6) continue; seen.add(e); const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((e[0] - a[0]) * dx + (e[1] - a[1]) * dz) / l2)); const q = o.p[0] === e ? o.p[1] : o.p[o.p.length - 2]; const l = Math.hypot(q[0] - e[0], q[1] - e[1]) || 1, dot = Math.abs(((q[0] - e[0]) * dx + (q[1] - e[1]) * dz) / l / Math.sqrt(l2)); if (dot < 0.8) cut.push([L[i - 1] + (L[i] - L[i - 1]) * t, o.w / 2, o.c]); } }
    cut.sort((a, b) => a[0] - b[0]); const free = []; let s = 0; for (const [c, w] of cut) { if (c - w - 6.4 > s) free.push([s, c - w - 6.4]); s = Math.max(s, c + w + 6.4); } if (s < len) free.push([s, len]);
    const big = r.c <= 2; for (const [a, b] of free) { if (b - a < 4) continue; if (r.c === 0) { for (const o of [-r.w / 6, r.w / 6]) strip(r, L, a, b, o, 0.14, 1); } else if (r.one) { strip(r, L, a, b, 0, 0.12, 1); } else { strip(r, L, a, b, -0.13, 0.11, big ? 3 : 4); if (big) strip(r, L, a, b, 0.13, 0.11, 3); if (r.w > 13) for (const o of [-r.w / 4, r.w / 4]) strip(r, L, a, b, o, 0.12, 1); } if (big) for (const o of [-1, 1]) strip(r, L, a, b, o * (r.w / 2 - 0.45), 0.13, 0); }
    if (r.c === 1 || r.c === 2) { const done = []; for (const [c, w, k] of cut) { if (k > 3) continue; for (const sg of [-1, 1]) { const z = c + sg * (w + 3.6); if (z < 2 || z > len - 2 || done.some(d => Math.abs(d - z) < 9)) continue; done.push(z); strip(r, L, z - 1.6, z + 1.6, 0, r.w - 0.8, 2, 4); strip(r, L, z + sg * 2.6 - 0.16, z + sg * 2.6 + 0.16, r.one ? 0 : -sg * r.w / 4, r.one ? r.w - 1 : r.w / 2 - 0.6, 0); } } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(uv.flatMap((v, i) => i % 2 ? [v, ty[(i - 1) / 2]] : [v]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
  const m = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }), 'marks', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aM; varying vec3 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vM = aM;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vM;\n' + NOISE).replace('#include <map_fragment>', /* glsl */`float ty = floor(vM.z + 0.5); vec3 c = ty > 2.5 ? vec3(0.72, 0.42, 0.05) : vec3(0.62, 0.61, 0.57); float a = 1.0; float w = fwidth(vM.x), w2 = fwidth(vM.y);
      if (ty > 0.5 && ty < 1.5) a = smoothstep(0.4 + w * 0.1, 0.4 - w * 0.1, fract(vM.x / 10.0)); if (ty > 3.5) a = smoothstep(0.4 + w * 0.1, 0.4 - w * 0.1, fract(vM.x / 8.0)); if (ty > 1.5 && ty < 2.5) { float f = abs(fract(vM.y / 0.9) - 0.5); a = mix(smoothstep(0.25 - w2, 0.25 + w2, f), 0.5, smoothstep(0.25, 0.7, w2)); }
      a *= 0.55 + 0.45 * smoothstep(0.25, 0.6, fbm(vM.xy * vec2(1.5, 5.0) + vFogWorld.xz * 0.3)); diffuseColor = vec4(c * 0.8, a * 0.9);`);
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.name = 'marks'; return mesh;
}
