import * as THREE from 'three';
import { buildings, groundY, LM, K, CREDIT } from './world/data.js';
import { installEnv, G, SUN, bakeFarShadow } from './fx/env.js';
import { createSky, createFarLand, createFogSea } from './fx/sky.js';
import { createGround } from './world/ground.js';
import { createCity, signSheet } from './world/city.js';
import { createDecks } from './world/roadways.js';
import { createPost } from './fx/post.js';
import { createGreens } from './world/greens.js';
import { createRain } from './fx/rain.js';
import { loadPbr } from './world/pbr.js';
import { createKerbs } from './world/kerbs.js';
import { createOutlet } from './outlet/index.js';
import { createSite, roofMap } from './outlet/site.js';
import { createFx } from './game/fx.js';
import { createSound } from './game/sound.js';
import { startGame } from './game/game.js';
import { createUI, loadSave } from './game/ui.js';
import { loadHuman } from './people/human.js';
import { toyWalls } from './game/toys.js';

const q = new URLSearchParams(location.search), SHOT = q.has('shot'), ui = createUI(), save = loadSave();
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches, tier = q.get('q') || (save.set.q !== 'auto' ? save.set.q : touch ? 'medium' : 'high');
const Q = { high: { tx: 1024, ao: 12, map: 4096, sky: 3072, far: 4096, shadow: 2048, msaa: 4, vol: 22, volRes: 0.5, refl: 0.5, tree: 90, rain: 15000, dpr: 1.5 }, medium: { tx: 512, ao: 8, map: 3072, sky: 2048, far: 3072, shadow: 1536, msaa: 2, vol: 14, volRes: 0.4, refl: 0.35, tree: 60, rain: 9000, dpr: 1.5 }, low: { tx: 512, ao: 0, map: 2048, sky: 1536, far: 2048, shadow: 1024, msaa: 0, vol: 9, volRes: 0.3, refl: 0, tree: 25, rain: 4500, dpr: 1 } }[tier] || {};
// 先做「點」：這一版只有 outlet。遠處的林口只當背景，太遠又矮的建築不畫
export const C0 = [-920, 230]; for (const b of buildings) { const d = Math.hypot(b.cx - C0[0], b.cz - C0[1]); if (d > 1500 || (d > 520 && b.h < 26)) b.skip = true; }
const breathe = () => SHOT ? null : new Promise(r => setTimeout(r));
try {
  installEnv(); const canvas = document.getElementById('game'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ui.fatal('顯示卡暫時停下來了，重新整理一次就會回來。進度都有存著。'); });
  const pr = () => SHOT ? 1 : Math.min(devicePixelRatio || 1, Q.dpr); renderer.setPixelRatio(pr()); renderer.setSize(innerWidth, innerHeight, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, 0.001); const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.08, 16000); scene.userData.cam = camera;
  const T = [performance.now()], lap = (n) => { T.push(performance.now()); SHOT && console.info(n, Math.round(T[T.length - 1] - T[T.length - 2])); }; const snd = createSound(), sndLoad = Promise.all([snd.preload(), snd.build()]);
  const heroLoad = loadHuman('hero'); await loadPbr(Q.tx); lap('pbr');
  const sky = createSky(renderer, Q.sky); scene.add(sky.mesh); scene.environment = sky.envs[0]; scene.environmentIntensity = 2.1; lap('sky'); await breathe();
  const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.60, 0.32), 6.5); sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); { const c = sun.shadow.camera; c.left = c.bottom = -46; c.right = c.top = 46; c.near = 1; c.far = 900; } sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target);
  const ground = createGround(renderer, Q); scene.add(ground.mesh, ground.markings); const kerbs = createKerbs(ground.mat); scene.add(kerbs); lap('ground'); await breathe();
  const signs = signSheet(), city = createCity(new Set([K.TEMPLE]), signs.tex); scene.add(city.group); lap('city'); await breathe(); const decks = createDecks(city.mr); scene.add(decks.group, createFarLand()); const sea = createFogSea(); scene.add(sea); lap('rest');
  const greens = createGreens(Q, [[-893, 230, 32], [-930, 215, 34], [-962, 192, 40], [-985, 180, 34], [-900, 268, 16], [-845, 400, 68], [-856, 340, 20], [-792, 334, 26]], [], [...C0, 620]); scene.add(greens.group); lap('greens ' + greens.count); await breathe();
  const outlet = await createOutlet(scene, ground.U, Q); lap('outlet'); await breathe();
  scene.updateMatrixWorld(true); bakeFarShadow(renderer, scene, Q.far, [C0[0], 262, C0[1], 560]); lap('far');
  const rain = createRain(Q.rain, roofMap(renderer, outlet.shell)); scene.add(rain.mesh); outlet.meta.walls.push(...toyWalls(0)); const site = createSite(outlet.meta), fx = createFx(scene, 1400), post = createPost(renderer, scene, camera, Q); post.resize();
  let babies = () => {}; // 時間流動後，天色從六點慢慢進到藍調時刻：天空、環境光、太陽一起換
  const setNight = (n) => { G.uNight.value = n; sun.intensity = 6.5 * (1 - Math.min(1, n * 1.25)); const dusk = n < 0.5; scene.environment = sky.envs[dusk ? 0 : 1]; scene.environmentIntensity = dusk ? 2.1 - (2.1 - 0.16) * (n / 0.5) ** 0.8 : 1.15; babies(n); };
  let time = 0, nf = 0;
  function frame(dt, real = dt) {
    time += dt; nf++; G.uTime.value = time; const f = G.uFocus.value; camera.getWorldDirection(f).multiplyScalar(26).add(camera.position); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(SUN, 420); sun.target.updateMatrixWorld();
    for (const d of city.details) d.visible = d.geometry.boundingSphere.center.distanceTo(camera.position) - d.geometry.boundingSphere.radius < 420;
    greens.update(camera.position); G.uFlow.value += dt * Math.max(G.uLife.value, W.flow || 0); renderer.info.autoReset = false; renderer.info.reset(); const eco = touch || W.slow, odd = nf & 1; renderer.shadowMap.autoUpdate = !eco; if (eco && !odd) renderer.shadowMap.needsUpdate = true; /* 手機：影子和地面倒影輪流更新 */ if (!eco || odd) ground.reflect(scene, camera, 253.95, [sea, ground.markings, kerbs, rain.mesh, ...W.noRefl, ...city.details]); W.pre && W.pre(); post.render(time);
  }
  const W = { hero: await heroLoad, noRefl: [], renderer, scene, camera, site, fx, post, rain, snd, sky, outlet, setNight, frame, tier, touch, slow: false, flow: 0, size() { renderer.setPixelRatio(pr() * (W.scale || 1)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.resize(); }, scale: 1 };
  const game = startGame(W, ui, save); babies = game.babies.night; lap('game'); await Promise.race([sndLoad, new Promise(r => setTimeout(r, SHOT ? 10 : 6000))]);
  window.__game = { ui, outlet, renderFrames: async (n) => { for (let i = 0; i < n; i++) frame(1 / 30); }, G, camera, scene, post, LM, ground, site, W, game, setNight, view: (p, l, fov = 66) => { const y = groundY(p[0], p[2]); camera.position.set(p[0], y + p[1], p[2]); camera.lookAt(l[0], groundY(l[0], l[2]) + l[1], l[2]); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }) };
  document.getElementById('cred').textContent = CREDIT;
  if (SHOT) { window.CavisSplash && window.CavisSplash.kill(); window.__game.view([-917, 1.7, 216.5], [-888, 7.5, 243], 70); window.__ready = true; }
  else { await game.warm(); window.__ready = true; if (q.has('nosplash') && window.CavisSplash) window.CavisSplash.kill(); else if (window.CavisSplash) await window.CavisSplash.play(); game.title(); }
} catch (e) { console.error(e); window.CavisSplash && window.CavisSplash.kill(); ui.fatal(/WebGL/i.test(e.message) ? '這台裝置的瀏覽器沒有開啟 3D 繪圖（WebGL2），換一個瀏覽器或更新系統再試試。' : '遊戲沒有載入成功，請檢查網路後重新整理。'); window.__fatal = String(e.stack || e); }
