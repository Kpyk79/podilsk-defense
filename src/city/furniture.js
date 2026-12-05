// Small outdoor furniture for café terraces and beaches: parasols, tables, chairs, sunbeds. Each kind is one
// InstancedMesh; materials tagged userData.season = 'summer' disappear from October to April (world/season.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const box = (w, h, d, x = 0, y = 0, z = 0, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z);
const cyl = (r0, r1, h, y, seg = 8) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(0, y, 0);

export const GEO = {
  parasolPole: () => cyl(0.03, 0.03, 2.4, 1.2, 6),
  parasolTop: (r = 1.3) => new THREE.ConeGeometry(r, 0.45, 8, 1, true).translate(0, 2.35, 0),
  table: () => mergeGeometries([cyl(0.42, 0.42, 0.04, 0.74, 12), cyl(0.04, 0.04, 0.72, 0.36, 6), cyl(0.22, 0.22, 0.03, 0.015, 8)]),
  chair: () => mergeGeometries([box(0.42, 0.04, 0.42, 0, 0.45, 0), box(0.42, 0.42, 0.04, 0, 0.68, -0.2),
    ...[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, z]) => box(0.03, 0.45, 0.03, x, 0.225, z))]),
  sunbed: () => mergeGeometries([box(0.65, 0.06, 1.3, 0, 0.3, 0.3), box(0.65, 0.06, 0.7, 0, 0.48, -0.55, -0.55),
    box(0.05, 0.3, 0.05, -0.28, 0.15, 0.85), box(0.05, 0.3, 0.05, 0.28, 0.15, 0.85), box(0.05, 0.3, 0.05, -0.28, 0.15, -0.2), box(0.05, 0.3, 0.05, 0.28, 0.15, -0.2)]),
  planter: () => box(0.9, 0.45, 0.4, 0, 0.225, 0),
};

/** One InstancedMesh of geo for items [{ x, y, z, yaw, color? }]. summer: hidden outside the warm months. */
export function instanced(scene, geo, mat, items, { summer = true, shadow = true } = {}) {
  if (!items.length) return null;
  if (summer) mat.userData.season = 'summer';
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  const d = new THREE.Object3D();
  items.forEach((it, i) => {
    d.position.set(it.x, it.y, it.z);
    d.rotation.set(0, it.yaw ?? 0, 0);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
    if (it.color) m.setColorAt(i, new THREE.Color(it.color));
  });
  m.castShadow = shadow;
  m.receiveShadow = true;
  m.computeBoundingSphere();
  scene.add(m);
  return m;
}
