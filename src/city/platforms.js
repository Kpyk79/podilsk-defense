// Podilsk station platforms: a side platform along the station's track side and an island platform between
// the 2nd and 3rd tracks, with yellow safety lines, lamps, benches, and the fence between the 1st and 2nd tracks.
// Station frame (as in stationSquare.js): u along the building, n from it to the square (tracks are at n < 0).
// Track centres there, from city.json rails: n ≈ -25.6, -30, -39, -43.7 …
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from '../world/height.js';

const O = [-107, -32], U = [0.41, 0.912], N = [0.912, -0.41];
const at = (u, n) => [O[0] + U[0] * u + N[0] * n, O[1] + U[1] * u + N[1] * n];
const YAW = Math.atan2(N[0], N[1]); // local +z → +N, local +x → -U
const HEIGHT = 1.0, SEG = 10;
// [n0, n1] across, [u0, u1] along
const PLATFORMS = [[[-23.8, -19.8], [-70, 70]], [[-37.3, -31.8], [-60, 60]]];
const FENCE_N = -27.8;

/** Box geometry centred at (u, n) of width (along u) w, depth (along n) d, from y0 to y1 above the ground there. */
function boxAt(u, n, w, d, y0, y1) {
  const [x, z] = at(u, n);
  return new THREE.BoxGeometry(w, y1 - y0, d).translate(0, (y0 + y1) / 2, 0).rotateY(YAW).translate(x, heightAt(x, z), z);
}

function barsTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#2d3033';
  g.fillRect(0, 2, 64, 5); g.fillRect(0, 54, 64, 5); // top and bottom rails
  for (let x = 2; x < 64; x += 8) g.fillRect(x, 2, 2.5, 57); // bars every ~12 cm at 2.5 m per tile
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function buildPlatforms(scene) {
  const concrete = [], top = [], lines = [], posts = [], lamps = [], seats = [], legs = [];
  for (const [[n0, n1], [u0, u1]] of PLATFORMS) {
    const d = n1 - n0, nc = (n0 + n1) / 2;
    for (let u = u0; u < u1; u += SEG) {
      const uc = u + SEG / 2;
      concrete.push(boxAt(uc, nc, SEG + 0.05, d, -0.5, HEIGHT - 0.08));
      top.push(boxAt(uc, nc, SEG + 0.05, d, HEIGHT - 0.08, HEIGHT));
      for (const edge of [n0, n1]) {
        if (edge === -19.8) continue; // against the station wall: no track there
        const inward = edge === n0 ? 0.6 : -0.6;
        lines.push(boxAt(uc, edge + inward, SEG, 0.2, HEIGHT, HEIGHT + 0.01));
      }
    }
    for (let u = u0 + 8; u < u1; u += 20) { // lamps down the middle, a pair of back-to-back benches between them
      posts.push(boxAt(u, nc, 0.14, 0.14, HEIGHT, HEIGHT + 5));
      lamps.push(boxAt(u, nc, 0.7, 0.35, HEIGHT + 4.8, HEIGHT + 5.05));
      if (u + 10 >= u1) continue;
      const side = d > 5 ? [nc - 0.45, nc + 0.45] : [n1 - 0.6]; // island: both ways; side platform: back to the wall
      for (const nb of side) {
        const back = nb < nc ? 0.22 : -0.22;
        seats.push(boxAt(u + 10, nb, 2, 0.45, HEIGHT + 0.42, HEIGHT + 0.48));
        seats.push(boxAt(u + 10, nb + back, 2, 0.06, HEIGHT + 0.5, HEIGHT + 0.9));
        for (const du of [-0.85, 0.85]) legs.push(boxAt(u + 10 + du, nb, 0.06, 0.4, HEIGHT, HEIGHT + 0.42));
      }
    }
  }
  const fencePosts = [];
  for (let u = -70; u <= 70; u += 2.5) fencePosts.push(boxAt(u, FENCE_N, 0.08, 0.08, 0, 1.7));

  const add = (geos, mat, shadow = true) => {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  add(concrete, new THREE.MeshStandardMaterial({ color: '#9d9a92', roughness: 0.95 }));
  add(top, new THREE.MeshStandardMaterial({ color: '#c2bdb2', roughness: 0.9 }));
  add(lines, new THREE.MeshStandardMaterial({ color: '#f2c41a', roughness: 0.7 }), false);
  add(seats, new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.8 }));
  add([...posts, ...fencePosts, ...legs], new THREE.MeshStandardMaterial({ color: '#2d3033', metalness: 0.5, roughness: 0.6 }));
  add(lamps, new THREE.MeshStandardMaterial({ color: '#dcd6c4', emissive: '#ffe2a8', emissiveIntensity: 0.3 }), false);

  // fence panels: a textured ribbon of bars, stepping with the ground every 2.5 m
  const tex = barsTexture();
  const panels = [];
  for (let u = -70; u < 70; u += 2.5) {
    const [x, z] = at(u + 1.25, FENCE_N);
    panels.push(new THREE.PlaneGeometry(2.5, 1.5).translate(0, 0.85, 0).rotateY(YAW).translate(x, heightAt(x, z), z));
  }
  const fence = add(panels, new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.6 }));
  fence.castShadow = false;
}
