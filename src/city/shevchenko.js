// Shevchenko memorial on prospekt Shevchenka (the OSM memorial point), after photos: a bronze-grey bust on a
// granite pedestal, a granite open book beside it, flower beds on paving, and an installation of national flags.
// Local frame: u along the avenue, n from the avenue towards the building behind.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from '../world/height.js';

const P = [-27.5, -70.2], U = [0.41, 0.912], N = [0.912, -0.41];
const at = (u, n) => [P[0] + U[0] * u + N[0] * n, P[1] + U[1] * u + N[1] * n];
const rect = (u0, u1, n0, n1) => [at(u0, n0), at(u1, n0), at(u1, n1), at(u0, n1)].flat();
const FACE = Math.atan2(-N[0], -N[1]); // local +z towards the avenue

/** Paving under the memorial, added to the greens as a plaza. */
export const shevchenkoGreens = () => [['plaza', rect(-15, 10, -6, 8)]];

function flowerTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#3d6b2a'; g.fillRect(0, 0, 64, 64);
  const colors = ['#d8283a', '#f0f0f0', '#f2c230', '#e05aa0', '#c0302a'];
  for (let i = 0; i < 260; i++) { g.fillStyle = colors[i % colors.length]; g.fillRect(Math.random() * 62, Math.random() * 62, 2, 2); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function flagTexture() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#1f6fd0'; g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#f5d10a'; g.fillRect(0, 32, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildShevchenko(scene) {
  const group = new THREE.Group();
  const y = heightAt(P[0], P[1]);
  group.position.set(P[0], y, P[1]);
  group.rotation.y = FACE;
  scene.add(group);
  const add = (geo, mat, x = 0, yy = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, yy, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const granite = new THREE.MeshStandardMaterial({ color: '#8d8b86', roughness: 0.6 });
  const bust = new THREE.MeshStandardMaterial({ color: '#a4a29a', roughness: 0.55, metalness: 0.2 });

  // stepped base, tall pedestal, bust (shoulders and head)
  add(mergeGeometries([
    new THREE.BoxGeometry(3.2, 0.3, 2.6).translate(0, 0.15, 0),
    new THREE.BoxGeometry(1.6, 0.4, 1.4).translate(0, 0.5, 0),
    new THREE.BoxGeometry(1.1, 2.2, 0.9).translate(0, 1.8, 0),
    new THREE.BoxGeometry(1.3, 0.2, 1.1).translate(0, 3, 0),
  ]), granite);
  add(mergeGeometries([
    new THREE.SphereGeometry(0.55, 14, 10).scale(1.25, 0.7, 0.7).translate(0, 3.45, 0), // shoulders
    new THREE.CylinderGeometry(0.18, 0.22, 0.3, 10).translate(0, 3.8, 0), // neck
    new THREE.SphereGeometry(0.32, 14, 12).scale(0.9, 1.1, 0.95).translate(0, 4.15, 0.02), // head
  ]), bust);
  // granite open book on its own plinth beside the pedestal
  add(new THREE.BoxGeometry(1.4, 0.4, 0.9).translate(0, 0.2, 0), granite, 2.6, 0, 0.3);
  add(mergeGeometries([
    new THREE.BoxGeometry(0.62, 0.12, 0.8).rotateZ(0.18).translate(-0.3, 0.5, 0),
    new THREE.BoxGeometry(0.62, 0.12, 0.8).rotateZ(-0.18).translate(0.3, 0.5, 0),
  ]), granite, 2.6, 0, 0.3);

  // flower beds in front and to the sides
  const flowers = new THREE.MeshStandardMaterial({ map: flowerTexture(), roughness: 0.9 });
  const curb = new THREE.MeshStandardMaterial({ color: '#c9c4ba', roughness: 0.9 });
  for (const [x, z, w, d] of [[0, 2.8, 6, 1.6], [-3.6, 0, 1.6, 3.4], [4.6, 0.3, 1.6, 3]]) {
    add(new THREE.BoxGeometry(w + 0.3, 0.3, d + 0.3).translate(0, 0.15, 0), curb, x, 0, z);
    add(new THREE.BoxGeometry(w, 0.36, d).translate(0, 0.18, 0), flowers, x, 0.02, z);
  }

  // installation of blue-and-yellow flags (u ≈ -10 along the avenue), as on the square in summer
  const poles = [], flags = [];
  for (let i = 0; i < 34; i++) {
    const a = i * 2.399, r = 0.4 + Math.sqrt(i / 34) * 2.6, h = 2.6 + (1 - r / 3) * 1.6;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    poles.push(new THREE.CylinderGeometry(0.025, 0.025, h, 4).translate(x, h / 2, z));
    flags.push(new THREE.PlaneGeometry(0.5, 1.5).rotateY(a).translate(x + Math.sin(a) * 0.25, h - 0.8, z + Math.cos(a) * 0.25));
  }
  const fx = -10;
  add(mergeGeometries(poles).translate(fx, 0, 0.5), new THREE.MeshStandardMaterial({ color: '#d8d8d8', metalness: 0.6, roughness: 0.4 }));
  add(mergeGeometries(flags).translate(fx, 0, 0.5), new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 }));
  add(new THREE.TorusGeometry(3.1, 0.06, 4, 24).rotateX(Math.PI / 2).translate(fx, 0.35, 0.5), new THREE.MeshStandardMaterial({ color: '#f0f0f0' })); // white fence ring
  return group;
}
