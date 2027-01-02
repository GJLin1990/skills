// 舞台：渲染器、所有視圖物件、每幀更新。遊戲流程在 game.js，這裡只管「怎麼畫」。
import { frame } from '../ui/frame.js';
import * as THREE from 'three';
import { TIERS, guessTier } from './quality.js';
import { AFTER, U, applyTime, moodTime, timeOf, Sky } from './env.js';
import { makeNoiseTexture, makeSeaTexture } from './textures.js';
import { Ocean, WakeField } from './ocean.js';
import { Scenery } from './scenery.js';
import { Mirror, MIRROR_LAYER } from './mirror.js';
import { RacerView, racerMaterials } from './racer.js';
import { LandView } from './landview.js';
import { ItemView, BADGE_LAYER } from './itemview.js';
import { model, solidMaterial } from './solid.js';
import { Spray, KIND } from './spray.js';
import { SkiFx } from './fx.js';
import { Skids } from './skids.js';
import { ChaseCamera } from './camera.js';
import { Post } from './post.js';
import { Streaks } from './streaks.js';
import { Pip } from './pip.js';
import { Popper } from './popper.js';
import { StartLight } from './startlight.js';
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
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.26, 4200);
    this.camera.layers.enable(BADGE_LAYER);
    this.chase = new ChaseCamera(this.camera, sim);

    U.uNoise.value = makeNoiseTexture();
    U.uFine.value ??= new THREE.DataTexture(new Uint8Array([105, 127, 127, 153]), 1, 1);
    U.uFine.value.needsUpdate = true;
    this.seaTex = {};
    // 陸地沒有烘焙日照貼圖（改用陰影貼圖），給一格「全亮」的
    this.flat = new THREE.DataTexture(new Float32Array([1, 0, 80, -1000]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
    this.flat.needsUpdate = true;
    this.sun = new THREE.DirectionalLight('#fff', 3);
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.sky = new Sky();
    this.scene.add(this.sky.mesh);
    this.pmrem = new THREE.PMREMGenerator(renderer);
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
    if (this.q.post) this.post = new Post(renderer, this.scene, this.camera, this.q);
    this.setWorld(sim, time ?? 'day');
    this.#toneMode();
    this.resize();
  }

  /** 換地圖：海上與陸地的世界同時只留一個，手機記憶體才夠 */
  setWorld(sim, time = this.timeKey) {
    if (this.world === sim) return this.setTime(time);
    this.#dropWorld();
    this.world = this.sim = this.chase.sim = sim;
    const { renderer, scene, q } = this;
    U.uQuake.value.set(0, 0, 0, 0); // 上一張地圖震到一半就離開的話，地面要放平
    if (sim.land) {
      this.scenery = new LandView(scene, sim, q);
      this.skids = new Skids(sim.map.id, [160, 420, 700][this.tier]);
      scene.add(this.skids.mesh);
    } else {
      this.ocean = new Ocean(renderer, timeOf('sea', time), q);
      scene.add(this.ocean.mesh);
      this.wake = new WakeField(renderer, q.wake);
      this.scenery = new Scenery(scene, sim, q);
      if (this.tier > 0) this.mirror = new Mirror(renderer, scene, this.camera, this.tier);
    }
    if (this.font) this.scenery.drawBanners(this.font);
    this.light = new StartLight(sim.map.id);
    scene.add(this.light.group);
    this.spray.setLand(sim.land ? sim.map.id : null);
    this.spray.clear();
    this.setTime(time);
  }

  #dropWorld() {
    if (!this.world) return;
    for (const v of this.views) v.dispose();
    this.views = [];
    this.setGhost(null);
    this.setItems(false);
    this.light.dispose();
    if (this.world.land) {
      this.scenery.dispose();
      this.skids.dispose();
      this.skids = null;
    } else {
      this.ocean.mesh.removeFromParent();
      this.ocean.spectrum.dispose();
      this.ocean.mesh.geometry.dispose();
      this.ocean.mesh.material.dispose();
      this.wake.dispose();
      this.mirror?.dispose();
      const g = this.scenery.group;
      g.removeFromParent();
      g.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        o.geometry?.dispose();
        for (const m of [o.material].flat()) (m?.map?.dispose(), m?.dispose?.());
      });
      for (const t of Object.values(this.seaTex)) t.dispose();
      this.seaTex = {};
    }
    this.scenery = this.ocean = this.wake = this.mirror = null;
  }

  #toneMode() {
    this.renderer.toneMapping = this.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.time.exposure;
    this.spray.mat.uniforms.uDirect.value = this.post ? 0 : 1;
  }

  setTime(key) {
    const { sim } = this;
    const t = timeOf(sim.map.id, key);
    this.time = t;
    this.timeKey = key;
    applyTime(t);
    this.moodWas = 0;
    if (sim.land) U.uSea.value = this.flat;
    else {
      this.seaTex[key] ??= makeSeaTexture(sim.sea, [...sim.columns, ...sim.arch.filter((a) => a[3] < -5)], t.sun, seaStacks(sim));
      U.uSea.value = this.seaTex[key];
      this.ocean.setTime(t);
    }
    this.sun.position.copy(t.sun).multiplyScalar(sim.land ? 520 : 100);
    this.sun.color.copy(t.sunCol);
    this.sun.intensity = t.sunI;
    this.hemi.color.copy(t.mid).lerp(t.horizon, 0.55);
    this.hemi.groundColor.copy(t.ground);
    this.hemi.intensity = t.hemi * 1.55;
    const s = new THREE.Scene();
    const m = new THREE.Mesh(this.sky.mesh.geometry, this.sky.mat);
    m.frustumCulled = false;
    s.add(m);
    const old = this.env;
    this.env = this.pmrem.fromScene(s, 0, 0.1, 1000);
    racerMaterials(this.env.texture);
    old?.dispose();
    this.post?.setNight(t.night);
    this.setExposure(1);
    this.#shadow();
  }

  /** 陸地的日照陰影：場景不動，所以整張地圖只烘焙一次，之後每幀不花錢 */
  #shadow() {
    const { renderer: r, sun, sim } = this;
    const on = !!sim.land;
    r.shadowMap.enabled = on;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    sun.castShadow = on;
    this.shadowDue = false; // 上一張地圖還沒補畫的陰影不要留給海上，那裡沒有樹
    if (!on) return;
    const size = [1536, 3072, 4096][this.tier];
    if (sun.shadow.mapSize.x !== size) sun.shadow.mapSize.set(size, size);
    const c = sun.shadow.camera;
    if (c.right !== 268) {
      Object.assign(c, { left: -268, right: 268, top: 268, bottom: -268, near: 60, far: 1000 });
      c.updateProjectionMatrix();
    }
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = [0.5, 0.28, 0.22][this.tier];
    sun.target.position.set(0, 0, 0);
    this.shadowDue = true;
  }

  /** 陰影在下一次畫面之前補畫一次（所有佈景用簡化版投影） */
  #bakeShadow() {
    this.shadowDue = false;
    const { renderer: r } = this;
    this.scenery.scatter.all();
    r.shadowMap.needsUpdate = true;
    const t = (this.tiny ??= new THREE.WebGLRenderTarget(4, 4));
    r.setRenderTarget(t);
    const far = this.camera.far;
    this.camera.far = this.camera.near * 1.5; // 只要陰影，不要真的畫場景
    this.camera.updateProjectionMatrix();
    r.render(this.scene, this.camera);
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
    r.setRenderTarget(null);
    this.scenery.scatter.update(this.camera, true);
  }

  /** 依目前場上的車手建立外觀 */
  setRiders(list, font, playerIndex) {
    for (const v of this.views) v.dispose();
    RacerView.font = font;
    const water = !this.sim.land;
    const lv = this.tier;
    this.views = list.map((ch, i) => {
      const me = i === playerIndex || list.length === 1;
      const v = new RacerView(ch, { water, lod: me && lv > 0 ? 0 : 1, wheelLod: me && lv > 1 ? 0 : 1, fur: me ? [6, 12, 16][lv] : [0, 6, 10][lv] });
      if (i !== playerIndex) v.addTag(font);
      this.scene.add(v.root);
      return v;
    });
    this.fx = list.map(() => new SkiFx(this.spray));
    this.playerIndex = playerIndex;
    if (!this.popper) this.scene.add((this.popper = new Popper([160, 300, 420][lv])).group);
    this.popper.stop();
  }

  /** 道具賽的東西只在道具賽時存在 */
  setItems(on) {
    this.items?.dispose();
    this.items = on ? new ItemView(this.sim, this.q, this.badges) : null;
    this.pip?.dispose();
    this.pip = on ? new Pip(this.renderer, this.q) : null;
    if (this.items) this.scene.add(this.items.group);
  }

  /** 命中：拍第 i 台的反應給玩家看 */
  spot(i, sec) {
    const v = this.views[i];
    if (!v || !this.pip) return false;
    this.pip.start(v, this.sim.list[i], sec);
    this.scenery.scatter && (this.scenery.scatter.spot = v.root.position);
    return true;
  }

  /** 冠軍：第 i 台車兩邊各放一支拉炮。yaw 是鏡頭看過去的方向 */
  party(i, yaw) {
    const s = this.sim.list[i];
    if (!this.popper || !s) return;
    this.popper.on = i;
    this.popper.fire(yaw, s.v);
  }

  setFont(display) {
    this.font = RacerView.font = display;
    this.scenery.drawBanners(display);
  }

  setGhost(ch) {
    this.ghostView?.dispose();
    this.ghostView = ch ? new RacerView(ch, { ghost: true, water: !this.sim.land }) : null;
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
    this.renderer.autoClear = true; // 後製元件會把它關掉；不打開的話，每一格都疊在上一格上面
    this.q.sprayGain *= 0.6;
    this.#toneMode();
    this.resize();
  }

  /** 車手大頭照：直接用遊戲模型在主畫布上拍，再抄到 2D 畫布 */
  portraits(chars, size = 288) {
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
    r.setSize(size * 2, size * 2, false); // 畫兩倍大再縮，毛邊才不會一格一格的
    for (const ch of chars) {
      const v = new RacerView(ch, { water: false, lod: this.tier ? 0 : 1, fur: [6, 12, 14][this.tier] });
      v.setPose({ x: 60, y: 6, z: 250 }, { x: 0, y: 0, z: 0, w: 1 });
      for (let i = 0; i < 12; i++) v.animate({ steer: 0, drift: 0, speed: 0, nitro: 0, air: false, vy: 0, stun: 0, idle: true }, 0.05, 0.3 + i * 0.05);
      sc.add(v.root);
      v.root.updateMatrixWorld(true);
      v.animal.face3(d3); // 臉的中心
      cam.position.set(d3.x + 1.15, d3.y + 0.42, d3.z + 2.7);
      cam.lookAt(d3.x + 0.02, d3.y - 0.01, d3.z);
      cam.updateMatrixWorld();
      sc.background = new THREE.Color(ch.color).lerp(new THREE.Color('#fff4e2'), 0.35);
      r.setRenderTarget(null);
      r.render(sc, cam);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(r.domElement, 0, 0, size, size);
      out[ch.id] = c.toDataURL('image/png');
      v.dispose();
    }
    r.toneMapping = old;
    this.resize();
    return out;
  }

  /** 道具欄的小圖：同樣用遊戲裡的模型拍 */
  icons(list, size = 128) {
    const r = this.renderer;
    const out = {};
    const old = r.toneMapping;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    const cam = new THREE.PerspectiveCamera(18, 1, 0.1, 60);
    const sc = new THREE.Scene();
    const sun = new THREE.DirectionalLight('#fff3dd', 3.4);
    sun.position.set(-3, 5, 5);
    sc.add(sun, new THREE.HemisphereLight('#ffffff', '#a9b4c4', 2.4));
    r.setPixelRatio(1);
    r.setSize(size, size, false);
    for (const [id, bg] of list) {
      const { geo } = model(id);
      geo.computeBoundingSphere();
      const b = geo.boundingSphere;
      const m = new THREE.Mesh(geo, solidMaterial());
      m.position.copy(b.center).negate();
      const g = new THREE.Group();
      g.add(m);
      g.rotation.set(0.22, id === 'magnet' ? 0.25 : 0.38, 0);
      sc.add(g);
      cam.position.set(0, 0, b.radius * 6.5);
      cam.lookAt(0, 0, 0);
      sc.background = new THREE.Color(bg);
      r.setRenderTarget(null);
      r.render(sc, cam);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(r.domElement, 0, 0, size, size);
      out[id] = c.toDataURL('image/png');
      sc.remove(g);
    }
    r.toneMapping = old;
    this.resize();
    return out;
  }

  /** 整體亮度，1 是這個時段原本的樣子 */
  setExposure(k) {
    if (this.post) this.post.tone.exposure = this.time.exposure * k;
    this.renderer.toneMappingExposure = this.time.exposure * k;
  }

  /** 把 3D 位置換成畫面上的比例座標（0～1），在鏡頭後面時回傳 null */
  toScreen(x, y, z) {
    d3.set(x, y, z).project(this.camera);
    return d3.z < 1 ? { x: d3.x * 0.5 + 0.5, y: 0.5 - d3.y * 0.5 } : null;
  }

  dispose() {
    this.pip?.dispose();
    this.pip = null;
    this.post?.dispose();
    this.#dropWorld();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** alpha：固定步長插值；focus：鏡頭跟隨的車（null＝由外部擺鏡頭） */
  update(dt, alpha, focus, steps) {
    const { sim, ocean } = this;
    this.t += dt;
    U.uTime.value = sim.t - (1 - alpha) / 60;
    if (this.shadowDue) this.#bakeShadow();
    this.skids?.update(steps > 0 ? dt : 0);
    const cam = this.camera.position;
    const list = sim.list ?? [];
    list.forEach((s, i) => {
      const v = this.views[i];
      if (!v) return;
      v.camPos = cam;
      v.update(s, alpha, dt, this.t);
    });
    if (this.popper?.group.visible) this.popper.update(dt, this.views[this.popper.on]?.root.position ?? cam);
    const at = focus ? this.views[list.indexOf(focus)]?.root.position : null;
    if (at) this.chase.update(focus, at, dt);
    this.focus = at ? focus : null;

    if (this.scenery.monster) this.#quake(focus ?? list[0], alpha, !!at);
    if (sim.land) this.scenery.shadows(this.views);
    this.items?.update(sim.t, dt, this.camera, this.views);

    // 水花
    list.forEach((s, i) => {
      const v = this.views[i];
      if (!v || s.gone) return;
      const d = v.root.position.distanceTo(cam);
      const g = this.q.sprayGain * (s === focus ? 1 : clamp(1 - (d - 12) / 85, 0, 1) * 0.42);
      if (steps > 0) {
        this.fx[i].update(s, Math.min(dt, 0.05), g, s.surf[2].h, v.meta.wheel);
        this.skids?.lay(i, s, v.meta.wheel, d);
      }
      if (!ocean) return;
      const b = ocean.uniforms.uBlob.value[i];
      const r = v.root.position;
      b.set(r.x, r.z, Math.atan2(s.fwd.x, s.fwd.z), r.y - 0.1);
    });
    if (ocean) for (let i = list.length; i < 6; i++) ocean.uniforms.uBlob.value[i].set(1e5, 0, 0, 0);
    if (ocean && steps > 0) {
      this.#crests(Math.min(dt, 0.05), cam);
      this.#whirls(Math.min(dt, 0.05), cam);
    }
    if (!ocean && steps > 0) this.#spouts(Math.min(dt, 0.05), cam);
    this.spray.update(steps > 0 ? dt : 0);

    // 尾流：固定 60 Hz 推進
    if (ocean && steps > 0) {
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
    this.scenery.update(sim.t, dt, sim.land ? this.camera : cam, steps > 0 ? this.spray : null);
    if (sim.land) {
      // 鑽進地底：天光收起來、霧也收起來，靠水晶和蘑菇照明
      const g = this.scenery.cave;
      this.hemi.intensity = this.time.hemi * 1.55 * lerp(1, this.time.cave ?? (this.time.night > 0.5 ? 0.3 : 0.42), g);
      U.uFog.value = this.time.fog * (1 - 0.92 * g);
      const k = this.scenery.mood;
      if (k !== undefined && Math.abs(k - (this.moodWas ?? 0)) > 0.002) {
        this.moodWas = k;
        const t = this.time;
        const F = moodTime(t, k);
        this.sun.color.copy(t.sunCol).lerp(F.sunCol, k);
        this.sun.intensity = t.sunI * (1 - 0.22 * k);
        this.hemi.color.copy(t.mid).lerp(t.horizon, 0.55).lerp(F.sky, k);
        this.hemi.groundColor.copy(t.ground).lerp(F.ground, k);
      }
    }
    if (ocean) this.scenery.lamps.forEach((l, i) => {
      ocean.uniforms.uLamp.value[i].copy(l);
      ocean.uniforms.uLampCol.value[i].setRGB(2.4, 2.2, 1.6);
    });
    this.sun.target.position.set(0, 0, 0);
    ocean?.update(this.camera, this.wake, this.mirror);

    if (focus) {
      const target = focus.nitroOn ? 1 : focus.mini > 0 ? 0.6 : clamp((focus.speed - 24) / 40, 0, 0.32);
      this.rush = lerp(this.rush, this.chase.reduced ? target * 0.2 : target, 1 - Math.exp(-dt * 6));
    } else this.rush = lerp(this.rush, 0, 1 - Math.exp(-dt * 6));
    this.streaks.update(dt, this.chase.reduced ? 0 : clamp(this.rush * 1.1 - 0.12, 0, 1), this.camera.aspect);
    this.wet = Math.max(0, this.wet - dt * 0.55);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3);
    this.post?.set(this.rush, this.wet, this.hitFlash, this.t);
  }

  /** 下水道的水管：水沖到底的地方一直冒水霧、濺水珠 */
  #spouts(dt, cam) {
    for (const [x, y, z, r] of this.scenery?.piece?.userData.spouts ?? []) {
      const d = Math.hypot(x - cam.x, (y - cam.y) * 0.6, z - cam.z);
      if (d > 62) continue;
      this.spoutAcc = (this.spoutAcc ?? 0) + dt * 34 * r * this.q.sprayGain * clamp(1.25 - d / 62, 0.2, 1);
      for (; this.spoutAcc > 1; this.spoutAcc--) {
        const a = Math.random() * 6.283;
        const k = Math.sqrt(Math.random());
        const mist = Math.random() < 0.55;
        const o = (mist ? 0.7 : 1.7) * (0.4 + Math.random());
        this.spray.emit(x + Math.sin(a) * k * r * 1.2, y + 0.1, z + Math.cos(a) * k * r * 1.2, Math.sin(a) * o, (mist ? 0.9 : 2.2) + Math.random() * 2, Math.cos(a) * o, 0.7 + Math.random() * 0.8, mist ? 0.5 + Math.random() * 0.8 : 0.025 + Math.random() * 0.03, mist ? KIND.MIST : KIND.DROP, 5);
      }
    }
  }

  /** 怪物追著跑：每一步地板震一下。鏡頭輕輕頓一下、小動物彈一下、路邊的小東西跳起來，腳邊揚起灰塵 */
  #quake(who, alpha, mine) {
    const m = this.scenery.monster;
    const t = U.uTime.value;
    const dt = clamp(t - (this.quakeT ?? t), 0, 0.1);
    this.quakeT = t;
    const { slam, raceT, racing } = this.sim;
    const plan = slam && racing ? { n: slam.hits, to: slam.next - raceT - (alpha - 1) / 60, T: raceT } : null;
    const hit = m.update(t, dt, who && { s: who.s - ((1 - alpha) * who.speed) / 60, speed: who.speed, off: who.near?.off }, this.camera.position, plan);
    this.#ripple(dt);
    this.dread = mine ? m.dread : 0;
    const woke = this.scenery.piece.userData.men?.userData.woke;
    if (m.cue && m.cue !== 'slam') this.onMonster?.(m.cue, m.near, mine, m.at);
    if (m.beat) this.onMonster?.('beat', m.dread, mine);
    if (woke) this.onMonster?.('moan', clamp(1.25 - this.camera.position.distanceTo(woke) / 70, 0, 1) || 0, mine, woke);
    if (m.cue === 'slam') return this.#pound(m, mine);
    if (!hit || !dt) return;
    if (mine) this.chase.jolt(hit);
    for (const v of this.views) if (v?.animal) v.animal.sq.v += 1.1 * hit;
    if (m.group.visible && m.near > 0.05) {
      const n = Math.round(16 * hit * this.q.sprayGain);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283;
        const o = 2 + 5 * Math.random();
        const mist = i % 3 > 0;
        this.spray.emit(m.at.x + Math.sin(a) * 2, m.ground + 0.3, m.at.z + Math.cos(a) * 2, Math.sin(a) * o, mist ? 0.8 : 3 + 3 * Math.random(), Math.cos(a) * o, 0.6 + Math.random() * 0.5, mist ? 0.9 + Math.random() * 0.8 : 0.05 + Math.random() * 0.06, mist ? KIND.MIST : KIND.DROP, 0.8);
      }
    }
    this.onMonster?.('step', hit, mine, m.at);
  }

  /** 雙手拍在地板上：畫面震、地面一圈波浪跑出去、灰塵往外炸開、大家都彈起來 */
  #pound(m, mine) {
    const { x, y, z, shown } = m.epi;
    this.pounded = 0;
    U.uQuake.value.set(x, z, 1, this.chase.reduced ? 0.4 : 1.7);
    if (mine) this.chase.quake();
    for (const v of this.views) if (v?.animal) v.animal.sq.v += 3.6;
    const n = Math.round(110 * this.q.sprayGain);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + Math.random() * 0.1;
      const mist = i % 4 > 0;
      const o = mist ? 7 + 9 * Math.random() : 3 + 8 * Math.random();
      const r = shown ? 2.5 : 5;
      this.spray.emit(x + Math.sin(a) * r, y + 0.25, z + Math.cos(a) * r, Math.sin(a) * o, mist ? 0.7 + Math.random() : 4 + 6 * Math.random(), Math.cos(a) * o, 0.7 + Math.random() * 0.6, mist ? 1 + Math.random() * 1.1 : 0.06 + Math.random() * 0.1, mist ? KIND.MIST : KIND.DROP, 0.8);
    }
    this.onMonster?.('slam', shown ? 1 : 0.8, mine, m.epi);
  }

  /** 地面的波浪：往外跑，一邊跑一邊變矮 */
  #ripple(dt) {
    const w = U.uQuake.value;
    if (!(w.w > 0)) return;
    const was = this.pounded;
    const t = (this.pounded += dt);
    w.z += dt * 44;
    let a = 1.7 * Math.exp(-t * 1.35);
    for (const [at, k] of AFTER) {
      if (t > at) a += 0.9 * k * Math.min(1, (t - at) / 0.07) * Math.exp(-(t - at) * 2.6); // 餘震：地面又被頂起來一下
      if (t > at && was <= at) for (const v of this.views) if (v?.animal) v.animal.sq.v += 3.6 * k;
    }
    w.w = a * (this.chase.reduced ? 0.24 : 1) * clamp((3.3 - t) / 0.9, 0, 1);
  }

  /** 漩渦邊緣的水花，順著轉的方向甩出去，遠遠就看得到那裡有東西 */
  #whirls(dt, cam) {
    const { sim } = this;
    for (const w of sim.whirls) {
      const d = Math.hypot(w.x - cam.x, w.z - cam.z);
      if (d > 120) continue;
      this.whirlAcc = (this.whirlAcc ?? 0) + dt * 46 * this.q.sprayGain * clamp(1.3 - d / 110, 0.3, 1);
      for (; this.whirlAcc > 1; this.whirlAcc--) {
        const a = Math.random() * 6.283;
        const r = w.r * (0.72 + Math.random() * 0.34);
        const [s, c] = [Math.sin(a), Math.cos(a)];
        const k = 5 + Math.random() * 4;
        const x = w.x + s * r;
        const z = w.z + c * r;
        const mist = Math.random() < 0.4;
        this.spray.emit(x, sim.waves.height(x, z, sim.t) + 0.05, z, w.e * c * k - s * 1.5, 1.2 + Math.random() * 2.6, -w.e * s * k - c * 1.5, 0.5 + Math.random() * 0.6, mist ? 0.3 + Math.random() * 0.4 : 0.03 + Math.random() * 0.05, mist ? KIND.MIST : KIND.DROP);
      }
    }
  }

  /** 巨浪的浪尖一直有水花被風吹起來，遠遠就看得到 */
  #crests(dt, cam) {
    const { sim } = this;
    for (const w of sim.waves.swells) {
      const d = Math.hypot(w.x - cam.x, w.z - cam.z);
      if (d > 170) continue;
      this.crestAcc = (this.crestAcc ?? 0) + dt * 70 * this.q.sprayGain * clamp(1.3 - d / 150, 0.25, 1);
      if (d < 16) continue; // 自己飛過浪頭的時候，畫面要乾淨
      for (; this.crestAcc > 1; this.crestAcc--) {
        const b = (Math.random() * 2 - 1) * (w.half + 6);
        const a = Math.random() * 2.4 - 1;
        const x = w.x + w.tx * a - w.tz * b;
        const z = w.z + w.tz * a + w.tx * b;
        const k = 2 + Math.random() * 4;
        this.spray.emit(x, sim.waves.height(x, z, sim.t) + 0.1, z, w.tx * k, 1.6 + Math.random() * 3.4, w.tz * k, 0.8 + Math.random() * 0.8, 0.3 + Math.random() * 0.5, Math.random() < 0.6 ? KIND.MIST : KIND.DROP);
      }
    }
  }

  render(dt) {
    this.light.update(dt, this.camera, this.chase.reduced);
    this.renderer.info.reset();
    this.mirror?.render();
    const shy = this.#tooClose(dt);
    const { popper } = this;
    const warm = popper && !popper.warm; // 第一格先偷偷畫一次（什麼都看不到），衝線那一刻才不用等著色器編譯
    if (warm) popper.warm = popper.group.visible = true;
    if (this.post) this.post.render(dt);
    else this.renderer.render(this.scene, this.camera);
    if (warm) popper.stop();
    for (const v of shy) v.root.visible = true;
    const { pip } = this;
    if (!pip) return;
    for (const v of this.views) if (v.soft) v.setFade(1, v.lift); // 小視窗是另一支鏡頭，那裡不用淡出
    if (pip.on && !this.pipBox) pip.stop();
    if (pip.update(dt, this.ground)) pip.render(this.scene, this.pipBox, false, this.views, this.items?.box);
    else {
      if (this.scenery.scatter) this.scenery.scatter.spot = null;
      if (!pip.warm && this.views[1]) {
        // 開賽前先偷偷拍一張，第一次命中時才不會頓一下
        pip.warm = true;
        pip.start(this.views[1], this.sim.list[1], 1);
        pip.update(0, this.ground);
        pip.render(this.scene, [0, 0, 160, 90], true);
        pip.stop();
      }
    }
  }

  /** 緊跟在後面的車會剛好塞在鏡頭前、擋住半個畫面：整台一起淡出，離開了再淡回來。從旁邊經過的車不用，完整畫出來最自然 */
  #tooClose(dt) {
    this.camera.updateMatrixWorld();
    const m = this.camera.matrixWorldInverse;
    const me = this.views[this.sim.list.indexOf(this.focus)];
    const far = me ? Math.max(3.5, -d3.copy(me.root.position).applyMatrix4(m).z - 2) : 3.5; // 氮氣時鏡頭會拉遠，夾在中間的都算
    return this.views.filter((v, i) => {
      if (!v.root.visible) return false;
      let block = false;
      if (!this.focus) {
        // 標題、開場、終點：鏡頭從別台車旁邊飛過去
        block = this.sim.list[i] !== this.center && v.root.position.distanceTo(this.camera.position) < 3.7 * (v.grow ?? 1) * (v.block ? 1.15 : 1);
      } else if (this.sim.list[i] !== this.focus) {
        d3.copy(v.root.position).applyMatrix4(m);
        const k = v.grow ?? 1;
        const e = v.block ? 1.15 : 1; // 進去和出來的界線錯開，才不會在邊緣來回跳
        block = d3.z > -Math.max(far, 3.5 * k) * e && d3.z < 2.6 * k && Math.abs(d3.x) < 1.45 * k * e;
      }
      v.block = block;
      v.dim = clamp((v.dim ?? 1) + (block ? -dt : dt) / 0.1, 0, 1);
      v.setFade(v.dim, v.lift);
      if (v.dim > 0.02) return false;
      v.root.visible = false;
      return true;
    });
  }

  ground = (x, z) => this.sim.waves.height(x, z, this.sim.t);
}
const d3 = new THREE.Vector3();
