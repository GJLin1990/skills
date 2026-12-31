// 舞台：渲染器、所有視圖物件、每幀更新。遊戲流程在 game.js，這裡只管「怎麼畫」。
import { frame } from '../ui/frame.js';
import * as THREE from 'three';
import { TIERS, guessTier } from './quality.js';
import { TIMES, U, applyTime, Sky } from './env.js';
import { makeNoiseTexture, makeSeaTexture } from './textures.js';
import { Ocean, WakeField } from './ocean.js';
import { Scenery } from './scenery.js';
import { Mirror, MIRROR_LAYER } from './mirror.js';
import { SkiView, skiMaterials, refreshLiveries, cockpitMaterial } from './skis.js';
import { Cockpit } from './cockpit.js';
import { Spray } from './spray.js';
import { SkiFx } from './fx.js';
import { ChaseCamera } from './camera.js';
import { Post } from './post.js';
import { Streaks } from './streaks.js';
import { clamp, lerp } from '../sim/world.js';
import { seaStacks } from './life.js';

export class Stage {
  constructor(canvas, sim, { tier, time }) {
    this.sim = sim;
    this.canvas = canvas;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier === 0, powerPreference: 'high-performance', stencil: false, alpha: false });
    this.renderer = renderer;
    this.tier = tier ?? guessTier(renderer.getContext());
    this.q = { ...TIERS[this.tier] };
    renderer.info.autoReset = false;
    renderer.shadowMap.enabled = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.12, 4200);
    this.chase = new ChaseCamera(this.camera, sim);

    U.uNoise.value = makeNoiseTexture();
    this.seaTex = {};
    this.sun = new THREE.DirectionalLight('#fff', 3);
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.sky = new Sky();
    this.scene.add(this.sky.mesh);
    this.ocean = new Ocean(renderer, TIMES.day, this.q);
    this.scene.add(this.ocean.mesh);
    this.wake = new WakeField(renderer, this.q.wake);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.setTime(time ?? 'day');
    this.scenery = new Scenery(this.scene, sim, this.q);
    this.spray = new Spray(this.q.spray);
    this.scene.add(this.spray.mesh);
    this.streaks = new Streaks();
    this.scene.add(this.streaks.mesh);
    this.views = [];
    this.fx = [];
    this.scale = 1;
    this.rush = 0;
    this.wet = 0;
    this.hitFlash = 0;
    this.t = 0;
    this.ft = 1 / 60;
    this.wakeAcc = 0;
    this.sun.layers.enable(MIRROR_LAYER);
    this.hemi.layers.enable(MIRROR_LAYER);
    if (this.tier > 0) this.mirror = new Mirror(renderer, this.scene, this.camera, this.tier);
    if (this.q.post) this.post = new Post(renderer, this.scene, this.camera, this.q);
    this.#toneMode();
    this.resize();
  }

  #toneMode() {
    this.renderer.toneMapping = this.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.time.exposure;
    this.spray.mat.uniforms.uDirect.value = this.post ? 0 : 1;
  }

  setTime(key) {
    const t = TIMES[key];
    this.time = t;
    this.timeKey = key;
    applyTime(t);
    this.seaTex[key] ??= makeSeaTexture(this.sim.sea, [...this.sim.columns, ...this.sim.arch.filter((a) => a[3] < -5)], t.sun, seaStacks(this.sim));
    U.uSea.value = this.seaTex[key];
    this.sun.position.copy(t.sun).multiplyScalar(100);
    this.sun.color.copy(t.sunCol);
    this.sun.intensity = t.sunI;
    this.hemi.color.copy(t.mid).lerp(t.horizon, 0.55);
    this.hemi.groundColor.copy(t.ground);
    this.hemi.intensity = t.hemi * 1.55;
    this.ocean.setTime(t);
    const s = new THREE.Scene();
    const m = new THREE.Mesh(this.sky.mesh.geometry, this.sky.mat);
    m.frustumCulled = false;
    s.add(m);
    const old = this.env;
    this.env = this.pmrem.fromScene(s, 0, 0.1, 1000);
    skiMaterials(this.env.texture);
    old?.dispose();
    this.post?.setNight(t.night);
    this.cockpit?.setNight(t.night);
    if (this.post) this.post.tone.exposure = t.exposure;
    this.renderer.toneMappingExposure = t.exposure;
  }

  /** 依目前場上的車手建立外觀 */
  setRiders(list, font, playerIndex) {
    for (const v of this.views) v.dispose();
    this.views = list.map((ch, i) => {
      const v = new SkiView(ch);
      if (i !== playerIndex) v.addTag(font);
      this.scene.add(v.root);
      return v;
    });
    this.fx = list.map(() => new SkiFx(this.spray));
    this.cockpit?.dispose();
    this.cockpit = null;
    this.playerIndex = playerIndex;
    if (playerIndex >= 0) {
      this.cockpit = new Cockpit(list[playerIndex], cockpitMaterial(), this.post ? 1 : 0.8);
      this.cockpit.setNight(this.time.night);
      this.views[playerIndex].root.add(this.cockpit.root);
    }
  }

  setFont(display, num) {
    refreshLiveries(num);
    this.scenery.drawBanners(display);
  }

  setGhost(ch) {
    this.ghostView?.dispose();
    this.ghostView = ch ? new SkiView(ch, { ghost: true }) : null;
    if (this.ghostView) {
      this.ghostView.root.visible = false;
      this.scene.add(this.ghostView.root);
    }
  }

  resize() {
    const { w, h, k } = frame;
    const dpr = Math.min((window.devicePixelRatio || 1) * k, this.q.dpr) * this.scale;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** 動態解析度：幀時間長期偏高就降，寬裕就慢慢升回來 */
  adapt(dt) {
    if (dt > 0.25) return;
    this.ft = lerp(this.ft, dt, 0.04);
    this.adaptT = (this.adaptT ?? 0) + dt;
    if (this.adaptT < 1.4) return;
    this.adaptT = 0;
    const fps = 1 / this.ft;
    if (fps < 50 && this.scale > this.q.minScale) {
      this.scale = Math.max(this.q.minScale, this.scale * (fps < 36 ? 0.8 : 0.9));
      this.resize();
    } else if (fps < 46 && this.mirror) {
      this.mirror.dispose();
      this.mirror = null;
    } else if (fps < 34 && this.post) {
      this.dropPost();
    } else if (fps > 58 && this.scale < 1) {
      this.goodT = (this.goodT ?? 0) + 1;
      if (this.goodT > 3) {
        this.goodT = 0;
        this.scale = Math.min(1, this.scale * 1.06);
        this.resize();
      }
    } else this.goodT = 0;
  }

  dropPost() {
    this.post.dispose();
    this.post = null;
    this.q.sprayGain *= 0.6;
    this.#toneMode();
    this.resize();
  }

  /** 車手大頭照：直接用遊戲模型在主畫布上拍，再抄到 2D 畫布 */
  portraits(chars, size = 144) {
    const r = this.renderer;
    const out = {};
    const old = r.toneMapping;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
    const sc = new THREE.Scene();
    const sun = new THREE.DirectionalLight('#fff3dd', 4.2);
    sun.position.set(-3, 5, 4);
    const rim = new THREE.DirectionalLight('#9fdcff', 5);
    rim.position.set(5, 2, -4);
    sc.add(sun, rim, new THREE.HemisphereLight('#cfe6f5', '#39434a', 1.6));
    r.setPixelRatio(1);
    r.setSize(size, size, false);
    for (const ch of chars) {
      const v = new SkiView(ch);
      v.setPose({ x: 60, y: 6, z: 250 }, { x: 0, y: 0, z: 0, w: 1 });
      v.animate({ steer: 0, drift: 0, speed: 6, nitro: 0, air: false, vy: 0, stun: 0 }, 0.4, 0.3);
      sc.add(v.root);
      cam.position.set(62.05, 7.42, 253.1);
      cam.lookAt(59.98, 7.13, 249.95);
      cam.updateMatrixWorld();
      sc.background = new THREE.Color(ch.color).lerp(new THREE.Color('#0c1116'), 0.72);
      r.setRenderTarget(null);
      r.render(sc, cam);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(r.domElement, 0, 0, size, size);
      out[ch.id] = c.toDataURL('image/png');
      v.dispose();
    }
    r.toneMapping = old;
    this.resize();
    return out;
  }

  /** 把 3D 位置換成畫面上的比例座標（0～1），在鏡頭後面時回傳 null */
  toScreen(x, y, z) {
    d3.set(x, y, z).project(this.camera);
    return d3.z < 1 ? { x: d3.x * 0.5 + 0.5, y: 0.5 - d3.y * 0.5 } : null;
  }

  /** 第一人稱儀表板上的氮氣格在畫面哪裡 */
  dashNitro() {
    this.cockpit.dash.localToWorld(d3.set(0.13, 0.005, 0));
    return this.toScreen(d3.x, d3.y, d3.z);
  }

  dispose() {
    this.post?.dispose();
    this.wake.dispose();
    this.ocean.spectrum.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** alpha：固定步長插值；focus：鏡頭跟隨的車（null＝由外部擺鏡頭） */
  update(dt, alpha, focus, steps, telemetry) {
    const { sim, ocean } = this;
    this.t += dt;
    U.uTime.value = sim.t - (1 - alpha) / 60;
    const cam = this.camera.position;
    const list = sim.list ?? [];
    list.forEach((s, i) => {
      const v = this.views[i];
      if (!v) return;
      v.camPos = cam;
      v.update(s, alpha, dt, this.t);
    });
    const fp = focus ? this.views[list.indexOf(focus)]?.root.position : null;
    const mine = this.views[this.playerIndex];
    if (mine) {
      const first = !!focus && this.chase.first;
      mine.setFirstPerson(first);
      this.cockpit.root.visible = first;
      if (first && telemetry) this.cockpit.update(telemetry, dt);
    }
    if (focus && fp) this.chase.update(focus, fp, dt, false, this.views[list.indexOf(focus)].root.quaternion);

    // 水花
    list.forEach((s, i) => {
      const v = this.views[i];
      if (!v) return;
      const d = v.root.position.distanceTo(cam);
      const g = this.q.sprayGain * (s === focus ? 1 : clamp(1 - (d - 12) / 85, 0, 1) * 0.42);
      if (steps > 0) this.fx[i].update(s, Math.min(dt, 0.05), g, s.surf[2].h);
      const b = ocean.uniforms.uBlob.value[i];
      const r = v.root.position;
      b.set(r.x, r.z, Math.atan2(s.fwd.x, s.fwd.z), r.y - 0.1);
    });
    for (let i = list.length; i < 6; i++) ocean.uniforms.uBlob.value[i].set(1e5, 0, 0, 0);
    this.spray.update(steps > 0 ? dt : 0);

    // 尾流：固定 60 Hz 推進
    if (steps > 0) {
      const c = focus ?? this.center ?? list[0];
      const look = 26;
      const src = list.map((s) => {
        const sp = clamp(s.speed / 30, 0, 1.3);
        const wet = clamp(s.imm * 2.2, 0, 1);
        const sl = clamp(Math.abs(s.slip) * 1.7, 0, 1);
        return {
          x: s.p.x - s.fwd.x * 0.7,
          z: s.p.z - s.fwd.z * 0.7,
          press: wet * (0.018 + 0.05 * sp + 0.05 * sl * sp),
          foam: wet * clamp(0.12 + 0.8 * sp + sl * 0.4, 0, 1) * (s.speed > 2 ? 1 : 0),
          width: 0.62 + 0.75 * sl + (s.nitroOn ? 0.25 : 0),
        };
      });
      const cx = c ? c.p.x + this.camera.getWorldDirection(d3).x * look : cam.x;
      const cz = c ? c.p.z + d3.z * look : cam.z;
      this.wake.update(cx, cz, src, steps);
    }
    this.scenery.update(sim.t, dt, cam, steps > 0 ? this.spray : null);
    this.scenery.lamps.forEach((l, i) => {
      ocean.uniforms.uLamp.value[i].copy(l);
      ocean.uniforms.uLampCol.value[i].setRGB(2.4, 2.2, 1.6);
    });
    this.sun.target.position.set(0, 0, 0);
    ocean.update(this.camera, this.wake, this.mirror);

    if (focus) {
      const target = focus.nitroOn ? 1 : focus.mini > 0 ? 0.6 : clamp((focus.speed - 24) / 40, 0, 0.32);
      this.rush = lerp(this.rush, this.chase.reduced ? target * 0.2 : target, 1 - Math.exp(-dt * 6));
    } else this.rush = lerp(this.rush, 0, 1 - Math.exp(-dt * 6));
    this.streaks.update(dt, this.chase.reduced ? 0 : clamp(this.rush * 1.1 - 0.12, 0, 1), this.camera.aspect);
    this.wet = Math.max(0, this.wet - dt * 0.55);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3);
    this.post?.set(this.rush, this.wet, this.hitFlash, this.t, !!focus && this.chase.first && !this.chase.back);
  }

  render(dt) {
    this.renderer.info.reset();
    this.mirror?.render();
    if (this.post) this.post.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
const d3 = new THREE.Vector3();
