// Visible rain: streaks that respect roofs (via the rain map), ground splashes, and drifting mist.
import * as THREE from 'three';
import { makeCanvas } from '../lib/tex.js';
import { fbm } from '../lib/util.js';
import { FOG_COLOR } from './atmosphere.js';

export function createRain(wetU, { count = 9000, splashes = 700 } = {}) {
  const group = new THREE.Group(); group.name = 'rain';
  // ---- streaks ----
  const base = new THREE.PlaneGeometry(1, 1); base.translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const seeds = new Float32Array(count * 4); for (let i = 0; i < count * 4; i++) seeds[i] = Math.random();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4)); g.instanceCount = count;
  const U = {
    uTime: { value: 0 }, uBox: { value: new THREE.Vector3(46, 26, 46) }, uWind: { value: new THREE.Vector3(-1.6, 0, 0.9) }, uFall: { value: 11.5 },
    uLen: { value: 0.72 }, uWidth: { value: 0.011 }, uOpacity: { value: 0.5 }, uColor: { value: new THREE.Color(0.78, 0.84, 0.90) },
    uRainMap: wetU.uRainMap, uRainRect: wetU.uRainRect,
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uFall, uLen, uWidth; uniform vec3 uBox, uWind; uniform sampler2D uRainMap; uniform vec4 uRainRect;
      varying float vA; varying vec2 vUv;
      void main(){
        float sp = uFall * (0.8 + 0.4 * aSeed.w);
        vec3 vel = vec3(uWind.x, -sp, uWind.z);
        vec3 p = aSeed.xyz * uBox + vel * uTime;
        vec3 rel = mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5;
        vec3 wpos = cameraPosition + rel;
        vec3 dir = normalize(vel);
        vec3 side = normalize(cross(dir, normalize(cameraPosition - wpos)));
        float dist = length(rel);
        float len = uLen * (0.7 + 0.7 * aSeed.w);
        float wid = uWidth * (1.0 + dist * 0.045);          // keep far streaks from vanishing below a pixel
        vec3 pos = wpos - dir * position.y * len + side * position.x * wid;
        vec2 ruv = (wpos.xz - uRainRect.xy) * uRainRect.zw;
        float inside = step(0.0, ruv.x) * step(ruv.x, 1.0) * step(0.0, ruv.y) * step(ruv.y, 1.0);
        float cover = texture2D(uRainMap, ruv).g * 32.0 * inside;
        float vis = step(cover + 0.05, wpos.y);
        vA = vis * smoothstep(uBox.x * 0.5, uBox.x * 0.32, dist) * smoothstep(1.8, 6.0, dist) * (0.5 + 0.5 * aSeed.x) * mix(0.5, 1.0, smoothstep(4.0, 12.0, dist));
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
        if (vis < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vA; varying vec2 vUv; uniform float uOpacity; uniform vec3 uColor;
      void main(){
        float x = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float y = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        float a = x * y * vA * uOpacity;
        if (a < 0.003) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  const streaks = new THREE.Mesh(g, mat); streaks.frustumCulled = false; streaks.renderOrder = 20; group.add(streaks);

  // ---- splashes: tiny crowns where drops hit open ground ----
  const sg = new THREE.InstancedBufferGeometry(); const sb = new THREE.PlaneGeometry(1, 1); sb.translate(0, 0.5, 0);
  sg.index = sb.index; sg.setAttribute('position', sb.attributes.position); sg.setAttribute('uv', sb.attributes.uv);
  const ss = new Float32Array(splashes * 4); for (let i = 0; i < splashes * 4; i++) ss[i] = Math.random();
  sg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ss, 4)); sg.instanceCount = splashes;
  const smat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uRainMap: wetU.uRainMap, uRainRect: wetU.uRainRect, uColor: { value: new THREE.Color(0.86, 0.9, 0.94) } },
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime; uniform sampler2D uRainMap; uniform vec4 uRainRect; varying vec2 vUv; varying float vLife; varying float vA;
      float h1(float n){ return fract(sin(n) * 43758.5453); }
      void main(){
        float rate = 2.6 + aSeed.w * 1.6; float tt = uTime * rate + aSeed.z * 10.0; float cyc = floor(tt); vLife = fract(tt);
        vec2 r = vec2(h1(cyc * 12.9898 + aSeed.x * 78.233), h1(cyc * 39.346 + aSeed.y * 11.135));
        vec2 box = vec2(34.0, 34.0);
        vec2 xz = mod(r * box - cameraPosition.xz + box * 0.5, box) - box * 0.5 + cameraPosition.xz;
        vec2 ruv = (xz - uRainRect.xy) * uRainRect.zw;
        float inside = step(0.0, ruv.x) * step(ruv.x, 1.0) * step(0.0, ruv.y) * step(ruv.y, 1.0);
        vec4 rm = texture2D(uRainMap, ruv);
        float cover = rm.g * 32.0 * inside;
        float ok = step(cover, 0.45);
        vec3 wpos = vec3(xz.x, cover + 0.012, xz.y);
        vec3 toCam = cameraPosition - wpos; float dist = length(toCam);
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
        float s = 0.10 + 0.07 * aSeed.w;
        vec3 pos = wpos + side * position.x * s * 1.6 + vec3(0.0, 1.0, 0.0) * position.y * s;
        vA = ok * smoothstep(17.0, 10.0, dist);
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
        if (ok < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying float vLife; varying float vA; uniform vec3 uColor;
      void main(){
        float t = vLife; vec2 q = vec2(abs(vUv.x * 2.0 - 1.0), vUv.y);
        float arc = 4.0 * t * (1.0 - t) * 0.75;
        float drop = smoothstep(0.13, 0.0, length(q - vec2(t * 0.85, arc + 0.05)));
        float drop2 = smoothstep(0.10, 0.0, length(q - vec2(t * 0.4, arc * 1.25 + 0.05)));
        float base = smoothstep(0.5, 0.0, length(vec2(q.x * 0.9, q.y * 5.0))) * (1.0 - t);
        float a = (drop + drop2 + base * 0.8) * (1.0 - t * t) * vA * 0.75;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  const splash = new THREE.Mesh(sg, smat); splash.frustumCulled = false; splash.renderOrder = 19; group.add(splash);

  return { group, uniforms: U, update(t) { U.uTime.value = t; } };
}

// Soft drifting mist cards: the thin veil that hangs between the buildings when it rains.
export function createMist({ count = 26, area = { x: [-16, 16], z: [-120, 14] } } = {}) {
  const S = 256; const c = makeCanvas(S); const ctx = c.getContext('2d'); const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x / S - 0.5) * 2, dy = (y / S - 0.5) * 2; const r = Math.hypot(dx, dy);
    const n = fbm(x / S * 5, y / S * 5, 4, 3); const a = Math.max(0, 1 - r) ** 1.6 * (0.35 + n * 0.9);
    const o = (y * S + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.min(255, a * 255);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  const group = new THREE.Group(); group.name = 'mist';
  const sprites = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, color: FOG_COLOR.clone().multiplyScalar(1.22), transparent: true, opacity: 0.0, depthWrite: false, fog: false });
    const s = new THREE.Sprite(m);
    const far = i / count;
    s.userData = { x: area.x[0] + Math.random() * (area.x[1] - area.x[0]), z: area.z[0] + (area.z[1] - area.z[0]) * Math.random(), y: 1.5 + Math.random() * 7 + far * 4, sp: 0.25 + Math.random() * 0.45, ph: Math.random() * 100, a: 0.04 + Math.random() * 0.06, sc: 12 + Math.random() * 16 };
    s.scale.set(s.userData.sc * 1.7, s.userData.sc, 1); s.renderOrder = 15; group.add(s); sprites.push(s);
  }
  return {
    group,
    update(t, cam) {
      for (const s of sprites) {
        const u = s.userData; const span = area.x[1] - area.x[0] + 30;
        const x = ((u.x + t * u.sp * -1.0 - area.x[0] + 15) % span + span) % span + area.x[0] - 15;
        s.position.set(x, u.y + Math.sin(t * 0.13 + u.ph) * 0.6, u.z + Math.sin(t * 0.05 + u.ph) * 3);
        const d = s.position.distanceTo(cam.position);
        s.material.opacity = u.a * Math.min(1, Math.max(0, (d - 7) / 12)) * (0.75 + 0.25 * Math.sin(t * 0.2 + u.ph));
      }
    },
  };
}

