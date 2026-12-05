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
export const shevchenkoGreens = () => [['plaza', rect(-15, 16, -6, 8)]];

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

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Banner behind the bust: wheat field under the sky with a wreath and a verse panel, as on the photo. */
const bannerTexture = () => canvasTex(512, 192, (g) => {
  const sky = g.createLinearGradient(0, 0, 0, 120);
  sky.addColorStop(0, '#5aa8e6'); sky.addColorStop(1, '#bfe0f6');
  g.fillStyle = sky; g.fillRect(0, 0, 512, 192);
  g.fillStyle = '#e8c048'; g.fillRect(0, 110, 512, 82); // wheat
  g.strokeStyle = '#c99a28';
  for (let x = 0; x < 512; x += 5) { g.beginPath(); g.moveTo(x, 192); g.lineTo(x + 3, 104 + (x % 7)); g.stroke(); }
  const wreath = ['#d8283a', '#f2c230', '#3d8a3a', '#e05aa0', '#1f6fd0'];
  for (let i = 0; i < 26; i++) { // flower wreath arching over the left part
    const a = Math.PI * (0.1 + (0.8 * i) / 25);
    g.fillStyle = wreath[i % wreath.length];
    g.beginPath(); g.arc(150 - Math.cos(a) * 110, 120 - Math.sin(a) * 90, 9, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(300, 24, 190, 120); // verse panel
  g.fillStyle = '#2a4a8a';
  for (let y = 40; y < 136; y += 12) g.fillRect(314, y, 150 - ((y * 7) % 40), 4);
  g.strokeStyle = '#1f6fd0'; g.lineWidth = 8; g.strokeRect(4, 4, 504, 184);
});

/** «Я ❤ УКРАЇНУ» letters: transparent canvas, cut out with alphaTest. */
const signTexture = () => canvasTex(1024, 128, (g) => {
  g.font = 'bold 104px sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
  const parts = [['Я ', '#2f6fd6'], ['❤', '#e0242e'], [' УКРАЇНУ', '#2f6fd6']];
  let x = (1024 - parts.reduce((w, [t]) => w + g.measureText(t).width, 0)) / 2;
  for (const [t, color] of parts) {
    g.lineWidth = 10; g.strokeStyle = '#ffffff'; g.strokeText(t, x, 68);
    g.fillStyle = color; g.fillText(t, x, 68);
    x += g.measureText(t).width;
  }
});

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

  // banner on two posts behind the bust
  const post = new THREE.MeshStandardMaterial({ color: '#5d6266', metalness: 0.5, roughness: 0.5 });
  for (const x of [-3.1, 3.1]) add(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 6).translate(0, 1.7, 0), post, x, 0, -3.2);
  add(new THREE.BoxGeometry(6.2, 2.3, 0.08).translate(0, 2.25, 0), new THREE.MeshStandardMaterial({ color: '#e8e8e8' }), 0, 0, -3.25);
  add(new THREE.PlaneGeometry(6.1, 2.2).translate(0, 2.25, 0), new THREE.MeshStandardMaterial({ map: bannerTexture(), roughness: 0.8 }), 0, 0, -3.2);

  // yellow bench-rail carrying the «Я ❤ УКРАЇНУ» letters, as on the square
  const yellow = new THREE.MeshStandardMaterial({ color: '#f2c41a', roughness: 0.6 });
  const sx = 11;
  add(new THREE.BoxGeometry(8, 0.25, 0.7).translate(0, 0.65, 0), yellow, sx, 0, 0.5);
  for (const dx of [-3.5, -1.2, 1.2, 3.5]) add(new THREE.BoxGeometry(0.35, 0.55, 0.5).translate(0, 0.27, 0), yellow, sx + dx, 0, 0.5);
  const letters = add(new THREE.PlaneGeometry(7.6, 0.95).translate(0, 1.27, 0),
    new THREE.MeshStandardMaterial({ map: signTexture(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5 }), sx, 0, 0.5);
  letters.castShadow = false;
  return group;
}
