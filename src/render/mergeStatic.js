// Static models built from many small parts (landmarks) cost a draw call per part. This merges the parts that share
// a material and shadow flags into one mesh each, in the group's own space, so moving or squashing the group still works.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Merges the group's meshes by material; returns how many meshes are left. */
export function mergeByMaterial(group) {
  if (!group) return 0; // the landmark was not built (its building is missing from the data)
  group.updateMatrixWorld(true);
  const toGroup = group.matrixWorld.clone().invert();
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toGroup, o.matrixWorld));
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}|${Object.keys(g.attributes).sort()}`;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [], parts: [] });
    const b = buckets.get(key);
    b.geos.push(g);
    b.parts.push(o);
  });
  for (const b of buckets.values()) {
    if (b.parts.length < 2) continue;
    const geo = mergeGeometries(b.geos);
    if (!geo) continue; // attributes did not line up: keep the parts as they are
    b.parts.forEach((p) => { p.parent.remove(p); p.geometry.dispose(); });
    const m = new THREE.Mesh(geo, b.mat);
    m.castShadow = b.cast;
    m.receiveShadow = b.receive;
    group.add(m);
  }
  let n = 0;
  group.traverse((o) => { if (o.isMesh) n++; });
  return n;
}
