// Station square in front of Podilsk railway station (OSM only has the drop-off loop there): paving, two fir
// groves, a monument facing the station, a fountain, benches and a row of parked cars along the avenue.
// Laid out in the station's own frame: u along its facade, n from the facade towards prospekt Shevchenka.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pointInPolygon } from '../lib/geo.js';
import { heightAt } from '../world/height.js';
import { carVariants, paintedMaterial } from '../render/streetModels.js';
import { stationFacade } from '../render/textures.js';

const O = [-107, -32], U = [0.41, 0.912], N = [0.912, -0.41];
const at = (u, n) => [O[0] + U[0] * u + N[0] * n, O[1] + U[1] * u + N[1] * n];
const rect = (u0, u1, n0, n1) => [at(u0, n0), at(u1, n0), at(u1, n1), at(u0, n1)].flat();

export const PLAZA = rect(-36, 36, 2, 57);
const FIRS = [rect(-33, -11, 24, 50), rect(11, 33, 24, 50)];
const FOUNTAIN = at(0, 36);

/** Greens with the square added; OSM park patches under it are dropped (the square replaces them). */
export function withStationSquare(greens) {
  const covered = (flat) => pointInPolygon(...centroid(flat), PLAZA);
  return [...greens.filter(([k, flat]) => !(k === 'park' && covered(flat))), ['plaza', PLAZA], ...FIRS.map((f) => ['firs', f])];
}

function centroid(flat) {
  let x = 0, z = 0;
  for (let i = 0; i < flat.length; i += 2) { x += flat[i]; z += flat[i + 1]; }
  return [(x * 2) / flat.length, (z * 2) / flat.length];
}

const granite = new THREE.MeshStandardMaterial({ color: '#a8645a', roughness: 0.35, metalness: 0.1 });
const water = new THREE.MeshStandardMaterial({ color: '#5d8fa8', roughness: 0.1, metalness: 0.2 });
const wood = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.8 });

const yaw = Math.atan2(-N[0], -N[1]); // facing the station

function place(scene, geo, mat, [x, z], rot = yaw) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, heightAt(x, z), z);
  m.rotation.y = rot;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return m;
}

export function buildStationSquare(scene, city) {
  // the Birzula column standing in a round fountain: red granite basin, stepped platform, pedestal, column, flame
  place(scene, mergeGeometries([
    new THREE.CylinderGeometry(7, 7.2, 0.8, 40, 1, true).translate(0, 0.4, 0), // basin wall
    new THREE.TorusGeometry(7, 0.3, 6, 40).rotateX(Math.PI / 2).translate(0, 0.8, 0), // its rim
    new THREE.BoxGeometry(6, 0.5, 6).translate(0, 0.45, 0), // stepped platform in the water
    new THREE.BoxGeometry(4.6, 0.5, 4.6).translate(0, 0.95, 0),
    new THREE.BoxGeometry(2.6, 2.4, 2.6).translate(0, 2.4, 0), // pedestal with the plaques
    new THREE.BoxGeometry(3, 0.3, 3).translate(0, 3.7, 0),
    new THREE.CylinderGeometry(0.75, 0.85, 1.6, 16).translate(0, 4.65, 0), // column base
    new THREE.CylinderGeometry(0.55, 0.7, 6.5, 16).translate(0, 8.7, 0), // shaft
    new THREE.CylinderGeometry(0.9, 0.6, 0.5, 16).translate(0, 12.2, 0), // capital
    new THREE.CylinderGeometry(0.35, 0.5, 2.2, 12).translate(0, 13.5, 0),
    new THREE.ConeGeometry(0.35, 0.6, 12).translate(0, 14.9, 0),
  ]), granite, FOUNTAIN);
  place(scene, new THREE.RingGeometry(3.2, 6.9, 40).rotateX(-Math.PI / 2).translate(0, 0.6, 0), water, FOUNTAIN);
  place(scene, new THREE.ConeGeometry(0.28, 1, 8).translate(0, 15.7, 0), // gilded flame on top
    new THREE.MeshStandardMaterial({ color: '#d0602a', emissive: '#6a2008', roughness: 0.4, metalness: 0.5 }), FOUNTAIN);
  const plaque = new THREE.MeshStandardMaterial({ color: '#3a3a36', roughness: 0.5, metalness: 0.4 });
  for (let k = 0; k < 4; k++) place(scene, new THREE.PlaneGeometry(1.8, 1.2).translate(0, 2.4, 1.31), plaque, FOUNTAIN, yaw + (k * Math.PI) / 2);

  stationFront(scene, city);

  // benches in a ring around the fountain, facing it
  const bench = mergeGeometries([
    new THREE.BoxGeometry(1.7, 0.07, 0.45).translate(0, 0.45, 0),
    new THREE.BoxGeometry(1.7, 0.4, 0.06).translate(0, 0.72, 0.22),
    new THREE.BoxGeometry(0.07, 0.45, 0.45).translate(-0.75, 0.22, 0),
    new THREE.BoxGeometry(0.07, 0.45, 0.45).translate(0.75, 0.22, 0),
  ]);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    place(scene, bench, wood, [FOUNTAIN[0] + Math.cos(a) * 10, FOUNTAIN[1] + Math.sin(a) * 10], Math.atan2(Math.cos(a), Math.sin(a))); // backs outwards, seats facing the fountain
  }

  // parked cars along the avenue edge, nose to the square, gap opposite the monument
  const variants = carVariants().filter((v) => v.len < 5); // cars only, no vans or trucks
  const colors = ['#d8d8d8', '#2a2a2a', '#8a1c1c', '#c0c4c8', '#1f3a66', '#e8e4da', '#4a4f55'];
  const spots = [];
  for (let u = -32; u <= 32; u += 2.7) if (Math.abs(u) > 6) spots.push(u);
  const carMat = paintedMaterial({ roughness: 0.35, metalness: 0.55 });
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  variants.forEach((v, k) => {
    const list = spots.filter((_, i) => (i * 7) % variants.length === k);
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(v.geo, carMat, list.length);
    list.forEach((u, j) => {
      const [x, z] = at(u, 53);
      dummy.position.set(x, heightAt(x, z) + 0.05, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(j, dummy.matrix);
      mesh.setColorAt(j, color.set(colors[(j * 3 + k) % colors.length]));
    });
    mesh.castShadow = true;
    scene.add(mesh);
  });
}

