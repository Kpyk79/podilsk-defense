// Bus stops where the town's transport app shows them (a screenshot of its map, georeferenced against our roads,
// ±20 m): each is snapped to the nearest street and gets a pavilion (pad, back wall, roof, bench) and a sign post.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from '../world/height.js';
import { ROAD_KINDS } from './roads.js';

export const STOPS = [[184, -1712], [-634, -1596], [-109, -1596], [-1760, -1473], [211, -1405], [-1282, -1391], [-750, -1391], [-1037, -1262], [-1163, -1255], [-873, -1234], [921, -1118], [-532, -1098], [757, -1091], [631, -1057], [-1037, -1040], [460, -1033], [2060, -1009], [246, -989], [1896, -962], [-27, -934], [-198, -904], [1603, -900], [1398, -859], [989, -791], [-552, -757], [791, -743], [600, -709], [-989, -696], [450, -675], [266, -662], [-136, -552], [48, -539], [191, -505], [-396, -430], [136, -259], [723, -232], [263, -157], [-293, -95], [791, -61], [1514, 14], [1228, 82], [280, 205], [-232, 246], [-136, 501], [416, 539], [-7, 798], [600, 975], [109, 1173], [771, 1323], [198, 1378], [1896, 1405], [1732, 1473], [1562, 1507], [1419, 1582], [1265, 1650], [1139, 1685], [955, 1695], [355, 1698], [198, 1725], [-300, 1777], [1023, 1821], [477, 2046], [552, 2281], [1228, 2326], [621, 2431], [996, 2551], [1432, 2728], [1432, 2902], [1681, 3008], [1016, 3014], [1316, 3049], [1555, 3049], [1180, 3103], [1732, 3226]];
const SNAP = 70; // m: farther from any street than this, the point is dropped

/** Nearest car-road segment to (x, z): the stop's spot on the kerb side it is on, facing the street. */
export function snapToRoad(roads, x, z, max = SNAP) {
  let best = null;
  for (const [kind, width, f] of roads) {
    if (!ROAD_KINDS.car.has(kind)) continue;
    for (let i = 2; i < f.length; i += 2) {
      const ax = f[i - 2], az = f[i - 1], dx = f[i] - ax, dz = f[i + 1] - az, l2 = dx * dx + dz * dz;
      if (!l2) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < max && (!best || d < best.d)) best = { d, px, pz, dx, dz, width };
    }
  }
  if (!best) return null;
  const l = Math.hypot(best.dx, best.dz);
  let nx = -best.dz / l, nz = best.dx / l; // a normal of the street; flip it towards the given point
  if ((x - best.px) * nx + (z - best.pz) * nz < 0) { nx = -nx; nz = -nz; }
  const off = best.width / 2 + 2.4;
  return { x: best.px + nx * off, z: best.pz + nz * off, yaw: Math.atan2(-nx, -nz) }; // local +z faces the street
}

/** Pavilion in local metres: x along the kerb, +z towards the street. */
function pavilion() {
  const parts = [];
  const add = (w, h, d, color, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
    const c = new THREE.Color(color);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    parts.push(g);
  };
  add(4.4, 0.15, 2.2, '#9a988f', 0, 0.075, 0); // concrete pad
  add(3.6, 2, 0.06, '#5d7f96', 0, 1.25, -0.8); // back panel
  for (const x of [-1.8, 1.8]) { add(0.08, 2.4, 0.08, '#3a3f45', x, 1.2, -0.8); add(0.06, 1.6, 1.2, '#6f8ea2', x, 1.25, -0.2); }
  add(4, 0.12, 1.8, '#2f5f8a', 0, 2.45, -0.1); // roof
  add(2.4, 0.06, 0.4, '#7a5434', 0, 0.5, -0.5); // bench
  for (const x of [-1, 1]) add(0.06, 0.42, 0.35, '#3a3f45', x, 0.28, -0.5);
  add(0.07, 2.7, 0.07, '#5d6266', 2.1, 1.35, 0.8); // sign post
  add(0.55, 0.55, 0.04, '#1f5fb0', 2.1, 2.55, 0.8); // blue "A" plate
  add(0.3, 0.3, 0.05, '#f2f2f2', 2.1, 2.55, 0.8);
  return mergeGeometries(parts);
}

/** Builds the pavilions; returns the snapped spots [{ x, z, yaw }] (also stops for the buses). */
export function buildBusStops(scene, roads, stops = STOPS) {
  const spots = stops.map(([x, z]) => snapToRoad(roads, x, z)).filter(Boolean);
  if (!spots.length) return spots;
  const mesh = new THREE.InstancedMesh(pavilion(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), spots.length);
  const d = new THREE.Object3D();
  spots.forEach((s, i) => {
    d.position.set(s.x, heightAt(s.x, s.z), s.z);
    d.rotation.set(0, s.yaw, 0);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return spots;
}
