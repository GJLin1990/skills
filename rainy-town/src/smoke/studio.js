// Neutral overcast "photo studio" for checking a single asset in isolation.
// URL params: cam=x,y,z,tx,ty,tz   t=<seconds>   bg=hex
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function createStudio({ ground = true, groundSize = 40 } = {}) {
  const q = new URLSearchParams(location.search);
  const canvas = document.getElementById('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(q.get('bg') ? '#' + q.get('bg') : 0x8f9aa0);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight(0xcfd8de, 0x5c6058, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(4, 9, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -8; sc.right = 8; sc.top = 8; sc.bottom = -8; sc.near = 0.5; sc.far = 30; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  if (ground) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), new THREE.MeshStandardMaterial({ color: 0x6f7678, roughness: 0.85 }));
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  }
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 200);
  const cam = (q.get('cam') || '2.6,1.5,3.6,0,0.9,0').split(',').map(Number);
  camera.position.set(cam[0], cam[1], cam[2]); camera.lookAt(cam[3] || 0, cam[4] || 0, cam[5] || 0);
  const state = { time: Number(q.get('t') || 0), update: null, frames: 0 };
  const render = () => { if (state.update) state.update(state.time, 1 / 60); renderer.render(scene, camera); state.frames++; };
  window.__game = {
    renderFrames: async (n = 1) => { for (let i = 0; i < n; i++) render(); },
    setCam: (x, y, z, tx, ty, tz) => { camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); },
    setTime: (t) => { state.time = t; },
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    scene, camera, renderer, state,
  };
  return { scene, camera, renderer, q, state, start() { render(); render(); window.__ready = true; } };
}
