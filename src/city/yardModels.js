// Draws layoutYards(): fences and vegetable beds of private plots, parking lots with parked cars and
// playgrounds (swings, slide, sandbox, carousel, benches) beside apartment blocks. Grouped per streaming tile.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from '../render/textures.js';
import { heightAt } from '../world/height.js';
import { tileKey } from '../render/streaming.js';
import { carVariants, paintedMaterial } from '../render/streetModels.js';
import { mulberry32 } from '../lib/geo.js';
import { QUALITY } from '../quality.js';
import { roadDepth } from './roadClear.js';
import { ROAD_KINDS } from './roads.js';
import { layoutYards, corners, inRect } from './yards.js';
import { createDepartures } from './departures.js';

const FENCE_COLORS = ['#8a6a4a', '#6f5238', '#9a7a55', '#3f6e4a', '#3f5f8a', '#b8b0a0', '#7a3a2a', '#d8d4cc'];
const CAR_COLORS = ['#d8d8d8', '#2a2a2a', '#8a1c1c', '#c0c4c8', '#1f3a66', '#e8e4da', '#4a4f55', '#2f5a3a'];
const STALL = 2.7, LOT_DEPTH = 5.5, FENCE_H = 1.5;
const DECAL = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 };

class Quads {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.idx = []; }
  vert(x, y, z, u, v, c) { this.pos.push(x, y, z); this.uv.push(u, v); this.col.push(c.r, c.g, c.b); return this.pos.length / 3 - 1; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

/** A grid over rect r following the ground, lift m above it; uv(f, s) in the rect's frame. */
function drape(q, r, step, lift, uv, color) {
  const nu = Math.max(1, Math.ceil((2 * r.a) / step)), nv = Math.max(1, Math.ceil((2 * r.b) / step));
  const vx = -r.uz, vz = r.ux, first = q.pos.length / 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const f = -r.a + (2 * r.a * i) / nu, s = -r.b + (2 * r.b * j) / nv;
    const x = r.cx + r.ux * f + vx * s, z = r.cz + r.uz * f + vz * s;
    q.vert(x, heightAt(x, z) + lift, z, ...uv(f, s), color);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = first + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    q.idx.push(a, c, b, b, c, d);
  }
}

/** Fence panels along the rectangle's four sides. */
function fence(q, r, color) {
  const cs = corners(r);
  for (let i = 0; i < 8; i += 2) {
    const ax = cs[i], az = cs[i + 1], bx = cs[(i + 2) % 8], bz = cs[(i + 3) % 8];
    const len = Math.hypot(bx - ax, bz - az), ya = heightAt(ax, az), yb = heightAt(bx, bz);
    const p = q.pos.length / 3;
    q.vert(ax, ya - 0.1, az, 0, 0, color); q.vert(bx, yb - 0.1, bz, len / FENCE_H, 0, color);
    q.vert(bx, yb + FENCE_H, bz, len / FENCE_H, 1, color); q.vert(ax, ya + FENCE_H, az, 0, 1, color);
    q.idx.push(p, p + 1, p + 2, p, p + 2, p + 3);
  }
}