// Soft halos around lanterns and lamps: light scattering in the wet air. One additive point cloud.
export function createHalos(items) {  // items: [{ pos: Vector3, color: [r,g,b], size }]
  const n = items.length; const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  items.forEach((it, i) => { pos.set([it.pos.x, it.pos.y, it.pos.z], i * 3); col.set(it.color, i * 3); size[i] = it.size || 1.5; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 800 }, uIntensity: { value: 0.1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute vec3 color; attribute float aSize; uniform float uScale; varying vec3 vCol; varying float vFade;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = max(0.5, -mv.z);
        gl_PointSize = min(380.0, aSize * (1.0 + d * 0.018) * uScale / d); vCol = color;
        vFade = smoothstep(1.5, 6.0, d) * (0.45 + 0.55 * smoothstep(6.0, 45.0, d)) * (1.0 - smoothstep(110.0, 170.0, d)); }`,
    fragmentShader: /* glsl */`
      varying vec3 vCol; varying float vFade; uniform float uIntensity;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.4); gl_FragColor = vec4(vCol * a * vFade * uIntensity, 1.0); }`,
  });
  const points = new THREE.Points(g, mat); points.frustumCulled = false; points.renderOrder = 17; points.name = 'halos';
  return { points, setScale(h, fovDeg) { mat.uniforms.uScale.value = h / (2 * Math.tan(fovDeg * Math.PI / 360)); }, material: mat };
}

// Water dripping off awning and arcade edges: short streaks that accelerate under gravity along given edge lines.
export function createDrips(lines, { perMeter = 3.2, max = 1400 } = {}) {  // lines: [{ a: Vector3, b: Vector3 }]
  const total = lines.reduce((s, l) => s + l.a.distanceTo(l.b), 0); const n = Math.max(1, Math.min(max, Math.round(total * perMeter)));
  const base = new THREE.PlaneGeometry(1, 1); base.translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const org = new Float32Array(n * 3), seed = new Float32Array(n * 2); let k = 0;
  for (const l of lines) { const m = Math.round(n * l.a.distanceTo(l.b) / Math.max(total, 1e-3)); for (let i = 0; i < m && k < n; i++, k++) { const t = Math.random(); org[k * 3] = l.a.x + (l.b.x - l.a.x) * t; org[k * 3 + 1] = l.a.y + (l.b.y - l.a.y) * t; org[k * 3 + 2] = l.a.z + (l.b.z - l.a.z) * t; seed[k * 2] = Math.random(); seed[k * 2 + 1] = Math.random(); } }
  g.setAttribute('aOrg', new THREE.InstancedBufferAttribute(org, 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 2)); g.instanceCount = k;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0.82, 0.88, 0.94) } }, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 aOrg; attribute vec2 aSeed; uniform float uTime; varying float vA; varying vec2 vUv;
      void main(){
        float T = sqrt(2.0 * max(aOrg.y, 0.1) / 9.8); float period = T + 0.25 + aSeed.y * 1.3;
        float tt = mod(uTime + aSeed.x * 7.0, period); float fall = 0.5 * 9.8 * tt * tt; float v = 9.8 * tt;
        vec3 p = aOrg - vec3(0.0, fall, 0.0); float len = 0.05 + v * 0.028;
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - p));
        vec3 pos = p + vec3(0.0, position.y * len, 0.0) + side * position.x * 0.014;
        float dist = distance(cameraPosition, p);
        vA = step(0.0, p.y) * step(tt, T) * smoothstep(42.0, 18.0, dist) * smoothstep(0.8, 2.5, dist);
        vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
        if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`varying float vA; varying vec2 vUv; uniform vec3 uColor; void main(){ float a = (1.0 - abs(vUv.x * 2.0 - 1.0)) * smoothstep(0.0, 0.3, vUv.y) * vA * 0.7; if (a < 0.01) discard; gl_FragColor = vec4(uColor, a); }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.name = 'drips';
  return { mesh, update(t) { mat.uniforms.uTime.value = t; } };
}