/** Facade with a night glow: environment.js drives emissiveIntensity of every material with an emissiveMap. */
function facadeMaterial(sign, len) {
  const { map, emissive } = stationFacade(sign, len);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: '#ffffff', emissiveIntensity: 0.5, roughness: 0.85 });
}

/** Station front: the painted facade over its long wall facing the square, a pediment over the portico and two gables. */
function stationFront(scene, city) {
  const st = city.buildings.find((b) => pointInPolygon(-110, -30, b.flat));
  if (!st) return;
  const A = [-122, -66.8], B = [-91.9, 1.8], len = Math.hypot(B[0] - A[0], B[1] - A[1]), h = st.h;
  const rot = Math.atan2(N[0], N[1]);
  const mid = [(A[0] + B[0]) / 2 + N[0] * 0.12, (A[1] + B[1]) / 2 + N[1] * 0.12];
  const wallPlane = (a, b, dir, sign) => { // painted wall over edge a→b, facing dir (±1 along N)
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(l, h).translate(0, h / 2, 0), facadeMaterial(sign, l));
    p.position.set((a[0] + b[0]) / 2 + N[0] * 0.12 * dir, st.base, (a[1] + b[1]) / 2 + N[1] * 0.12 * dir);
    p.rotation.y = Math.atan2(N[0] * dir, N[1] * dir);
    p.receiveShadow = true;
    scene.add(p);
  };
  wallPlane(A, B, 1, 'ВОКЗАЛ');
  wallPlane([-132.3, -40.9], [-116.3, -3.7], -1, 'ПОДІЛЬСЬК'); // platform side, facing the tracks
  // triangular gables standing on the cornice: a big one over the portico, small dormers either side
  const gable = (w, gh, depth) => {
    const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, gh)]);
    return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }).translate(0, 0, -depth);
  };
  const wall = new THREE.MeshStandardMaterial({ color: '#e3c98a', roughness: 0.85 });
  const roof = new THREE.MeshStandardMaterial({ color: '#a4483a', roughness: 0.8 });
  const back = new THREE.Mesh(gable(9, 2.2, 3), wall); // gable over the platform side's arched window
  const bm = [(-132.3 - 116.3) / 2 - N[0] * 0.12, (-40.9 - 3.7) / 2 - N[1] * 0.12];
  back.position.set(bm[0], st.base + h, bm[1]);
  back.rotation.y = Math.atan2(-N[0], -N[1]);
  back.castShadow = true;
  scene.add(back);
  for (const [u, w, gh, mat] of [[0, 12, 2.6, wall], [-25, 4, 1.8, roof], [25, 4, 1.8, roof]]) {
    const m = new THREE.Mesh(gable(w, gh, 4), mat);
    m.position.set(mid[0] + U[0] * u, st.base + h, mid[1] + U[1] * u);
    m.rotation.y = rot;
    m.castShadow = true;
    scene.add(m);
  }
}