/** Vertex-coloured parts merged into one geometry: add(geo, colour, x, y, z, rz, rx). */
function kit(build) {
  const parts = [];
  const add = (geo, color, x, y, z, rz = 0, rx = 0) => {
    geo.rotateZ(rz).rotateX(rx).translate(x, y, z);
    const c = new THREE.Color(color), n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    parts.push(geo.toNonIndexed());
  };
  build(add, (w, h, d) => new THREE.BoxGeometry(w, h, d));
  return mergeGeometries(parts);
}
// local frame of every yard thing: x away from the block (the rect's u), z along it
const benchKit = () => kit((add, box) => { // concrete legs, wooden seat and back, the back to the wall
  for (const z of [-0.8, 0.8]) add(box(0.5, 0.42, 0.12), '#9a9890', 0, 0.21, z);
  add(box(0.42, 0.06, 1.9), '#7a5434', 0, 0.45, 0);
  add(box(0.06, 0.4, 1.9), '#7a5434', -0.22, 0.72, 0);
});
const binKit = () => kit((add, box) => { // three containers on a slab behind a low screen
  add(box(2, 0.1, 4.4), '#8f8d86', 0, 0.05, 0);
  add(box(0.08, 1.4, 4.4), '#6f7a5a', -1, 0.7, 0);
  [['#2f6b3a', -1.4], ['#2f6b3a', 0], ['#2a5a9a', 1.4]].forEach(([c, z]) => {
    add(box(1, 1.1, 1.2), c, 0, 0.65, z);
    add(box(1.05, 0.08, 1.25), '#22251f', 0, 1.24, z);
  });
});
const dryerKit = () => kit((add, box) => { // two T-poles with washing lines between
  for (const z of [-3.2, 3.2]) { add(box(0.07, 2, 0.07), '#5a6a72', 0, 1, z); add(box(1.4, 0.06, 0.06), '#5a6a72', 0, 1.95, z); }
  for (const x of [-0.6, -0.2, 0.2, 0.6]) add(box(0.015, 0.015, 6.4), '#d8d4cc', x, 1.93, 0);
});
const garageBody = () => kit((add, box) => { // one tin garage, 3.2 x 6 m, door on the side towards the block (-x)
  add(box(6, 2.3, 3.1), '#ffffff', 3, 1.15, 0);
  add(box(6.2, 0.08, 3.2), '#ffffff', 3, 2.34, 0, 0, 0.04);
});
const garageDoor = () => kit((add, box) => { add(box(0.05, 1.95, 2.6), '#ffffff', -0.03, 1, 0); add(box(0.06, 0.08, 0.08), '#2a2a2a', -0.07, 1, 0.9); });
const GARAGE = ['#7d8288', '#8a6f55', '#6a7560', '#9aa0a4', '#7a4a3a', '#5f6870'];
const DOORS = ['#2f5a8a', '#7a2a24', '#3a6a3a', '#4a4f55', '#9a7a2a', '#2a2a2a'];

