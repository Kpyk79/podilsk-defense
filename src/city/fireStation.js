// Fire station 4 ДПРЧ Podilsk, after a photo (now painted red): a two-storey gabled block, a tall hose-drying
// tower behind it and a garage wing with three arched glazed doors, facing the main road to the west.
// Drawn instead of its OSM box (isFireStation) and damaged like any building (followDamage).
import * as THREE from 'three';
import { pointInPolygon } from '../lib/geo.js';
import { heightAt } from '../world/height.js';
import { followDamage } from './followDamage.js';

const C = [19.1, -481.8]; // middle of the street front
const X = [0.26, 0.966], F = [-0.966, 0.26]; // along the front; out of it, towards the road
const YAW = Math.atan2(F[0], F[1]); // local +z → F, local +x → -X

export const isFireStation = ([, , flat]) => pointInPolygon(30, -490, flat) && pointInPolygon(20, -485, flat);

export function buildFireStation(scene, building) {
  const red = new THREE.MeshStandardMaterial({ color: '#b3342a', roughness: 0.85 });
  const trim = new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.85 });
  const glass = new THREE.MeshStandardMaterial({ color: '#2b3a48', roughness: 0.2, metalness: 0.4 });
  const door = new THREE.MeshStandardMaterial({ color: '#8e1d18', roughness: 0.6 });
  const roof = new THREE.MeshStandardMaterial({ color: '#6d6a66', roughness: 0.7 });

  const group = new THREE.Group();
  group.position.set(C[0], heightAt(C[0], C[1]) - 0.2, C[1]);
  group.rotation.y = YAW;
  scene.add(group);
  // x along the front, as seen from the road: x < 0 on the left (north: local +x is -X); z: 0 at the front, negative inside
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // main block (north part): two storeys under a gable facing the road
  add(box(10, 8, 11), red, -7.5, 4, -5.5);
  const gable = new THREE.Shape([new THREE.Vector2(-5.3, 0), new THREE.Vector2(5.3, 0), new THREE.Vector2(0, 3.4)]);
  add(new THREE.ExtrudeGeometry(gable, { depth: 11.6, bevelEnabled: false }).translate(0, 0, -11.3), roof, -7.5, 8, 0);
  add(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-5, 0), new THREE.Vector2(5, 0), new THREE.Vector2(0, 3.2)]), { depth: 0.3, bevelEnabled: false }), red, -7.5, 8, -0.2);
  for (const [x, y] of [[-10.5, 2], [-4.5, 2], [-10.5, 5.6], [-7.5, 5.6], [-4.5, 5.6]]) {
    add(box(1.5, 1.7, 0.1), trim, x, y, 0.03);
    add(box(1.2, 1.4, 0.12), glass, x, y, 0.05);
  }
  add(box(3.2, 2.6, 0.12), glass, -7.5, 1.4, 0.05); // entrance
  add(box(4.2, 0.25, 1.8), door, -7.5, 3, 0.8); // red canopy over it
  add(box(4, 2, 0.1), trim, -7.5, 9.3, 0.25); // banner in the gable

  // hose tower behind the junction
  add(box(4.4, 18, 4.4), red, -1.5, 9, -7);
  add(box(4.9, 0.4, 4.9), trim, -1.5, 18.2, -7);
  for (const s of [-1, 1]) add(box(0.9, 1.2, 0.1), glass, -1.5 + s * 0.9, 16.8, -4.75);
  add(new THREE.ConeGeometry(3.6, 1.6, 4).rotateY(Math.PI / 4), roof, -1.5, 19.2, -7);

  // garage wing (south part): three arched glazed doors, white cornice
  add(box(14, 6.4, 12), red, 6, 3.2, -6);
  add(box(14.3, 0.5, 12.3), trim, 6, 6.55, -6);
  for (const x of [1.4, 6, 10.6]) {
    add(box(3.6, 3.6, 0.15), door, x, 1.8, 0.05);
    add(new THREE.CylinderGeometry(1.8, 1.8, 0.16, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), glass, x, 3.6, 0.06);
    add(new THREE.TorusGeometry(1.9, 0.12, 4, 16, Math.PI), trim, x, 3.6, 0.1);
  }

  followDamage(group, building);
  return group;
}
