// The grey stucco hall by the road south of School No 2, after a street photo: a tall gable end to the street with
// three white arches (the door in the middle), a white-framed panel above them and a brown pitched roof.
// It replaces its OSM box (isHall) and is damaged with it (followDamage).
import * as THREE from 'three';
import { pointInPolygon } from '../lib/geo.js';
import { heightAt } from '../world/height.js';
import { followDamage } from './followDamage.js';
import { orientedBox } from './stadiums.js';
import { mergeByMaterial } from '../render/mergeStatic.js';

const AT = [-42.7, -399.6], ROAD = [18, -415]; // inside the building; a point on the street its gable faces
export const isHall = ([, , flat]) => pointInPolygon(AT[0], AT[1], flat);

/** Arch outline (w wide, h tall, round top) in the shape's XY plane, base at y = 0. */
const arch = (w, h, path = new THREE.Shape()) => {
  path.moveTo(-w / 2, 0); path.lineTo(w / 2, 0); path.lineTo(w / 2, h - w / 2);
  path.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); path.lineTo(-w / 2, 0);
  return path;
};

export function buildHall(scene, city) {
  const b = city.buildings.find((o) => isHall([0, '', o.flat]));
  if (!b) return null;
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const M = { wall: mat('#aaa493'), plinth: mat('#7a4a3a'), roof: mat('#6b4a3a'), white: mat('#efebe3'), door: mat('#3a2c2a') };
  const box = orientedBox(b.flat), L = box.a * 2, W = box.b * 2, H = 7, R = 4; // wall height, gable rise
  const g = new THREE.Group();
  g.position.set(box.cx, heightAt(box.cx, box.cz) - 0.2, box.cz);
  const s = (ROAD[0] - box.cx) * box.ux + (ROAD[1] - box.cz) * box.uz > 0 ? 1 : -1; // local +x → the street end
  g.rotation.y = Math.atan2(-box.uz * s, box.ux * s);
  const add = (geo, m, x, y, z = 0, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; g.add(o); };

  add(new THREE.BoxGeometry(L, H, W), M.wall, 0, H / 2);
  add(new THREE.BoxGeometry(L + 0.1, 0.6, W + 0.1), M.plinth, 0, 0.3);
  const tri = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, R)]);
  add(new THREE.ExtrudeGeometry(tri, { depth: L, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-L / 2, 0, 0), M.wall, 0, H);
  const slope = Math.atan2(R, W / 2), run = Math.hypot(W / 2, R) + 0.6;
  for (const k of [-1, 1]) add(new THREE.BoxGeometry(L + 0.8, 0.25, run), M.roof, 0, H + R / 2 + 0.15, (k * W) / 4, k * slope);

  // the street front: shapes drawn in its plane, pushed out along +x
  const front = (shape, depth, m, y) => add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 }).rotateY(Math.PI / 2), m, L / 2, y);
  for (const z of [-3.2, 0, 3.2]) {
    const outer = arch(2.8, 3.8);
    outer.holes.push(arch(2.2, 3.4, new THREE.Path()));
    front(outer, 0.3, M.white, 0.6);
    g.children.at(-1).position.z = -z; // shape x maps to -z
    front(arch(2.2, 3.4), 0.1, M.door, 0.6);
    g.children.at(-1).position.z = -z;
  }
  const frame = new THREE.Shape([new THREE.Vector2(-3.3, 0), new THREE.Vector2(3.3, 0), new THREE.Vector2(3.3, 5.2), new THREE.Vector2(-3.3, 5.2)]);
  frame.holes.push(new THREE.Path([new THREE.Vector2(-2.9, 0.4), new THREE.Vector2(2.9, 0.4), new THREE.Vector2(2.9, 5.2), new THREE.Vector2(-2.9, 5.2)]));
  front(frame, 0.35, M.white, 5);

  scene.add(g);
  mergeByMaterial(g);
  followDamage(g, b);
  return g;
}