/** Playground kit in local metres (x across, z along, y up), merged with vertex colours. */
function playgroundKit() {
  const parts = [];
  const add = (geo, color, x, y, z, rz = 0, rx = 0) => {
    geo.rotateZ(rz).rotateX(rx).translate(x, y, z);
    const c = new THREE.Color(color), n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    parts.push(geo);
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // swings: two A-frames, a top bar, two seats on chains
  for (const z of [-2.1, 2.1]) for (const s of [-1, 1]) add(box(0.1, 2.6, 0.1), '#c23a2c', -3 + s * 0.45, 1.25, z, s * 0.18);
  add(box(0.12, 0.12, 4.4), '#c23a2c', -3, 2.5, 0);
  for (const z of [-1, 1]) {
    for (const dz of [-0.2, 0.2]) add(box(0.03, 1.9, 0.03), '#888888', -3, 1.5, z + dz);
    add(box(0.25, 0.05, 0.5), '#f2c12e', -3, 0.55, z);
  }
  // slide: tower, ladder, sloping chute
  add(box(1.2, 0.1, 1.2), '#2f6fb0', 3, 1.5, -3);
  for (const [dx, dz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) add(box(0.1, 2.4, 0.1), '#2f6fb0', 3 + dx, 1.2, -3 + dz);
  add(new THREE.ConeGeometry(1, 0.8, 4).rotateY(Math.PI / 4), '#c23a2c', 3, 2.8, -3);
  add(box(0.7, 0.06, 2.6), '#f2c12e', 3, 0.85, -1.2, 0, 0.62);
  add(box(0.6, 0.06, 1.8), '#8a5a35', 3, 0.8, -4.3, 0, -1.1);
  // sandbox with sand
  for (const [w, d, x, z] of [[2.6, 0.2, 3, 1.9], [2.6, 0.2, 3, 4.3], [0.2, 2.6, 1.8, 3.1], [0.2, 2.6, 4.2, 3.1]]) add(box(w, 0.3, d), '#8a5a35', x, 0.15, z);
  add(box(2.2, 0.12, 2.2), '#d9c38f', 3, 0.1, 3.1);
  // carousel
  add(new THREE.CylinderGeometry(1.2, 1.2, 0.12, 16), '#2f9a5a', -2, 0.45, 3.5);
  add(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), '#c23a2c', -2, 0.9, 3.5);
  // benches on the edge, facing in
  for (const x of [-5.3, 5.3]) {
    add(box(0.45, 0.06, 1.8), '#8a5a35', x, 0.45, 0);
    add(box(0.06, 0.4, 1.8), '#8a5a35', x + Math.sign(x) * 0.22, 0.7, 0);
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

export function buildYards(scene, data, city) {
  const onRoad = roadDepth(data.roads, () => true);
  const onRail = roadDepth((data.rails ?? []).map((f) => ['rail', 5, f]), () => true);
  const onDrive = roadDepth(data.roads, (k) => ROAD_KINDS.car.has(k));
  const { lots, playgrounds, plots, benches, bins, dryers, garages } = layoutYards(city, onRoad, onRail, onDrive);
  const rnd = mulberry32(5);
  const tiles = new Map();
  const at = (r) => { const k = tileKey(r.cx, r.cz); if (!tiles.has(k)) tiles.set(k, { fence: new Quads(), garden: new Quads(), lot: new Quads(), drive: new Quads(), play: new Quads() }); return tiles.get(k); };
  const white = new THREE.Color('#ffffff');

  for (const { rect, garden } of plots) {
    const t = at(rect);
    fence(t.fence, rect, new THREE.Color(FENCE_COLORS[Math.floor(rnd() * FENCE_COLORS.length)]));
    if (garden) drape(t.garden, garden, 6, 0.06, (f, s) => [s / 4, f / 4], white);
  }
  for (const { rect, drive } of lots) {
    drape(at(rect).lot, rect, 4, 0.08, (f, s) => [(s + rect.b) / STALL, (f + rect.a) / LOT_DEPTH], white);
    if (drive) drape(at(drive).drive, drive, 4, 0.07, (f, s) => [s / 8, f / 8], white);
  }
  for (const r of playgrounds) drape(at(r).play, r, 4, 0.07, (f, s) => [f / 3, s / 3], white);

  const mats = {
    fence: new THREE.MeshStandardMaterial({ map: T.picketFence(), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9 }),
    garden: new THREE.MeshStandardMaterial({ map: T.vegetableRows(), roughness: 1, ...DECAL }),
    lot: new THREE.MeshStandardMaterial({ map: T.parkingStall(), roughness: 0.9, ...DECAL }),
    drive: new THREE.MeshStandardMaterial({ map: T.asphalt(false), roughness: 0.92, ...DECAL }),
    play: new THREE.MeshStandardMaterial({ map: T.rubberSurface(), roughness: 0.95, ...DECAL }),
  };
  mats.garden.userData.season = 'ground'; // dug soil turns white under snow (world/season.js)
  for (const [tile, qs] of tiles) for (const [key, q] of Object.entries(qs)) {
    if (!q.idx.length) continue;
    const mesh = new THREE.Mesh(q.geometry(), mats[key]);
    mesh.receiveShadow = true;
    mesh.userData.tile = tile;
    scene.add(mesh);
  }

  // playground kits and parked cars, instanced
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  const yawOf = (r) => Math.atan2(-r.uz, r.ux); // local x → the rect's u axis
  if (playgrounds.length) {
    const kit = new THREE.InstancedMesh(playgroundKit(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), playgrounds.length);
    playgrounds.forEach((r, i) => {
      dummy.position.set(r.cx, heightAt(r.cx, r.cz), r.cz);
      dummy.rotation.set(0, yawOf(r), 0);
      dummy.updateMatrix();
      kit.setMatrixAt(i, dummy.matrix);
    });
    kit.castShadow = kit.receiveShadow = true;
    kit.computeBoundingSphere();
    scene.add(kit);
  }
  // benches, bin sites, drying frames and garage rows, one instanced mesh each
  const yardMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const place = (geo, list, mat = yardMat) => {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(({ x, z, yaw, color: c }, i) => {
      dummy.position.set(x, heightAt(x, z), z);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (c) m.setColorAt(i, color.set(c));
    });
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    scene.add(m);
    return m;
  };
  const centre = (r) => ({ x: r.cx, z: r.cz, yaw: yawOf(r) });
  place(benchKit(), benches.map(centre));
  place(binKit(), bins.map(centre));
  place(dryerKit(), dryers.map(centre));
  const boxes = [], doors = [];
  garages.forEach(({ rect: r, n }, g) => {
    const vx = -r.uz, vz = r.ux;
    for (let i = 0; i < n; i++) {
      const s = -r.b + 3.2 * (i + 0.5), x = r.cx - r.ux * r.a + vx * s, z = r.cz - r.uz * r.a + vz * s; // from the door edge
      boxes.push({ x, z, yaw: yawOf(r), color: GARAGE[(g + i * 2) % GARAGE.length] });
      doors.push({ x, z, yaw: yawOf(r), color: DOORS[(g * 3 + i) % DOORS.length] });
    }
  });
  const tin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 });
  place(garageBody(), boxes, tin);
  place(garageDoor(), doors, tin);

  const variants = carVariants().filter((v) => v.len < 5);
  const cars = variants.map(() => []);
  for (const { rect, stalls, drive } of lots) {
    const vx = -rect.uz, vz = rect.ux;
    for (let i = 0; i < stalls; i++) {
      if (rnd() > 0.6 * QUALITY.parked) continue;
      const s = -rect.b + STALL * (i + 0.5), f = rnd() * 0.4 - 0.2;
      cars[Math.floor(rnd() * variants.length)].push({ x: rect.cx + rect.ux * f + vx * s, z: rect.cz + rect.uz * f + vz * s, yaw: Math.atan2(rect.ux, rect.uz) + (rnd() < 0.5 ? Math.PI : 0), lot: rect, drive, s });
    }
  }
  const carMat = paintedMaterial({ roughness: 0.35, metalness: 0.55 });
  variants.forEach((v, k) => {
    if (!cars[k].length) return;
    const mesh = new THREE.InstancedMesh(v.geo, carMat, cars[k].length);
    cars[k].forEach((c, j) => {
      dummy.position.set(c.x, heightAt(c.x, c.z) + 0.08, c.z);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(j, dummy.matrix);
      Object.assign(c, { mesh, j, matrix: dummy.matrix.clone() });
      mesh.setColorAt(j, color.set(CAR_COLORS[(j * 3 + k) % CAR_COLORS.length]));
    });
    mesh.castShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  });

  // trees stay out of the beds, lots and playgrounds
  const used = [...plots.map((p) => p.garden).filter(Boolean), ...lots.map((l) => l.rect), ...lots.map((l) => l.drive).filter(Boolean), ...playgrounds,
    ...benches, ...bins, ...dryers, ...garages.map((g) => g.rect)];
  const grid = new Map();
  for (const r of used) {
    const R = Math.max(r.a, r.b);
    for (let ix = Math.floor((r.cx - R) / 40); ix <= Math.floor((r.cx + R) / 40); ix++)
      for (let iz = Math.floor((r.cz - R) / 40); iz <= Math.floor((r.cz + R) / 40); iz++) {
        const k = `${ix},${iz}`;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(r);
      }
  }
  const avoid = (x, z) => (grid.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`) ?? []).some((r) => inRect({ ...r, a: r.a + 1.5, b: r.b + 1.5 }, x, z));
  const parked = cars.flat().filter((c) => c.drive && c.mesh);
  // departures(carGraph): cars pulling out of these lots onto the streets (departures.js)
  return { avoid, departures: (carGraph) => createDepartures({ parked, carGraph }), counts: { benches: benches.length, bins: bins.length, dryers: dryers.length, garages: garages.reduce((n, g) => n + g.n, 0), plots: plots.length, gardens: plots.filter((p) => p.garden).length, lots: lots.length, playgrounds: playgrounds.length } };
}
