// 雨日知更街 — bootstrap, render loop, third-person camera and player control.
import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { SignAtlas } from './atlas.js';
import { Batcher } from './lib/geo.js';
import { RNG, clamp, lerp, smoothstep } from './lib/util.js';
import { installFog, createSky, createMountains, FOG_COLOR } from './fx/atmosphere.js';
import { createWetSystem } from './fx/wet.js';
import { createRain, createMist, createHalos, createDrips } from './fx/rain.js';
import { createSteam } from './fx/steam.js';
import { createPost } from './fx/post.js';
import { createFlora } from './world/flora.js';
import { buildTown, ROAD } from './world/street.js';
import { dressTown } from './world/dressing.js';
import { DIM } from './world/buildings.js';
import { createFurniture } from './world/furniture.js';
import { createStalls } from './world/stalls.js';
import { createVehicles } from './world/vehicles.js';
import { createCast } from './world/cast.js';
import { createPeople } from './world/people.js';

const q = new URLSearchParams(location.search);
const SHOT = q.has('shot');
const TOUCH = matchMedia('(pointer: coarse)').matches;
const QUALITY = q.get('q') || (TOUCH ? 'medium' : 'high');
const Q = { high: { dpr: 1.5, refl: 0.5, shadow: 2048, rain: 15000, ao: true, lights: 8, people: 20, shadowEvery: 1 }, medium: { dpr: 1.25, refl: 0.4, shadow: 1536, rain: 8000, ao: true, lights: 6, people: 14, shadowEvery: 2 }, low: { dpr: 1, refl: 0.33, shadow: 1024, rain: 4500, ao: false, lights: 4, people: 9, shadowEvery: 3 } }[QUALITY] || {};
const flags = { rain: !q.has('norain'), ao: !q.has('noao') && Q.ao, bloom: !q.has('nobloom'), refl: !q.has('norefl'), smaa: !q.has('nosmaa'), people: !q.has('nopeople') };

const VIEWS = {
  hero: { pos: [0.35, 2.28, 9.55], look: [0.35, -0.17, -6.0], fov: 58 },
  classic: { pos: [1.25, 2.3, 10.4], look: [-0.5, 2.2, -30], fov: 50 },
  wide: { pos: [0.4, 4.2, 15], look: [0, 3.2, -30], fov: 58 },
  low: { pos: [1.7, 0.5, 3.2], look: [-0.5, 1.45, -20], fov: 50 },
  arcade: { pos: [-6.1, 1.75, 11.5], look: [-5.6, 1.6, -20], fov: 55 },
  stall: { pos: [0.4, 1.7, 7.2], look: [-4.2, 1.4, 3.6], fov: 48 },
  plaza: { pos: [1.5, 2.2, -10.5], look: [16, 3.2, -28], fov: 55 },
  gate: { pos: [0.6, 1.9, -27], look: [0, 4.4, -44], fov: 50 },
  back: { pos: [-0.8, 2.1, -22], look: [0.4, 2.4, 10], fov: 52 },
  top: { pos: [0, 62, -14], look: [0, 0, -14.01], fov: 50 },
  aerial: { pos: [20, 24, 26], look: [0, 3, -16], fov: 50 },
};

