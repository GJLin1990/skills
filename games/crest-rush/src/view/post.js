// 後製：pmndrs/postprocessing。速度感徑向模糊 + 鏡頭水珠 + 光暈 + 色調映射 + 調色
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, Effect, EffectAttribute, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, SMAAPreset } from 'postprocessing';

class RushEffect extends Effect {
  constructor() {
    super(
      'RushEffect',
      /* glsl */ `
      uniform float uRush, uWet, uTimeE, uHit, uFp;
      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // 鏡頭上的水珠：回傳折射位移
      vec2 drops(vec2 uv, float scale, float amt, float sp) {
        vec2 g = uv * vec2(aspect, 1.0) * scale;
        g.y += uTimeE * sp;
        vec2 id = floor(g); vec2 q = fract(g) - 0.5;
        float r = h1(id);
        if (r > amt) return vec2(0.0);
        vec2 o = (vec2(h1(id + 3.1), h1(id + 7.7)) - 0.5) * 0.5;
        vec2 d = q - o; d.y *= 0.8;
        float rad = 0.10 + 0.17 * h1(id + 1.3);
        float m = smoothstep(rad, rad * 0.55, length(d));
        return -d * m;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 off = vec2(0.0);
        if (uWet > 0.01) off = drops(uv, 6.0, uWet * 0.24, 0.22) * 0.3 + drops(uv + 0.37, 14.0, uWet * 0.22, 0.09) * 0.12;
        vec2 c = uv - vec2(0.5, 0.47);
        float r = length(c * vec2(aspect, 1.0) / max(aspect, 1.0));
        float k = uRush * smoothstep(0.16, 0.62, r);
        // 第一人稱：儀表與手臂不做速度模糊和色散，數字永遠看得清
        vec2 dq = abs(uv - vec2(0.5, 0.12)) - vec2(0.17 / min(1.0, aspect * 0.8), 0.14);
        k *= mix(1.0, smoothstep(0.0, 0.16, max(dq.x, dq.y)) * mix(0.15, 1.0, smoothstep(0.05, 0.3, uv.y)), uFp);
        vec3 col = inputColor.rgb;
        if (k > 0.004 || uWet > 0.01) {
          vec2 st = -c * k * 0.105 / 7.0;
          float j = h1(uv * 917.0 + uTimeE) - 0.5;
          vec3 s = vec3(0.0);
          for (int i = 0; i < 7; i++) s += texture2D(inputBuffer, uv + off + st * (float(i) + j)).rgb;
          col = s / 7.0;
          float ca = k * 0.0045 + uHit * 0.007;
          if (ca > 0.0005) {
            col.r = mix(col.r, texture2D(inputBuffer, uv + off + c * ca).r, 0.6);
            col.b = mix(col.b, texture2D(inputBuffer, uv + off - c * ca).b, 0.6);
          }
        }
        outputColor = vec4(col, inputColor.a);
      }`,
      {
        attributes: EffectAttribute.CONVOLUTION,
        uniforms: new Map([
          ['uRush', new THREE.Uniform(0)],
          ['uWet', new THREE.Uniform(0)],
          ['uHit', new THREE.Uniform(0)],
          ['uTimeE', new THREE.Uniform(0)],
          ['uFp', new THREE.Uniform(0)],
        ]),
      },
    );
  }
}

class GradeEffect extends Effect {
  constructor() {
    super(
      'GradeEffect',
      /* glsl */ `
      uniform float uSat, uVig;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
        vec2 d = (uv - 0.5) * vec2(1.05, 1.0);
        c *= 1.0 - uVig * smoothstep(0.32, 0.86, length(d));
        outputColor = vec4(c, inputColor.a);
      }`,
      { uniforms: new Map([['uSat', new THREE.Uniform(1.1)], ['uVig', new THREE.Uniform(0.34)]]) },
    );
  }
}

export class Post {
  constructor(renderer, scene, camera, q) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: Math.min(q.msaa, renderer.capabilities.maxSamples) });
    this.composer.addPass(new RenderPass(scene, camera));
    this.rush = new RushEffect();
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, luminanceSmoothing: 0.35, intensity: 0.75, radius: 0.72, levels: q.level > 1 ? 7 : 5 });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.grade = new GradeEffect();
    this.composer.addPass(new EffectPass(camera, this.rush, this.bloom, this.tone, this.grade));
    if (!q.msaa) this.composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.LOW })));
  }

  set(rush, wet, hit, t, fp) {
    const u = this.rush.uniforms;
    u.get('uRush').value = rush;
    u.get('uWet').value = wet;
    u.get('uHit').value = hit;
    u.get('uFp').value = fp ? 1 : 0;
    u.get('uTimeE').value = t % 100;
  }

  setNight(n) {
    this.bloom.intensity = 0.7 + n * 0.75;
    this.bloom.luminanceMaterial.threshold = 1.05 - n * 0.3;
  }

  setSize(w, h) {
    this.composer.setSize(w, h, false);
  }

  render(dt) {
    this.composer.render(dt);
  }

  dispose() {
    this.composer.dispose();
  }
}
