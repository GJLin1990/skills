// Studio page for the vehicles. URL: mode=scooter|sport|delivery|row|truck|car|taxi|bike|all|move  + studio params (cam=..)
import * as THREE from 'three';
import { createStudio } from './studio.js';
import { createMaterials } from '../materials.js';
import { SignAtlas } from '../atlas.js';
import { Batcher, M } from '../lib/geo.js';
import { RNG } from '../lib/util.js';
import { createVehicles } from '../world/vehicles.js';

(async () => {
  try {
    const st = createStudio({});
    const mode = st.q.get('mode') || 'scooter';
    const mat = createMaterials();
    const atlas = new SignAtlas({ size: 1024 });
    const veh = createVehicles(mat, atlas);
    const b = new Batcher({ chunk: 0 });
    const rng = new RNG(7);
    const counts = {};
    const on = st.q.get('lights') === '1';
    if (mode === 'scooter') counts.scooter = veh.addScooter(b, M(0, 0, 0), { color: 0x9fd0c0, style: 'classic', stand: 'center', lightsOn: on, helmet: st.q.get('helmet') || false, seed: 3 });
    if (mode === 'sport') counts.sport = veh.addScooter(b, M(0, 0, 0), { color: 0xb2281f, style: 'sport', stand: 'center', lightsOn: on, seed: 4 });
    if (mode === 'delivery') counts.delivery = veh.addScooter(b, M(0, 0, 0), { color: 0xe9e7e0, style: 'delivery', stand: 'center', boxColor: 0x2f8f5a, lightsOn: on, seed: 5 });
    if (mode === 'row' || mode === 'all') {
      const styles = ['classic', 'sport', 'classic', 'delivery', 'classic', 'sport', 'classic', 'classic'];
      for (let i = 0; i < 8; i++) {
        const o = { parked: true, color: veh.colors[(i * 5 + 2) % veh.colors.length], style: styles[i], seed: i + 1, helmet: [false, 'seat', 'mirror', false, 'seat', false, 'mirror', false][i], raincover: i === 2 || i === 6, basket: i === 4, steer: rng.range(0.3, 0.5) };
        counts['row' + i] = veh.addScooter(b, M(-2.6 + i * 0.74, 0, (mode === 'all' ? 2.2 : 0) + rng.range(-0.06, 0.06), (st.q.get('face') === 'front' ? 0 : Math.PI) + rng.range(-0.07, 0.07)), o);
      }
    }
    if (mode === 'truck' || mode === 'all') counts.truck = veh.addTruck(b, M(mode === 'all' ? -3.2 : 0, 0, mode === 'all' ? -1.5 : 0, mode === 'all' ? 0.2 : 0), { cargo: st.q.get('cargo') || 'crates', lettering: '好時光水果行', lightsOn: on, seed: 2 });
    if (mode === 'car') counts.car = veh.addCar(b, M(0, 0, 0), { color: 0xb8bfc6, lightsOn: on, seed: 1 });
    if (mode === 'taxi' || mode === 'all') counts.taxi = veh.addCar(b, M(mode === 'all' ? 1.2 : 0, 0, mode === 'all' ? -1.5 : 0, mode === 'all' ? -0.15 : 0), { taxi: true, lightsOn: mode === 'all' ? true : on, seed: 2 });
    if (mode === 'bike' || mode === 'all') counts.bike = veh.addBicycle(b, M(mode === 'all' ? 3.6 : 0, 0, mode === 'all' ? 1.6 : 0, mode === 'all' ? 1.2 : 0), { parked: mode === 'all', color: 0x7fa7a0, seed: 2 });
    if (mode === 'move') {
      const s = veh.makeScooter({ color: 0x2c5e9e, style: 'classic', lightsOn: true, seed: 9 }); s.position.set(-1, 0, 0); st.scene.add(s);
      const c = veh.makeCar({ taxi: true, lightsOn: true }); c.position.set(1.6, 0, 0); st.scene.add(c);
      st.state.update = (t) => { for (const w of s.userData.wheels) w.rotation.x = t * 6; for (const w of c.userData.wheels) w.rotation.x = t * 6; };
      counts.makeScooterMeshes = s.children.length + s.children[0].children.length; counts.makeCarMeshes = c.children.length;
      for (const p of [s.userData.seat, ...s.userData.grips]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.025), new THREE.MeshBasicMaterial({ color: 0xff00ff })); m.position.copy(p).add(s.position); st.scene.add(m); }
    }
    b.build(st.scene);
    await atlas.render(6000);
    console.warn('TRIS ' + JSON.stringify(counts));
    window.__counts = counts;
    st.start();
  } catch (e) { console.error('vehicles-test failed: ' + e.message + '\n' + e.stack); window.__fatal = true; }
})();
