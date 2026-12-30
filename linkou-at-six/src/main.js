import * as THREE from 'three';
import { installEnv, G, SUN, bakeFarShadow } from './fx/env.js';
import { createSky, createFarLand, createFogSea } from './fx/sky.js';
import { createGround } from './world/ground.js';
import { createCity, signSheet } from './world/city.js';
import { createDecks } from './world/roadways.js';
import { createPost } from './fx/post.js';
import { createGreens, createGrass } from './world/greens.js';
import { createProps } from './world/props.js';
import { createRain } from './fx/rain.js';
import { createLandmarks, SPOT } from './world/landmarks.js';
import { loadPbr } from './world/pbr.js';
import { createKerbs } from './world/kerbs.js';
import { createFacades } from './world/facade.js';
import { shopSheet, placeShops, createShops } from './world/shops.js';
import { createPlaces, CHERRY, NIGHT, CAFE } from './world/places.js';
import { groundY, LM, K, buildingAt } from './world/data.js';

const q = new URLSearchParams(location.search), SHOT = q.has('shot');
const Q = { high: { tx: 1024, ao: 12, facade: 26000, facR: 62, dpr: 1.5, map: 4096, sky: 3072, far: 4096, shadow: 2048, msaa: 4, vol: 22, volRes: 0.5, refl: 0.5, scoot: 60, cars: 26, people: 9, tree: 70, grass: 42000, rain: 15000 }, medium: { tx: 512, ao: 8, facade: 14000, facR: 42, dpr: 1.3, map: 3072, sky: 2048, far: 4096, shadow: 1536, msaa: 2, vol: 14, volRes: 0.4, refl: 0.35, scoot: 34, cars: 16, people: 6, tree: 45, grass: 20000, rain: 9000 }, low: { tx: 512, ao: 0, facade: 6000, facR: 26, dpr: 1, map: 2048, sky: 1536, far: 3072, shadow: 1024, msaa: 0, vol: 9, volRes: 0.3, refl: 0, scoot: 16, cars: 10, people: 3, tree: 25, grass: 6000, rain: 4500 } }[q.get('q') || 'high'];
installEnv();
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, 0.001); const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.12, 16000);
const T = [performance.now()]; const lap = (n) => { T.push(performance.now()); console.info(n, Math.round(T[T.length - 1] - T[T.length - 2])); };
await loadPbr(Q.tx); lap('pbr');
const sky = createSky(renderer, Q.sky); scene.add(sky.mesh); scene.environment = sky.envs[0]; scene.environmentIntensity = Number(q.get('env') || 0.85); lap('sky');
const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.60, 0.32), Number(q.get('sun') || 6.5)); sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); { const c = sun.shadow.camera; c.left = c.bottom = -46; c.right = c.top = 46; c.near = 1; c.far = 900; } sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target);
const ground = createGround(renderer, Q); scene.add(ground.mesh, ground.markings); const kerbs = createKerbs(ground.mat); scene.add(kerbs); console.info('kerb tris', kerbs.userData.tris); lap('ground');
const signs = signSheet(); const city = createCity(new Set([K.TEMPLE]), signs.tex); scene.add(city.group); const sheet = shopSheet(), placed = placeShops(), shops = createShops(scene, [...placed.list, ...CAFE], sheet.tex); lap('shops ' + placed.list.length); const fac = createFacades(scene, Q, signs.tex, placed.per); lap('city');
const decks = createDecks(city.mr); scene.add(decks.group); scene.add(createFarLand()); const sea = createFogSea(); scene.add(sea); lap('rest');
const greens = createGreens(Q, [[...SPOT.home, 17], [...SPOT.library, 9], [...SPOT.sport, 13], [SPOT.sport[0] + 17, SPOT.sport[1] - 6, 13], [...SPOT.outlet, 14], [...SPOT.hospital, 12], [...SPOT.temple, 10], [...NIGHT, 24], [883, -1003, 13]], CHERRY); scene.add(greens.group); const grass = createGrass(ground, Q.grass); scene.add(grass); const rain = createRain(Q.rain); scene.add(rain.mesh); lap('greens ' + greens.count); const solids = [], fixed = [], floors = []; const lands = createLandmarks(scene, city, decks.decks, floors, fixed); const extra = { bikes: [] }, places = createPlaces(scene, city, decks.decks, extra, floors, fixed); console.info('places', places.info.join('、')); const props = await createProps(scene, Q, solids, extra); lap('props ' + JSON.stringify(props.tris) + ' lamps ' + props.lamps.length);
scene.updateMatrixWorld(true); bakeFarShadow(renderer, scene, Q.far); lap('far');
const post = createPost(renderer, scene, camera, Q); post.resize();
let time = 0;
function frame(dt) {
  time += dt; G.uTime.value = time; const f = G.uFocus.value; camera.getWorldDirection(f).multiplyScalar(26).add(camera.position); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(SUN, 420); sun.target.updateMatrixWorld();
  for (const d of city.details) d.visible = d.geometry.boundingSphere.center.distanceTo(camera.position) - d.geometry.boundingSphere.radius < 620;
  lands.update(dt); shops.update(camera.position); places.update(camera.position); greens.update(camera.position); props.update(camera.position, dt, () => G.uLife.value); G.uFlow.value += dt * G.uLife.value;
  renderer.info.autoReset = false; renderer.info.reset(); fac.update(camera.position, SHOT); ground.reflect(scene, camera, groundY(camera.position.x, camera.position.z), [sea, ground.markings, kerbs, grass, rain.mesh, ...city.details]); post.render(time);
}
// 拍照用：站到某個招牌前面 d 公尺（左右偏 off），自動避開建築
const spot = (t, d = 30, off = 0, up = 0) => { let m = null; scene.traverse(e => { if (!m && e.userData.text === t) m = e; }); if (!m) return null; const p = m.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion())); let b = null; for (let k = 0; k < 40 && !b; k++) { const e = d * (1 + (k >> 3) * 0.2), a = off / d + ((k % 8) * 0.18) * (k % 2 ? 1 : -1), x = p.x + (n.x * Math.cos(a) - n.z * Math.sin(a)) * e, z = p.z + (n.z * Math.cos(a) + n.x * Math.sin(a)) * e; if (!buildingAt(x, z)) b = [x, 1.7 + up, z]; } b = b || [p.x + n.x * d, 1.7 + up, p.z + n.z * d]; window.__game.view(b, [p.x, p.y * 0.6 + (groundY(b[0], b[2]) + 1.7) * 0.4, p.z, 1], 72); return b.map(v => Math.round(v)); };
window.__game = { spot, places, placed, renderFrames: async (n) => { for (let i = 0; i < n; i++) frame(1 / 30); }, G, camera, scene, post, LM, SPOT, lands, view: (p, l, fov = 66) => { const y = groundY(p[0], p[2]); camera.position.set(p[0], (p[3] ? 0 : y) + p[1], p[2]); camera.lookAt(l[0], (l[3] ? 0 : groundY(l[0], l[2])) + l[1], l[2]); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, fac: fac.count() }) };
if (q.get('cam')) { const c = q.get('cam').split(',').map(Number); window.__game.view(c.slice(0, 3), c.slice(3, 6), c[6] || 66); } else window.__game.view([91, 60, -100], [-800, 10, 300]);
window.CavisSplash && window.CavisSplash.kill(); window.__ready = true;
