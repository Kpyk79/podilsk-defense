// Small church by the railway south of the Holodomor memorial, after a street photo: a turquoise church under a
// blue roof with a golden dome, a long blue-roofed house with a golden cupola beside it and a little white chapel
// with a blue dome. Each replaces its OSM box (isChurch) and is damaged with it (followDamage).
import * as THREE from 'three';
import { pointInPolygon } from '../lib/geo.js';
import { heightAt } from '../world/height.js';
import { followDamage } from './followDamage.js';
import { orientedBox } from './stadiums.js';
import { onion } from './cathedral.js';

const PARTS = { church: [1473.8, 3046.4], house: [1458.9, 3059.1], chapel: [1447.2, 3036.8] };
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
    const M = { teal: mat('#7fd3c8'), white: mat('#eeeae2'), blue: mat('#2f5fc4'), gold: mat('#e0b04a', 1) }; // own set: followDamage chars these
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
    } else {
      const r = Math.min(L, W) / 2;
      add(new THREE.CylinderGeometry(r, r, 3.4, 12), M.white, 0, 1.7);
      add(new THREE.SphereGeometry(r * 1.02, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.blue, 0, 3.4);
      add(onion(0.5, 1.2), M.gold, 0, 3.4 + r);
    }
    scene.add(g);
    followDamage(g, b);
  }
}
