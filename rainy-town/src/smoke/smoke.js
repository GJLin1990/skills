import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { N8AOPass } from 'n8ao';
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setSize(innerWidth, innerHeight);
const gl = renderer.getContext();
const dbg = gl.getExtension('WEBGL_debug_renderer_info');
console.warn('GL:', gl.getParameter(gl.VERSION), dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '', 'maxTex', gl.getParameter(gl.MAX_TEXTURE_SIZE));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8899aa);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200); camera.position.set(4, 3, 6); camera.lookAt(0, 0.5, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.5));
const g = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0x777777 })); g.rotation.x = -Math.PI / 2; scene.add(g);
for (let i = 0; i < 30; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1 + Math.random() * 2, 1), new THREE.MeshStandardMaterial({ color: 0xccbbaa, emissive: i % 7 === 0 ? 0xff8833 : 0, emissiveIntensity: 3 })); m.position.set((i % 6) * 1.3 - 3, 0.5, Math.floor(i / 6) * 1.3 - 3); scene.add(m); }
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType }));
const ao = new N8AOPass(scene, camera, innerWidth, innerHeight); ao.configuration.aoRadius = 1; ao.configuration.intensity = 3; composer.addPass(ao);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.6, 1.0));
composer.addPass(new OutputPass());
let n = 0; const t0 = performance.now();
function loop() { composer.render(); n++; if (n === 5) { console.warn('5 frames ms', (performance.now() - t0).toFixed(0)); window.__ready = true; } requestAnimationFrame(loop); }
loop();
