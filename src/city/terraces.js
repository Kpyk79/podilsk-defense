// Summer terraces in front of cafés: a wooden deck between the wall and the street, tables with chairs under
// parasols, planters along the edge. Set out from May to September (furniture.js, world/season.js).
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { GEO, instanced } from './furniture.js';

const CANOPY = ['#f4f1ea', '#b3262d', '#2f6b3a', '#d9c49a', '#5a3b2a', '#f4f1ea'];

/** spots: [{ mx, mz, nx, nz, len, d }]: the café wall's middle, its outward normal, length, distance to the street. */
export function buildTerraces(scene, spots) {
  const decks = [], tables = [], chairs = [], poles = [], tops = [], planters = [];
  for (const [k, s] of spots.entries()) {
    const depth = Math.min(4, s.d - 6); // keep off the carriageway and leave the pavement
    if (depth < 2) continue;
    const W = Math.min(s.len * 0.75, 10), ex = -s.nz, ez = s.nx, yaw = Math.atan2(s.nx, s.nz);
    const at = (a, f) => { const x = s.mx + ex * a + s.nx * f, z = s.mz + ez * a + s.nz * f; return { x, z, y: heightAt(x, z) }; };
    const c = at(0, depth / 2 + 0.2);
    decks.push({ ...c, y: c.y + 0.06, yaw, w: W, dp: depth });
    const n = Math.max(1, Math.floor(W / 2.6)), colour = CANOPY[k % CANOPY.length];
    for (let i = 0; i < n; i++) {
      const p = at(-W / 2 + (i + 0.5) * (W / n), depth / 2 + 0.2);
      tables.push({ ...p, y: p.y + 0.12 });
      poles.push({ ...p, y: p.y + 0.12 });
      tops.push({ ...p, y: p.y + 0.12, color: colour });
      for (const side of [-1, 1]) { // a chair either side, facing the table
        const q = at(-W / 2 + (i + 0.5) * (W / n) + side * 0.7, depth / 2 + 0.2);
        chairs.push({ ...q, y: q.y + 0.12, yaw: Math.atan2(-side * ex, -side * ez) });
      }
    }
    for (const a of [-W / 2 + 0.45, W / 2 - 0.45]) { const p = at(a, depth + 0.05); planters.push({ ...p, y: p.y + 0.12, yaw }); }
  }
  if (!decks.length) return 0;
  // decks differ in size: one box geometry each, merged by instancing a unit box with per-deck scale
  const deckMat = new THREE.MeshStandardMaterial({ color: '#8a6040', roughness: 0.85 });
  deckMat.userData.season = 'summer';
  const deckMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 1), deckMat, decks.length);
  const d = new THREE.Object3D();
  decks.forEach((k, i) => { d.position.set(k.x, k.y, k.z); d.rotation.set(0, k.yaw, 0); d.scale.set(k.w, 1, k.dp); d.updateMatrix(); deckMesh.setMatrixAt(i, d.matrix); });
  deckMesh.receiveShadow = true;
  deckMesh.computeBoundingSphere();
  scene.add(deckMesh);
  const metal = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.5, metalness: 0.5 });
  instanced(scene, GEO.table(), metal, tables);
  instanced(scene, GEO.chair(), new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.8 }), chairs);
  instanced(scene, GEO.parasolPole(), metal.clone(), poles);
  instanced(scene, GEO.parasolTop(1.25), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide }), tops);
  instanced(scene, GEO.planter(), new THREE.MeshStandardMaterial({ color: '#3f6b2f', roughness: 0.9 }), planters);
  return decks.length;
}
