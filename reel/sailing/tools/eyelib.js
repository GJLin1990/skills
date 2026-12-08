// Eye-level shots are easier to write as "camera here, looking there": K(camX,camY,camZ, lookX,lookY,lookZ)
// returns the orbit key ({t,yaw,pitch,dist}) the capture tool interpolates.
const K = (px, py, pz, tx, ty, tz, fov) => {
  const dx = px - tx, dy = py - ty, dz = pz - tz; const dist = Math.hypot(dx, dy, dz);
  const k = { t: [tx, ty, tz], yaw: Math.atan2(dx, dz), pitch: Math.asin(dy / dist), dist };
  if (fov) k.fov = fov; return k;
};
module.exports = { K, PI: Math.PI };
