// Station square in front of Podilsk railway station (OSM only has the drop-off loop there): paving, two fir
// groves, a monument facing the station, a fountain, benches and a row of parked cars along the avenue.
// Laid out in the station's own frame: u along its facade, n from the facade towards prospekt Shevchenka.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pointInPolygon } from '../lib/geo.js';
import { heightAt } from '../world/height.js';
import { carVariants, paintedMaterial } from '../render/streetModels.js';

const O = [-107, -32], U = [0.41, 0.912], N = [0.912, -0.41];
const at = (u, n) => [O[0] + U[0] * u + N[0] * n, O[1] + U[1] * u + N[1] * n];
const rect = (u0, u1, n0, n1) => [at(u0, n0), at(u1, n0), at(u1, n1), at(u0, n1)].flat();

export const PLAZA = rect(-36, 36, 2, 57);
const FIRS = [rect(-33, -11, 24, 50), rect(11, 33, 24, 50)];
const MONUMENT = at(0, 27), FOUNTAIN = at(0, 41);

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

const stone = new THREE.MeshStandardMaterial({ color: '#b8b2a6', roughness: 0.85 });
const bronze = new THREE.MeshStandardMaterial({ color: '#4d4a3c', roughness: 0.45, metalness: 0.6 });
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

export function buildStationSquare(scene) {
  // monument: stepped granite pedestal and a standing bronze figure
  place(scene, mergeGeometries([
    new THREE.BoxGeometry(5, 0.5, 5).translate(0, 0.25, 0),
    new THREE.BoxGeometry(3.6, 0.5, 3.6).translate(0, 0.75, 0),
    new THREE.BoxGeometry(1.8, 3, 1.8).translate(0, 2.5, 0),
  ]), stone, MONUMENT);
  place(scene, mergeGeometries([
    new THREE.CylinderGeometry(0.45, 0.6, 2.2, 8).translate(0, 5.1, 0), // coat
    new THREE.CylinderGeometry(0.32, 0.4, 0.9, 8).translate(0, 6.6, 0), // shoulders
    new THREE.SphereGeometry(0.3, 10, 8).translate(0, 7.3, 0), // head
    new THREE.CylinderGeometry(0.12, 0.12, 1.1, 6).rotateX(0.5).translate(0.45, 6.3, 0.2), // arm
  ]), bronze, MONUMENT);

  // fountain: round stone basin, water, a two-tier bowl in the middle
  place(scene, mergeGeometries([
    new THREE.CylinderGeometry(5, 5.2, 0.6, 32, 1, true).translate(0, 0.3, 0),
    new THREE.TorusGeometry(5, 0.22, 6, 32).rotateX(Math.PI / 2).translate(0, 0.6, 0),
    new THREE.CylinderGeometry(0.35, 0.5, 1.6, 10).translate(0, 1, 0),
    new THREE.CylinderGeometry(1.6, 0.4, 0.4, 16).translate(0, 1.9, 0),
    new THREE.CylinderGeometry(0.15, 0.2, 0.8, 8).translate(0, 2.4, 0),
    new THREE.CylinderGeometry(0.7, 0.2, 0.25, 12).translate(0, 2.85, 0),
  ]), stone, FOUNTAIN);
  place(scene, new THREE.CircleGeometry(4.9, 32).rotateX(-Math.PI / 2).translate(0, 0.45, 0), water, FOUNTAIN);
  place(scene, new THREE.CylinderGeometry(0.25, 0.9, 1.6, 10, 1, true).translate(0, 3.6, 0), // water jet
    new THREE.MeshStandardMaterial({ color: '#d8eef8', transparent: true, opacity: 0.55, roughness: 0.1 }), FOUNTAIN);

  // benches in a ring around the fountain, facing it
  const bench = mergeGeometries([
    new THREE.BoxGeometry(1.7, 0.07, 0.45).translate(0, 0.45, 0),
    new THREE.BoxGeometry(1.7, 0.4, 0.06).translate(0, 0.72, 0.22),
    new THREE.BoxGeometry(0.07, 0.45, 0.45).translate(-0.75, 0.22, 0),
    new THREE.BoxGeometry(0.07, 0.45, 0.45).translate(0.75, 0.22, 0),
  ]);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    place(scene, bench, wood, [FOUNTAIN[0] + Math.cos(a) * 8, FOUNTAIN[1] + Math.sin(a) * 8], Math.atan2(Math.cos(a), Math.sin(a))); // backs outwards, seats facing the fountain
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
