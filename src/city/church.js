// Small church by the railway south of the Holodomor memorial, after a street photo: a turquoise church under a
// blue roof with a golden dome, a long blue-roofed house with a golden cupola beside it and a little white chapel
// with a blue dome. Also the white church at 17 Uspenska street with a tall golden-domed drum behind a brick fence with
// railings. Each replaces its OSM box (isChurch) and is damaged with it (followDamage).
import * as THREE from 'three';
import { pointInPolygon } from '../lib/geo.js';
import { heightAt } from '../world/height.js';
import { followDamage } from './followDamage.js';
import { orientedBox } from './stadiums.js';
import { onion } from './cathedral.js';
import { mergeByMaterial } from '../render/mergeStatic.js';

const PARTS = { church: [1473.8, 3046.4], house: [1458.9, 3059.1], chapel: [1447.2, 3036.8], uspenska: [368, -863] };
const FENCE = [[354.2, -878], [383.6, -883.7]]; // Uspenska church: along the street, 12 m from its centreline
const partOf = (flat) => Object.keys(PARTS).find((k) => pointInPolygon(PARTS[k][0], PARTS[k][1], flat));

/** The OSM buildings these models replace. */
export const isChurch = ([, , flat]) => !!partOf(flat);

const gable = (len, w, h) => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), { depth: len, bevelEnabled: false })
  .rotateY(Math.PI / 2).translate(-len / 2, 0, 0); // ridge along local x

export function buildChurch(scene, city) {
  const mat = (color, metal = 0) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: metal ? 0.25 : 0.85 });

  for (const b of city.buildings) {
    const part = partOf(b.flat);
    if (!part) continue;
    const M = { teal: mat('#7fd3c8'), white: mat('#eeeae2'), blue: mat('#2f5fc4'), gold: mat('#e0b04a', 1), green: mat('#4d6b55') }; // own set: followDamage chars these
    const box = orientedBox(b.flat), L = box.a * 2, W = box.b * 2;
    const g = new THREE.Group();
    g.position.set(box.cx, heightAt(box.cx, box.cz) - 0.2, box.cz);
    g.rotation.y = Math.atan2(-box.uz, box.ux);
    const add = (geo, m, x, y, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); };

    if (part === 'church') {
      add(new THREE.BoxGeometry(L, 6, W), M.teal, 0, 3);
      add(gable(L, W + 0.6, 2.4), M.blue, 0, 6);
      add(new THREE.CylinderGeometry(1.9, 1.9, 3.2, 8), M.teal, L * 0.2, 8.6); // drum on the ridge
      add(onion(2.2, 4), M.gold, L * 0.2, 10.2);
      add(new THREE.CylinderGeometry(0.7, 0.7, 1.4, 8), M.teal, -L * 0.38, 7.6);
      add(onion(0.9, 1.8), M.gold, -L * 0.38, 8.3);
    } else if (part === 'house') {
      add(new THREE.BoxGeometry(L, 3.6, W), M.white, 0, 1.8);
      add(gable(L, W + 0.6, 2), M.blue, 0, 3.6);
      add(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 8), M.white, L * 0.3, 5.6);
      add(onion(0.9, 2), M.gold, L * 0.3, 6.3);
    } else if (part === 'uspenska') {
      add(new THREE.BoxGeometry(L, 6.5, W), M.white, 0, 3.25);
      add(gable(L, W + 0.6, 2.6), M.green, 0, 6.5);
      add(new THREE.CylinderGeometry(1.3, 1.5, 6, 8), M.white, 0, 10.5); // tall drum on the ridge
      add(onion(1.6, 3.4), M.gold, 0, 13.5);
      add(new THREE.CylinderGeometry(0.7, 0.7, 1.6, 8), M.white, L * 0.38, 8.2);
      add(onion(0.9, 2), M.gold, L * 0.38, 9);
    } else {
      const r = Math.min(L, W) / 2;
      add(new THREE.CylinderGeometry(r, r, 3.4, 12), M.white, 0, 1.7);
      add(new THREE.SphereGeometry(r * 1.02, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.blue, 0, 3.4);
      add(onion(0.5, 1.2), M.gold, 0, 3.4 + r);
    }
    scene.add(g);
    followDamage(g, b);
  }
  scene.add(fence(FENCE[0], FENCE[1], mat('#c9b79a'), mat('#2c3a33', 0.6)));
}

/** Brick wall 0.9 m high with brick pillars every 3 m and dark railings between them, from a to b. */
function fence([x0, z0], [x1, z1], brick, iron) {
  const len = Math.hypot(x1 - x0, z1 - z0), g = new THREE.Group();
  g.position.set((x0 + x1) / 2, heightAt((x0 + x1) / 2, (z0 + z1) / 2), (z0 + z1) / 2);
  g.rotation.y = Math.atan2(-(z1 - z0), x1 - x0);
  const add = (geo, m, x, y) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, 0); g.add(o); };
  add(new THREE.BoxGeometry(len, 0.9, 0.4), brick, 0, 0.45);
  add(new THREE.BoxGeometry(len, 0.06, 0.06), iron, 0, 2);
  const n = Math.round(len / 3);
  for (let i = 0; i <= n; i++) add(new THREE.BoxGeometry(0.5, 2.2, 0.5), brick, -len / 2 + (i * len) / n, 1.1);
  for (let x = -len / 2; x < len / 2; x += 0.25) add(new THREE.BoxGeometry(0.04, 1.1, 0.04), iron, x, 1.45);
  mergeByMaterial(g); // ~150 bars: one draw call per material
  return g;
}
