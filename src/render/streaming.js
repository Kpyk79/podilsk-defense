// World streaming, GTA-style: the town is cut into square tiles; only tiles around where the camera looks
// are drawn, and tiles left out of range for a while give their GPU buffers back (re-uploaded on return).
// Off-screen tiles inside the range are skipped by three.js frustum culling, which now works per tile.
import * as THREE from 'three';
import { QUALITY } from '../quality.js';

export const TILE = 1000;
export const tileKey = (x, z) => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
const FREE_AFTER_MS = 20000;
/** Reach of small textured details (shop signs, billboard ads): each is its own draw call and unreadable from afar. */
export const DETAIL_NEAR = QUALITY.lite ? 700 : 1600;

/** Splits a geometry into one geometry per tile, by triangle centroid. Keeps every attribute. */
export function splitGeometry(geo) {
  const pos = geo.attributes.position.array;
  const index = geo.index?.array ?? null;
  const nTri = (index ? index.length : pos.length / 3) / 3;
  const vert = (t, k) => (index ? index[t * 3 + k] : t * 3 + k);
  const groups = new Map();
  for (let t = 0; t < nTri; t++) {
    let x = 0, z = 0;
    for (let k = 0; k < 3; k++) { const v = vert(t, k); x += pos[v * 3]; z += pos[v * 3 + 2]; }
    const key = tileKey(x / 3, z / 3);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  const out = new Map();
  for (const [key, tris] of groups) {
    const remap = new Map(), idx = [];
    for (const t of tris) for (let k = 0; k < 3; k++) {
      const v = vert(t, k);
      let n = remap.get(v);
      if (n === undefined) { n = remap.size; remap.set(v, n); }
      idx.push(n);
    }
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(geo.attributes)) {
      const s = attr.itemSize, arr = new attr.array.constructor(remap.size * s);
      for (const [v, n] of remap) for (let c = 0; c < s; c++) arr[n * s + c] = attr.array[v * s + c];
      g.setAttribute(name, new THREE.BufferAttribute(arr, s, attr.normalized));
    }
    g.setIndex(idx);
    g.computeBoundingSphere();
    out.set(key, g);
  }
  return out;
}

/** Draw range around the camera target: the preset's distance, or more when zoomed far out. */
export const drawRange = (camDist) => Math.max(QUALITY.drawDistance, camDist * 1.4);

export function createStreaming({ scene, camera, controls }) {
  const items = [];
  const lods = []; // groups with userData.lod: shown only while the camera is closer than that
  const nears = []; // objects with userData.near: shown only while the camera is that close to them (and not userData.gone)
  let tick = 0;

  function register(mesh, key) {
    const [ix, iz] = key.split(',').map(Number);
    items.push({ mesh, minX: ix * TILE, maxX: (ix + 1) * TILE, minZ: iz * TILE, maxZ: (iz + 1) * TILE, hiddenAt: 0, freed: false });
  }

  /** Cuts a static mesh (roads, landuse…) into per-tile meshes that share its material. */
  function split(mesh) {
    const parent = mesh.parent;
    for (const [key, g] of splitGeometry(mesh.geometry)) {
      const m = new THREE.Mesh(g, mesh.material);
      m.castShadow = mesh.castShadow;
      m.receiveShadow = mesh.receiveShadow;
      m.renderOrder = mesh.renderOrder;
      m.matrixAutoUpdate = false;
      parent.add(m);
      register(m, key);
    }
    parent.remove(mesh);
    mesh.geometry.dispose();
  }

  return {
    /** Takes over every mesh built with userData.tile (already per tile) or userData.stream (to be cut). */
    collect() {
      const cut = [];
      scene.traverse((o) => {
        if (o.userData.lod) lods.push(o);
        if (o.userData.near) nears.push({ o, at: new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) });
        if (!o.isMesh) return;
        if (o.userData.tile) register(o, o.userData.tile);
        else if (o.userData.stream) cut.push(o);
      });
      cut.forEach(split);
      return items.length;
    },
    update() {
      if (++tick % 12) return;
      const t = controls.target, camDist = camera.position.distanceTo(t), range = drawRange(camDist), now = performance.now();
      for (const g of lods) g.visible = camDist < g.userData.lod;
      for (const { o, at } of nears) o.visible = !o.userData.gone && camera.position.distanceTo(at) < o.userData.near;
      for (const it of items) {
        const dx = Math.max(it.minX - t.x, 0, t.x - it.maxX), dz = Math.max(it.minZ - t.z, 0, t.z - it.maxZ);
        // trees (instanced) only near where you look: from afar they are a few pixels each
        const on = Math.hypot(dx, dz) < (it.mesh.isInstancedMesh ? Math.min(range, QUALITY.drawDistance * 0.75) : range);
        it.mesh.visible = on;
        if (on) { it.hiddenAt = 0; it.freed = false; continue; }
        if (!it.hiddenAt) it.hiddenAt = now;
        else if (!it.freed && !it.mesh.isInstancedMesh && now - it.hiddenAt > FREE_AFTER_MS) { it.mesh.geometry.dispose(); it.freed = true; } // instanced tiles share one geometry
      }
    },
    get count() { return items.length; },
  };
}
