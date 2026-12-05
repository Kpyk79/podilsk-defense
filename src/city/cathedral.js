// St Nicholas cathedral on Soborna street, modelled after photos: a red-brick church under a big golden onion
// dome with four small ones, a tall brick bell tower by the street and the older white church with silver domes.
// It is drawn instead of the plain OSM box (see isCathedral) and chars and collapses with that building's damage. Local frame: x along the street, -z away from it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pointInPolygon } from '../lib/geo.js';
import { heightAt } from '../world/height.js';

const O = [660, 1139], U = [0.418, 0.908];
const YAW = Math.atan2(-U[1], U[0]); // local +x → along the street; local -z → away from it

/** The OSM building this model replaces. */
export const isCathedral = ([, type, flat]) => type === 'cathedral' && pointInPolygon(700, 1170, flat);

function brickTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c4694a'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) for (let x = (y / 8) % 2 ? -12 : 0; x < 256; x += 24) {
    g.fillStyle = `hsl(${12 + Math.random() * 8},${45 + Math.random() * 10}%,${46 + Math.random() * 8}%)`;
    g.fillRect(x + 1, y + 1, 22, 6);
  }
  g.fillStyle = '#efe6d6'; g.fillRect(0, 0, 256, 10); // white cornice band
  // arched window with a white surround
  g.fillStyle = '#efe6d6'; g.beginPath(); g.arc(128, 96, 34, Math.PI, 0); g.lineTo(162, 200); g.lineTo(94, 200); g.fill();
  g.fillStyle = '#2b3440'; g.beginPath(); g.arc(128, 98, 26, Math.PI, 0); g.lineTo(154, 192); g.lineTo(102, 192); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Onion dome of radius r and height h with a cross, base at y = 0. */
function onion(r, h) {
  const prof = [[r * 0.8, 0], [r * 0.97, h * 0.16], [r, h * 0.3], [r * 0.86, h * 0.5], [r * 0.52, h * 0.7], [r * 0.18, h * 0.86], [0.06, h]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  return mergeGeometries([
    new THREE.LatheGeometry(prof, 20),
    new THREE.BoxGeometry(0.12, h * 0.4, 0.12).translate(0, h * 1.2, 0), // cross
    new THREE.BoxGeometry(h * 0.18, 0.1, 0.1).translate(0, h * 1.28, 0),
  ]);
}

export function buildCathedral(scene, building) {
  const brickTex = brickTexture();
  const brick = (w, h) => { // brick walls with one arched window every ~6 m
    const t = brickTex.clone();
    t.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 7)));
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
  };
  const gold = new THREE.MeshStandardMaterial({ color: '#e0b04a', metalness: 1, roughness: 0.25 });
  const silver = new THREE.MeshStandardMaterial({ color: '#c8ccd0', metalness: 0.9, roughness: 0.3 });
  const white = new THREE.MeshStandardMaterial({ color: '#efebe3', roughness: 0.9 });
  const roofGrey = new THREE.MeshStandardMaterial({ color: '#8e959b', metalness: 0.5, roughness: 0.5 });

  const group = new THREE.Group();
  const cx = O[0] + U[0] * 40, cz = O[1] + U[1] * 40;
  const y0 = heightAt(cx, cz) - 0.3;
  group.position.set(cx, y0, cz);
  group.rotation.y = YAW;
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x - 40, y, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  };

  // older white church (north end): walls, pitched roof, two silver domes
  add(new THREE.BoxGeometry(22, 8, 13), white, 19, 4, -11);
  add(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-7, 0), new THREE.Vector2(7, 0), new THREE.Vector2(0, 3.5)]), { depth: 22, bevelEnabled: false })
    .rotateY(Math.PI / 2).translate(-11, 0, 0), roofGrey, 19, 8, -11);
  for (const [x, r] of [[26, 1.8], [12, 1.3]]) {
    add(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 2.5, 16), white, x, 12.2, -11);
    add(onion(r, r * 2.2), silver, x, 13.4, -11);
  }
  add(new THREE.BoxGeometry(5, 5, 3), white, 19, 2.5, -3.5); // porch to the street

  // main brick church: cube, central drum with the big golden dome, four small domes
  add(new THREE.BoxGeometry(24, 15, 24), brick(24, 15), 50, 7.5, -17);
  add(new THREE.CylinderGeometry(9, 9, 6, 6, 1, true).rotateY(Math.PI / 6), brick(50, 6), 50, 15, -17); // apse ring up to the roof
  add(new THREE.CylinderGeometry(5.2, 5.4, 7, 16), brick(30, 7), 50, 18.5, -17); // drum
  add(new THREE.CylinderGeometry(5.6, 5.6, 0.6, 16), white, 50, 22.3, -17);
  add(onion(6.2, 10), gold, 50, 22.6, -17);
  for (const [dx, dz] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
    add(new THREE.CylinderGeometry(1.8, 1.8, 3.4, 12), brick(12, 3.4), 50 + dx, 16.7, -17 + dz);
    add(onion(2.2, 4), gold, 50 + dx, 18.4, -17 + dz);
  }

  // bell tower by the street (south end): three brick tiers, an octagon, golden dome
  add(new THREE.BoxGeometry(8, 15, 8), brick(8, 15), 68, 7.5, -10);
  add(new THREE.BoxGeometry(6.6, 9, 6.6), brick(6.6, 9), 68, 19.5, -10);
  add(new THREE.BoxGeometry(5.4, 7, 5.4), brick(5.4, 7), 68, 27.5, -10);
  add(new THREE.CylinderGeometry(2.6, 2.6, 5, 8), brick(16, 5), 68, 33.5, -10);
  add(new THREE.CylinderGeometry(2.9, 2.9, 0.5, 8), white, 68, 36.2, -10);
  add(onion(3, 5.2), gold, 68, 36.4, -10);

  scene.add(group);
  if (building) {
    // the game draws damage as charring and collapse as squashing (buildings.js redraw): do the same to the model
    const mats = [...new Set(group.children.map((m) => m.material))];
    const base = mats.map((m) => m.color.clone());
    const CHAR = new THREE.Color('#2a2622');
    building.onRedraw = (char, squash) => {
      mats.forEach((m, i) => m.color.lerpColors(base[i], CHAR, char));
      group.scale.y = squash;
      group.position.y = building.base + (y0 - building.base) * squash;
    };
  }
  return group;
}