async function boot() {
  installFog();
  const canvas = document.getElementById('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
  const dpr = SHOT ? Number(q.get('dpr') || 1) : Math.min(window.devicePixelRatio || 1, Q.dpr);
  renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(FOG_COLOR, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG_COLOR, Number(q.get('fog') ?? 0.0088));
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.25, 1500);

  // ---- sky, far mountains, image-based ambient from the same sky ----
  const sky = createSky(); sky.mesh.scale.setScalar(1); scene.add(sky.mesh);
  const mountains = createMountains(); scene.add(mountains.group);
  { const pm = new THREE.PMREMGenerator(renderer); const es = new THREE.Scene(); const s2 = createSky(); es.add(s2.mesh); scene.environment = pm.fromScene(es, 0.03, 0.1, 100).texture; scene.environmentIntensity = Number(q.get('env') ?? 0.62); pm.dispose(); }

  // ---- lights: soft overcast key from ahead-right, cool sky fill ----
  const num = (k, d) => (q.get(k) !== null ? Number(q.get(k)) : d);
  const hemi = new THREE.HemisphereLight(0xbcd6ee, 0x5d6670, num('hemi', 0.62)); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xd9e6f2, num('key', 0.78)); const KEY_DIR = new THREE.Vector3(0.34, 1.0, -0.5).normalize();
  key.castShadow = true; key.shadow.mapSize.set(Q.shadow, Q.shadow); key.shadow.radius = 5.5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.07;
  { const c = key.shadow.camera; c.left = -44; c.right = 44; c.top = 44; c.bottom = -44; c.near = 1; c.far = 170; }
  scene.add(key); scene.add(key.target);

  // ---- world ----
  const mat = createMaterials({ quality: QUALITY === 'low' ? 0 : 1 });
  const atlas = new SignAtlas({ size: 2048, intensity: num('sign', 1.2) });
  const wet = createWetSystem(renderer, { scale: Q.refl }); wet.uniforms.uReflOn.value = flags.refl ? 1 : 0;
  const flora = createFlora(mat);
  const B = new Batcher({ chunk: 24 });
  const env = { B, mat, atlas, wet, flora, rng: new RNG(2026), furn: createFurniture(mat, atlas), stalls: createStalls(mat, atlas), vehicles: createVehicles(mat, atlas) };
  const town = buildTown(env);
  dressTown(env, town);
  const world = new THREE.Group(); world.name = 'world'; scene.add(world);
  const staticMeshes = B.build(world);
  const wetMeshes = staticMeshes.filter(m => m.material.userData.wet);
  // rain shelter map from the static town (before foliage and people exist)
  const rainMap = wet.bakeRainMap(world, { x0: -34, z0: -134, w: 68, d: 172 }, 6);
  const floraMeshes = flora.build(scene);

  // ---- weather ----
  const rain = createRain(wet.uniforms, { count: Q.rain }); if (flags.rain) scene.add(rain.group);
  const mist = createMist({}); if (flags.rain) scene.add(mist.group);
  const steam = createSteam(town.steam); scene.add(steam.mesh);
  const dripLines = []; for (const side of ['L', 'R']) for (const l of town.lots[side]) { if (l.spec.far) continue; const sx = l.side; const a = l.awning;
    const x = a ? sx * (ROAD - a.out) : sx * (ROAD - 0.02), y = a ? a.y - 0.24 : DIM.H0 - 0.64; dripLines.push({ a: new THREE.Vector3(x, y, l.z0 - 0.15), b: new THREE.Vector3(x, y, l.z1 + 0.15) }); }
  const drips = createDrips(dripLines, { perMeter: QUALITY === 'high' ? 3.4 : 2 }); if (flags.rain) scene.add(drips.mesh);
  const halos = createHalos(town.lanterns.map(p => ({ pos: p, color: [1.0, 0.56, 0.22], size: 1.5 }))); scene.add(halos.points);

  // ---- warm local lights: a small pool of point lights that follows the nearest lanterns / shops ----
  const PL = Number(q.get('pl') ?? 8.5);
  const pool = []; for (let i = 0; i < Q.lights; i++) { const l = new THREE.PointLight(0xffaa66, 0, 14, 1.7); scene.add(l); pool.push({ light: l, anchor: null, k: 0 }); }
  const anchors = town.lights.filter(a => a && a.pos);
  for (const a of anchors) { if (!['shop', 'lantern', 'temple'].includes(a.kind)) { a.intensity = Math.min(0.85, (a.intensity || 1) * 0.1); a.distance = Math.min(a.distance || 9, 8); } }
  const focus = new THREE.Vector3();
  function updateLights(dt) {
    const scored = anchors.map(a => ({ a, d: a.pos.distanceTo(focus) - (a.kind === 'shop' ? 0 : 3) })).sort((x, y) => x.d - y.d).slice(0, pool.length);
    const wanted = new Set(scored.map(s => s.a));
    for (const p of pool) { if (p.anchor && !wanted.has(p.anchor)) { p.k = Math.max(0, p.k - dt * 2.5); if (p.k === 0) p.anchor = null; } }
    for (const s of scored) { if (pool.some(p => p.anchor === s.a)) continue; const free = pool.find(p => !p.anchor); if (free) { free.anchor = s.a; free.k = 0; } }
    for (const p of pool) {
      if (!p.anchor) { p.light.intensity = 0; continue; }
      if (wanted.has(p.anchor)) p.k = Math.min(1, p.k + dt * 2.5);
      const a = p.anchor; p.light.position.copy(a.pos); p.light.color.setRGB(a.color[0], a.color[1], a.color[2]); p.light.distance = a.distance || 12;
      const flick = a.kind === 'lantern' || a.kind === 'temple' ? 0.94 + 0.06 * Math.sin(time * 7.3 + a.pos.z) : 1;
      p.light.intensity = (a.intensity || 1) * PL * p.k * flick;
    }
  }

  // ---- post ----
  const post = createPost(renderer, scene, camera, { ao: flags.ao, smaa: flags.smaa, bloom: flags.bloom });
  post.grade.uniforms.uExposure.value = Number(q.get('exp') || 1.12);
  if (q.get('bloom')) post.bloomPass.strength = Number(q.get('bloom')); if (q.get('bth')) post.bloomPass.threshold = Number(q.get('bth')); if (q.get('aoi')) post.n8.configuration.intensity = Number(q.get('aoi'));

  // ---- people ----
  const cast = createCast({ scene, mat, town, enabled: flags.people, count: Q.people, createPeople });
  const player = cast.player;

  // ---- camera rig & controls ----
  const P = { pos: new THREE.Vector3(0.05, 0, 5.8), yaw: Math.PI, speed: 0, run: false };
  const rig = { yaw: Math.PI, pitch: 0.15, dist: 3.75, shoulder: 0.3 };
  const input = { x: 0, y: 0, keys: new Set(), drag: null, stick: null };
  let mode = SHOT ? 'free' : 'title'; let time = Number(q.get('t') || 0), started = false, blend = 0;
  const freeView = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50 };
  const setView = (v) => { const d = typeof v === 'string' ? VIEWS[v] : v; if (!d) return false; freeView.pos.fromArray(d.pos); freeView.look.fromArray(d.look); freeView.fov = d.fov || 50; mode = 'free'; return true; };
  setView(q.get('view') || 'hero');
  if (q.get('cam')) { const c = q.get('cam').split(',').map(Number); setView({ pos: c.slice(0, 3), look: c.slice(3, 6), fov: c[6] || 50 }); }

  const groundY = (x, z) => { const inPlaza = z < town.PLAZA.z0 && z > town.PLAZA.z1 && x > 0; const inAlley = z < town.ALLEY.z0 && z > town.ALLEY.z1 && x < 0; return (Math.abs(x) > ROAD && !inPlaza && !inAlley && z < 40) ? DIM.CURB : 0; };
  function constrain(p) {
    const inPlaza = p.z < town.PLAZA.z0 - 0.3 && p.z > town.PLAZA.z1 + 0.3, inAlley = p.z < town.ALLEY.z0 - 0.3 && p.z > town.ALLEY.z1 + 0.3;
    const lim = ROAD + DIM.ARC - 0.45;
    p.x = clamp(p.x, inAlley ? -ROAD - 26 : -lim, inPlaza ? ROAD + 10.5 : lim); p.z = clamp(p.z, -104, 40);
    if (p.x > lim) p.z = clamp(p.z, town.PLAZA.z1 + 0.5, town.PLAZA.z0 - 0.5); if (p.x < -lim) p.z = clamp(p.z, town.ALLEY.z1 + 0.5, town.ALLEY.z0 - 0.5);
    for (const c of town.colliders) { const dx = p.x - c.x, dz = p.z - c.z; const d = Math.hypot(dx, dz), r = c.r + 0.28; if (d < r && d > 1e-4) { p.x = c.x + dx / d * r; p.z = c.z + dz / d * r; } }
    // arcade columns
    if (Math.abs(Math.abs(p.x) - (ROAD + 0.25)) < 0.5 && !inPlaza && !inAlley) for (const side of ['L', 'R']) for (const l of town.lots[side]) for (const zz of [l.z0, l.z1]) { if ((side === 'L') !== (p.x < 0)) continue; const cx = Math.sign(p.x) * (ROAD + 0.25), dx = p.x - cx, dz = p.z - zz; const d = Math.hypot(dx, dz); if (d < 0.62 && d > 1e-4) { p.x = cx + dx / d * 0.62; p.z = zz + dz / d * 0.62; } }
  }
  const _look = new THREE.Vector3(), _right = new THREE.Vector3(), _tgt = new THREE.Vector3(), _cam = new THREE.Vector3();
  function updatePlayer(dt) {
    let ix = input.x, iy = input.y;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) iy += 1; if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) iy -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) ix += 1; if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) ix -= 1;
    const mag = Math.min(1, Math.hypot(ix, iy)); let target = 0;
    if (mode === 'play' && mag > 0.08) {
      const fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw); const dx = fx * iy + -fz * ix, dz = fz * iy + fx * ix; const want = Math.atan2(dx, dz);
      let d = want - P.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); P.yaw += d * Math.min(1, dt * 9);
      target = (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || mag > 0.92 && input.stick ? 2.7 : 1.45) * mag;
    }
    P.speed = lerp(P.speed, target, Math.min(1, dt * 7));
    P.pos.x += Math.sin(P.yaw) * P.speed * dt; P.pos.z += Math.cos(P.yaw) * P.speed * dt; constrain(P.pos);
    P.pos.y = lerp(P.pos.y, groundY(P.pos.x, P.pos.z), Math.min(1, dt * 12));
    if (player) { player.root.position.copy(P.pos); player.root.rotation.y = P.yaw; player.update(dt, P.speed); }
  }
  const rigCur = { shoulder: rig.shoulder, dist: rig.dist };
  function rigPose(outPos, outLook, dt = 0.016) {
    const pPlaza = P.pos.z < town.PLAZA.z0 && P.pos.z > town.PLAZA.z1, pAlley = P.pos.z < town.ALLEY.z0 && P.pos.z > town.ALLEY.z1;
    const inArcade = Math.abs(P.pos.x) > ROAD + 0.25 && !pPlaza && !pAlley, tight = inArcade || (pAlley && P.pos.x < -ROAD);
    rigCur.shoulder = lerp(rigCur.shoulder, tight ? 0.28 : rig.shoulder, Math.min(1, dt * 3)); rigCur.dist = lerp(rigCur.dist, tight ? Math.min(rig.dist, 3.5) : rig.dist, Math.min(1, dt * 3));
    const cp = Math.cos(rig.pitch), sp = Math.sin(rig.pitch); _look.set(Math.sin(rig.yaw) * cp, -sp, Math.cos(rig.yaw) * cp); _right.set(-Math.cos(rig.yaw), 0, Math.sin(rig.yaw));
    _tgt.copy(P.pos).add(new THREE.Vector3(0, 1.62, 0)).addScaledVector(_right, rigCur.shoulder);
    outPos.copy(_tgt).addScaledVector(_look, -rigCur.dist); outPos.y += 0.1;
    // keep the camera out of walls, columns and ceilings
    const inPlaza = outPos.z < town.PLAZA.z0 && outPos.z > town.PLAZA.z1, inAlley = outPos.z < town.ALLEY.z0 && outPos.z > town.ALLEY.z1;
    const lim = ROAD + DIM.ARC - 0.35;
    if (inArcade) { const sgn = Math.sign(P.pos.x); outPos.x = sgn * clamp(Math.abs(outPos.x), ROAD + 0.85, lim); }
    else outPos.x = clamp(outPos.x, inAlley ? -ROAD - 27 : -(ROAD - 0.5), inPlaza ? ROAD + 11 : ROAD - 0.5);
    if (pAlley && P.pos.x < -ROAD - 0.5) outPos.z = clamp(outPos.z, town.ALLEY.z1 + 0.45, town.ALLEY.z0 - 0.45);
    outPos.y = clamp(outPos.y, 0.5, inArcade ? 2.9 : 9);
    outLook.copy(_tgt).addScaledVector(_look, 12);
  }
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), rp = new THREE.Vector3(), rl = new THREE.Vector3();
  const fromCam = { pos: new THREE.Vector3().fromArray(VIEWS.hero.pos), look: new THREE.Vector3().fromArray(VIEWS.hero.look) };
  function updateCamera(dt) {
    if (mode === 'free') { camPos.copy(freeView.pos); camLook.copy(freeView.look); camera.fov = freeView.fov; }
    else {
      rigPose(rp, rl, dt);
      if (mode === 'title') {   // the title page leaves the left half to the type, so the traveller stands right of centre
        const s = Math.sin(time * 0.11), dx = camera.aspect > 1.2 ? -0.7 : 0; camPos.set(VIEWS.hero.pos[0] + dx + s * 0.12, VIEWS.hero.pos[1] + Math.sin(time * 0.17) * 0.04, VIEWS.hero.pos[2]); camLook.fromArray(VIEWS.hero.look); camLook.x += dx + s * 0.3; camera.fov = VIEWS.hero.fov;
        fromCam.pos.copy(camPos); fromCam.look.copy(camLook); }
      else { blend = Math.min(1, blend + dt * 0.55); const k = smoothstep(0, 1, blend); camPos.lerpVectors(fromCam.pos, rp, k); camLook.lerpVectors(fromCam.look, rl, k); camera.fov = lerp(VIEWS.hero.fov, 58, k); }
    }
    if (camera.aspect < 1.25) camera.fov = Math.min(88, 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * 1.25 / camera.aspect) * 180 / Math.PI);   // keep the street's width on tall screens
    camera.position.copy(camPos); camera.lookAt(camLook); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  // ---- frame ----
  const alwaysHidden = [...wetMeshes, rain.group, mist.group, steam.mesh, drips.mesh];
  const solidMeshes = staticMeshes.filter(m => !m.material.userData.wet).concat(floraMeshes); let frame = 0; const _c = new THREE.Vector3();
  function step(dt) {
    time += dt;
    updatePlayer(dt); cast.update(dt, time, camera); updateCamera(dt);
    focus.copy(mode === 'free' ? camera.position : P.pos); if (mode === 'free') { camera.getWorldDirection(_look); focus.addScaledVector(_look, 9); focus.y = 0; }
    updateLights(dt);
    key.target.position.set(focus.x * 0.5, 0, focus.z - 6); key.position.copy(key.target.position).addScaledVector(KEY_DIR, 90); key.target.updateMatrixWorld();
    sky.update(time); mountains.update(time); flora.update(time); rain.update(time); drips.update(time); mist.update(time, camera); steam.update(time); wet.update(time);
  }
  renderer.info.autoReset = false;
  function render() {
    renderer.info.reset();
    if (frame++ % Q.shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    // distance culling: far blocks are lost in the mist anyway, and reflections need even less
    const hidden = alwaysHidden.slice(); const cp = camera.position;
    for (const m of solidMeshes) { const d = _c.copy(m.geometry.boundingSphere.center).sub(cp).length() - m.geometry.boundingSphere.radius; m.visible = d < 210; if (d > 62) hidden.push(m); }
    for (const w of cast.walkers) if (w.person.root.position.distanceToSquared(cp) > 38 * 38) hidden.push(w.person.root);
    wet.render(scene, camera, hidden, 0);
    post.render(time);
  }
  function resize() {
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const s = renderer.getDrawingBufferSize(new THREE.Vector2()); post.setSize(s.x, s.y); wet.setSize(s.x, s.y); halos.setScale(s.y, camera.fov);
  }
  addEventListener('resize', resize); resize();

  await atlas.render(SHOT ? 9000 : 6000);
  step(1 / 30); render(); step(1 / 30); render();   // warm-up: compile shaders, upload textures

  // ---- debug / screenshot API ----
  window.__game = {
    renderFrames: async (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) { step(dt); render(); } },
    setView, setTime: (t) => { time = t; },
    setPlayer: (x, z, yaw) => { P.pos.set(x, groundY(x, z), z); if (yaw !== undefined) { P.yaw = yaw; rig.yaw = yaw; } rigPose(rp, rl, 10); },
    play: () => { mode = 'play'; blend = 1; }, rig, post, wet, rain, scene, camera, renderer, town, key, hemi, mat, atlas, P,
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, staticTris: Math.round(B.tris), pages: atlas.pages.length, lights: anchors.length }),
  };

  // ---- flow: studio splash -> title page -> play ----
  const $ = (id) => document.getElementById(id);
  let last = performance.now(), running = false;
  // adaptive resolution: trade pixels for a steady frame rate on slower GPUs
  let scale = 1, acc = 0, accN = 0;
  function adapt(ms) {
    acc += ms; accN++; if (accN < 45) return; const avg = acc / accN; acc = 0; accN = 0;
    const prev = scale; const floor = Math.max(0.6, 0.8 / dpr); if (avg > 34) scale = Math.max(floor, scale * 0.88); else if (avg < 20 && scale < 1) scale = Math.min(1, scale * 1.07);
    if (Math.abs(scale - prev) > 0.01) { renderer.setPixelRatio(dpr * scale); resize(); }
  }
  function loop(now) { if (!running) return; const ms = now - last; const dt = Math.min(0.05, ms / 1000); last = now; step(dt); render(); if (started) adapt(ms); requestAnimationFrame(loop); }
  const run = () => { if (running) return; running = true; last = performance.now(); requestAnimationFrame(loop); };
  if (SHOT) { window.CavisSplash && window.CavisSplash.kill(); if (q.has('play')) { mode = 'play'; blend = 1; } if (q.has('title')) { mode = 'title'; step(0.001); render(); $('title').classList.remove('hidden'); $('title').classList.add('show'); } window.__ready = true; return; }
  if (TOUCH) { document.body.classList.add('touch'); $('hint-desktop').textContent = '左下搖桿　移動　・　滑動畫面　轉動視角'; }
  if (window.CavisSplash) await window.CavisSplash.play();
  run(); $('title').classList.remove('hidden'); requestAnimationFrame(() => $('title').classList.add('show'));
  // rain ambience, synthesised: filtered noise for the downpour plus a softer patter layer
  const audio = { ctx: null, gain: null, on: true };
  function startAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC || audio.ctx) return; const ac = new AC(); audio.ctx = ac;
      const len = ac.sampleRate * 4, buf = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; } }
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7200;
      const low = ac.createBiquadFilter(); low.type = 'bandpass'; low.frequency.value = 240; low.Q.value = 0.6; const lowG = ac.createGain(); lowG.gain.value = 0.5;
      audio.gain = ac.createGain(); audio.gain.gain.value = 0; src.connect(hp); hp.connect(lp); lp.connect(audio.gain); src.connect(low); low.connect(lowG); lowG.connect(audio.gain); audio.gain.connect(ac.destination); src.start();
      audio.gain.gain.linearRampToValueAtTime(0.5, ac.currentTime + 2.5);
    } catch (e) { /* sound is optional */ }
  }
  $('snd').addEventListener('click', () => { audio.on = !audio.on; $('snd').textContent = audio.on ? '雨聲　開' : '雨聲　關'; $('snd').setAttribute('aria-pressed', String(audio.on)); if (!audio.ctx && audio.on) startAudio(); if (audio.gain) audio.gain.gain.setTargetAtTime(audio.on ? 0.5 : 0, audio.ctx.currentTime, 0.2); });
  const begin = () => {
    if (started) return; started = true; startAudio(); mode = 'play'; blend = 0; $('title').classList.add('leave'); setTimeout(() => $('title').classList.add('hidden'), 950);
    $('hud').classList.remove('hidden'); requestAnimationFrame(() => $('hud').classList.add('show')); setTimeout(() => { $('tip').style.opacity = 0; }, 9000);
  };
  $('start').addEventListener('click', begin);
  addEventListener('keydown', (e) => { if (!started && (e.code === 'Enter' || e.code === 'Space')) { begin(); return; } input.keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
  addEventListener('keyup', (e) => input.keys.delete(e.code)); addEventListener('blur', () => input.keys.clear());
  // drag to look (mouse or touch); the left-bottom stick moves on touch screens
  const stickEl = $('stick'), knob = $('knob');
  const stickAt = (e) => { const r = stickEl.getBoundingClientRect(); const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2); const m = Math.max(1, Math.hypot(dx, dy)); input.x = dx / m; input.y = -dy / m; knob.style.transform = `translate(${input.x * 36}px, ${-input.y * 36}px)`; };
  canvas.addEventListener('pointerdown', (e) => {
    if (!started) return;
    if (TOUCH) { const r = stickEl.getBoundingClientRect(); if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width * 0.95) { input.stick = e.pointerId; stickAt(e); canvas.setPointerCapture(e.pointerId); return; } }
    if (!input.drag) { input.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (input.stick === e.pointerId) { stickAt(e); return; }
    if (input.drag && input.drag.id === e.pointerId) { const dx = e.clientX - input.drag.x, dy = e.clientY - input.drag.y; input.drag.x = e.clientX; input.drag.y = e.clientY; rig.yaw -= dx * 0.0045; rig.pitch = clamp(rig.pitch + dy * 0.003, -0.25, 0.6); }
  });
  const up = (e) => { if (input.stick === e.pointerId) { input.stick = null; input.x = input.y = 0; knob.style.transform = ''; } if (input.drag && input.drag.id === e.pointerId) input.drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { rig.dist = clamp(rig.dist + e.deltaY * 0.003, 2.6, 7.5); e.preventDefault(); }, { passive: false });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { running = false; if (audio.ctx) audio.ctx.suspend(); } else { run(); if (audio.ctx && audio.on) audio.ctx.resume(); } });
  // keep the walker's place across a hot reload of the page
  try {
    const hot = window.claude && window.claude.hot;
    if (hot) {
      const restore = (d) => { if (d && d.started) { P.pos.set(d.x, 0, d.z); P.yaw = d.yaw; rig.yaw = d.cy; } };
      hot.snapshot(() => ({ x: P.pos.x, z: P.pos.z, yaw: P.yaw, cy: rig.yaw, started }));
      if (hot.ready) hot.ready(restore); else restore(hot.data);
    }
  } catch (e) { /* optional */ }
  window.__ready = true;
}

boot().catch((err) => {
  console.error(err); window.__fatal = String(err && err.stack || err);
  if (window.CavisSplash) window.CavisSplash.kill();
  const d = document.createElement('div'); d.id = 'err'; d.innerHTML = '<div><b>畫面無法啟動</b><br>這台裝置的瀏覽器可能不支援 WebGL 2。<br><small></small></div>'; d.querySelector('small').textContent = String(err && err.message || err); document.body.appendChild(d);
});
