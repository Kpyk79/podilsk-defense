// Park furniture: benches along the alleys and flower beds where alleys meet.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pointInPolygon, bbox } from '../lib/geo.js';
import { heightAt } from '../world/height.js';

const BENCH_STEP = 16;

/** Bench spots [x, z, yaw] and flower-bed spots [x, z] on footways inside the given park polygons. */
export function parkSpots(roads, parks) {
  const boxes = parks.map((flat) => ({ flat, bb: bbox(flat) }));
  const inPark = (x, z) => boxes.some(({ flat, bb }) => x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ && pointInPolygon(x, z, flat));
  const benches = [], degree = new Map();
  for (const [kind, width, flat] of roads) {
    if (kind !== 'footway') continue;
    for (let i = 0; i < flat.length; i += 2) {
      const k = `${flat[i].toFixed(1)},${flat[i + 1].toFixed(1)}`;
      degree.set(k, (degree.get(k) ?? 0) + (i === 0 || i === flat.length - 2 ? 1 : 2));
    }
    let carry = BENCH_STEP / 2, side = 1;
    for (let i = 2; i < flat.length; i += 2) {
      const x0 = flat[i - 2], z0 = flat[i - 1], dx = flat[i] - x0, dz = flat[i + 1] - z0;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const ux = dx / len, uz = dz / len;
      for (let s = carry; s < len - 2; s += BENCH_STEP) {
        const off = (width / 2 + 0.6) * side;
        const x = x0 + ux * s - uz * off, z = z0 + uz * s + ux * off;
        // the bench's front (-z of the model) faces the alley
        if (inPark(x, z)) benches.push([x, z, Math.atan2(-uz * side, ux * side)]);
        side = -side;
      }
      carry = Math.max(0, BENCH_STEP - ((len - carry) % BENCH_STEP));
    }
  }
  const beds = [];
  for (const [k, d] of degree) {
    if (d < 3) continue;
    const [x, z] = k.split(',').map(Number);
    if (inPark(x, z)) beds.push([x, z]);
  }
  return { benches, beds };
}

function flowerTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#3d5a25';
  g.fillRect(0, 0, 128, 128);
  const colors = ['#e8334a', '#f6c445', '#f2f2f2', '#c94fd6', '#ff8a2a', '#e86aa0'];
  for (let i = 0; i < 420; i++) {
    g.fillStyle = colors[i % colors.length];
    g.beginPath();
    g.arc(Math.random() * 128, Math.random() * 128, 1.5 + Math.random() * 2, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildParks(data, scene) {
  const parks = data.greens.filter(([k]) => k === 'park').map(([, flat]) => flat);
  const { benches, beds } = parkSpots(data.roads, parks);
  const dummy = new THREE.Object3D();

  const benchGeo = mergeGeometries([
    new THREE.BoxGeometry(1.7, 0.07, 0.45).translate(0, 0.45, 0), // seat
    new THREE.BoxGeometry(1.7, 0.4, 0.06).translate(0, 0.72, 0.22), // back
    new THREE.BoxGeometry(0.07, 0.45, 0.45).translate(-0.75, 0.22, 0),
    new THREE.BoxGeometry(0.07, 0.45, 0.45).translate(0.75, 0.22, 0),
  ]);
  const benchMesh = new THREE.InstancedMesh(benchGeo, new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.8 }), Math.max(1, benches.length));
  benches.forEach(([x, z, yaw], i) => {
    dummy.position.set(x, heightAt(x, z) + 0.25, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    benchMesh.setMatrixAt(i, dummy.matrix);
  });
  benchMesh.count = benches.length;

  const bedMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.4, 2.6, 0.45, 20).translate(0, 0.22, 0),
    new THREE.MeshStandardMaterial({ map: flowerTexture(), roughness: 0.9 }), Math.max(1, beds.length));
  beds.forEach(([x, z], i) => {
    dummy.position.set(x, heightAt(x, z) + 0.2, z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bedMesh.setMatrixAt(i, dummy.matrix);
  });
  bedMesh.count = beds.length;

  for (const m of [benchMesh, bedMesh]) { m.castShadow = m.receiveShadow = true; scene.add(m); }
  return { benches: benches.length, beds: beds.length };
}
