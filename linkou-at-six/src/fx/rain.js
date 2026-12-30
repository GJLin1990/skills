// 六點整停在半空的雨。時間圈裡的雨會重新落下；你走過去，雨滴會被輕輕推開；仙女棒靠近時會映出火光
import * as THREE from 'three';
import { ZONE, SKYCOL } from './env.js';
import { mulberry32 } from '../lib/util.js';

export function createRain(n) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const r = mulberry32(8), o = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) o[i] = r(); g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
  const u = { uBox: { value: new THREE.Vector3(27, 13, 27) }, uCov: { value: 0 }, uPush: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -999, 0, 0)) } };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: /* glsl */`
      attribute vec4 aO; uniform vec3 uBox; uniform float uTime, uCov; uniform vec4 uPush[4]; varying vec2 vP; varying vec4 vI; varying vec3 vW; ${ZONE}
      void main(){ vec3 c = cameraPosition; vec3 b = aO.xyz; vec2 xz = (fract(b.xz - c.xz / uBox.xz) - 0.5) * uBox.xz + c.xz; float z = zoneAt(xz); float fall = smoothstep(0.35, 0.65, z); float y0 = b.y - (fall > 0.5 ? uTime * (0.52 + 0.1 * aO.w) : 0.0); vec3 p = vec3(xz.x, (fract(y0 - c.y / uBox.y) - 0.5) * uBox.y + c.y, xz.y);
        for (int i = 0; i < 4; i++){ vec3 d = p - uPush[i].xyz; d.y *= 0.45; float l = length(d); p += normalize(d + 1e-4) * uPush[i].w * exp(-l * l * 1.6) * (1.0 - fall); }
        vec3 v = p - c; float dist = length(v); vec3 vd = v / max(dist, 1e-3); vec3 rt = normalize(cross(vd, vec3(0.0, 1.0, 0.0))); float edge = smoothstep(uBox.x * 0.5, uBox.x * 0.36, dist) * smoothstep(0.35, 0.9, dist); float s = (0.0075 + 0.0125 * aO.w * aO.w) * (1.0 + dist * 0.055) * edge; vec2 sz = mix(vec2(s, s * 1.22), vec2(0.0035 + dist * 0.0005, 0.34) * edge, fall); vec3 up = fall > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(cross(rt, vd)); p += rt * position.x * sz.x + up * position.y * sz.y; vP = position.xy; vI = vec4(fall, aO.w, dist, h(aO.xy)); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`.replace('void main(){', 'float h(vec2 q){ return fract(sin(dot(q, vec2(12.99, 78.23))) * 43758.5); }\n void main(){'),
    fragmentShader: /* glsl */`varying vec2 vP; varying vec4 vI; varying vec3 vW; uniform vec4 uWand; uniform vec3 uWandC, uFarS; uniform sampler2D uFar; uniform mat4 uFarM; uniform float uTime; ${SKYCOL}
      float sh(vec3 p){ vec3 c = (uFarM * vec4(p, 1.0)).xyz; if (uFarS.z < 0.5 || c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0) return 1.0; return texelFetch(uFar, ivec2(c.xy * uFarS.xy), 0).r < c.z - 0.0002 ? 0.0 : 1.0; }
      void main(){ vec3 vd = normalize(vW - cameraPosition); float s = max(dot(vd, uSun), 0.0); float lit = sh(vW); vec3 sun = vec3(1.0, 0.62, 0.30) * (1.0 - uNight * 0.97);
        if (vI.x > 0.5) { float a = (1.0 - abs(vP.x)) * (1.0 - vP.y * vP.y) * 0.16; vec3 c = skyHaze(vd) * 0.8 + sun * (0.15 + 2.5 * pow(s, 6.0)) * lit; gl_FragColor = vec4(c, a * (1.0 + 2.0 * pow(s, 6.0))); return; }
        float r = length(vP * vec2(1.0, vP.y > 0.0 ? 1.0 + vP.y * 0.15 : 1.0)); if (r > 1.0) discard; vec3 n = vec3(vP, sqrt(max(1.0 - r * r, 0.0))); vec3 rf = normalize(vd - vec3(0.0, vP.y * 1.5, 0.0)); vec3 c = skyHaze(rf) * (0.35 + 0.65 * smoothstep(0.7, -0.7, vP.y)); c += vec3(0.55, 0.62, 0.8) * pow(r, 5.0) * 0.45; float g = pow(max(dot(n, normalize(vec3(-0.45, 0.55, 0.7))), 0.0), 38.0); float g2 = pow(max(dot(n, normalize(vec3(0.42, -0.60, 0.66))), 0.0), 18.0);
        float tw = 0.35 + 0.65 * vI.w; c += sun * lit * ((g * 5.0 + g2 * 2.2) * tw + pow(s, 5.0) * (2.2 * smoothstep(0.2, 1.0, r) + 1.0) + 0.10); vec3 wl = uWand.xyz - vW; float wd = dot(wl, wl); c += uWandC * uWand.w * (0.22 + g * 5.0 + g2 * 3.0) / (0.35 + wd);
        gl_FragColor = vec4(c, (0.50 + 0.45 * pow(r, 3.0)) * smoothstep(1.0, 0.86, r)); }` });
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 20; me.name = 'rain'; me.userData.noFar = true; return { mesh: me, u };
}
