// Sports grounds: white field markings per sport and floodlight masts around stadiums.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polygonArea, pointInPolygon, centroid } from '../lib/geo.js';
import { heightAt } from '../world/height.js';

/** Smallest rectangle around a polygon, aligned to one of its edges: { cx, cz, ux, uz, a, b } (a: half length along u, a >= b). */
export function orientedBox(flat) {
  let best = null;
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length;
    const dx = flat[j] - flat[i], dz = flat[j + 1] - flat[i + 1];
    const L = Math.hypot(dx, dz);
    if (L < 0.5) continue;
    const ux = dx / L, uz = dz / L;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < flat.length; k += 2) {
      const u = flat[k] * ux + flat[k + 1] * uz, v = -flat[k] * uz + flat[k + 1] * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) {
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
      best = { area, cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, ux, uz, a: (u1 - u0) / 2, b: (v1 - v0) / 2 };
    }
  }
  if (best.b > best.a) best = { ...best, ux: -best.uz, uz: best.ux, a: best.b, b: best.a }; // u along the long side
  return best;
}

const circle = (cu, cv, r, from = 0, to = Math.PI * 2, n = 24) =>
  Array.from({ length: n }, (_, i) => {
    const t0 = from + ((to - from) * i) / n, t1 = from + ((to - from) * (i + 1)) / n;
    return [cu + Math.cos(t0) * r, cv + Math.sin(t0) * r, cu + Math.cos(t1) * r, cv + Math.sin(t1) * r];
  });

/** Marking segments [x1, z1, x2, z2] for a pitch polygon and its sport. */
export function pitchLines(flat, sport) {
  const box = orientedBox(flat);
  const a = box.a - 0.6, b = box.b - 0.6; // lines sit just inside the surface
  if (a < 3 || b < 2 || sport === 'infield') return [];
  const local = [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b], [0, -b, 0, b]]; // outline + halfway
  if (sport === 'soccer') {
    local.push(...circle(0, 0, Math.min(9.15, b * 0.3)));
    const d = Math.min(16.5, a * 0.3), w = Math.min(20.15, b * 0.6);
    for (const s of [-1, 1]) {
      local.push([s * a, -w, s * (a - d), -w], [s * (a - d), -w, s * (a - d), w], [s * (a - d), w, s * a, w]);
      local.push(...circle(s * (a - d), 0, Math.min(9.15, b * 0.3) * 0.6, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2, 10));
    }
  } else if (sport === 'basketball') {
    local.push(...circle(0, 0, 1.8));
    for (const s of [-1, 1]) local.push(...circle(s * a, 0, Math.min(6.75, b * 0.85), s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2, 14));
  } else if (sport === 'tennis') {
    const sb = b * 0.75;
    local.push([-a, -sb, a, -sb], [-a, sb, a, sb], [-a * 0.55, 0, a * 0.55, 0], [-a * 0.55, -sb, -a * 0.55, sb], [a * 0.55, -sb, a * 0.55, sb]);
  }
  const { cx, cz, ux, uz } = box;
  const W = (u, v) => [cx + u * ux - v * uz, cz + u * uz + v * ux];
  return local.map(([u1, v1, u2, v2]) => [...W(u1, v1), ...W(u2, v2)]);
}

/** Stadium-shaped oval (straights + semicircular ends) for a box; returns a flat polygon. */
function oval({ cx, cz, ux, uz, a, b }, n = 12) {
  const s = Math.max(0, a - b), pts = [];
  for (const end of [1, -1]) {
    for (let i = 0; i <= n; i++) {
      const t = -Math.PI / 2 + (Math.PI * i) / n;
      const u = end * (s + b * Math.cos(t)), v = end * b * Math.sin(t);
      pts.push(cx + u * ux - v * uz, cz + u * uz + v * ux);
    }
  }
  return pts;
}

/**
 * Running tracks mapped as a bare area (no field inside) become an oval ring: the track, a grass infield on top
 * and, when there is room, a football pitch in the middle. A narrow one is a school ground: just a football field.
 */
export function completeTracks(greens) {
  const pitches = greens.filter(([k]) => k === 'pitch').map(([, f]) => centroid(f));
  return greens.flatMap((g) => {
    const [kind, flat] = g;
    if (kind !== 'track' || pitches.some(([x, z]) => pointInPolygon(x, z, flat))) return [g];
    const box = orientedBox(flat);
    if (box.b < 8) return [g]; // a straight sprint lane, leave it
    // too narrow for a running oval (a real one is 50 m+ across): a school sports ground, drawn as a plain football field
    if (box.b < 25) {
      const { cx, cz, ux, uz, b } = box, a = Math.min(box.a, b * 1.6); // field proportions, centred on the mapped area
      const W = (u, v) => [cx + u * ux - v * uz, cz + u * uz + v * ux];
      return [['pitch', [...W(-a, -b), ...W(a, -b), ...W(a, b), ...W(-a, b)], 'soccer']];
    }
    const lane = Math.min(8, Math.max(4, box.b * 0.25));
    const inner = { ...box, a: box.a - lane, b: box.b - lane };
    const out = [['track', oval(box)], ['infield', oval(inner)]];
    const hw = inner.b * 0.85;
    if (hw >= 20) {
      const hl = inner.a - inner.b + Math.sqrt(inner.b ** 2 - hw ** 2) - 1;
      const { cx, cz, ux, uz } = box;
      const W = (u, v) => [cx + u * ux - v * uz, cz + u * uz + v * ux];
      out.push(['pitch', [...W(-hl, -hw), ...W(hl, -hw), ...W(hl, hw), ...W(-hl, hw)], 'soccer']);
    }
    return out;
  });
}

function lineGeometry(segments, width, lift) {
  const pos = [];
  for (const [x1, z1, x2, z2] of segments) {
    const L = Math.hypot(x2 - x1, z2 - z1);
    if (L < 0.01) continue;
    const nx = (-(z2 - z1) / L) * (width / 2), nz = ((x2 - x1) / L) * (width / 2);
    const y1 = heightAt(x1, z1) + lift, y2 = heightAt(x2, z2) + lift;
    pos.push(x1 - nx, y1, z1 - nz, x2 - nx, y2, z2 - nz, x2 + nx, y2, z2 + nz, x1 - nx, y1, z1 - nz, x2 + nx, y2, z2 + nz, x1 + nx, y1, z1 + nz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function buildStadiums(data, scene) {
  const pitches = data.greens.filter(([k]) => k === 'pitch');
  const lines = pitches.flatMap(([, flat, sport]) => pitchLines(flat, sport));
  const lineMesh = new THREE.Mesh(lineGeometry(lines, 0.14, 0.62),
    new THREE.MeshBasicMaterial({ color: '#f4f4ee', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -36 }));
  lineMesh.renderOrder = 3;
  lineMesh.userData.stream = true;
  scene.add(lineMesh);

  // floodlight masts at the corners of real stadiums (big enough to have them)
  const masts = data.greens.filter(([k, flat]) => k === 'stadium' && Math.abs(polygonArea(flat)) > 6000).flatMap(([, flat]) => {
    const { cx, cz, ux, uz, a, b } = orientedBox(flat);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => {
      const u = su * (a - 3), v = sv * (b - 3);
      const ox = u * ux - v * uz, oz = u * uz + v * ux;
      return [cx + ox, cz + oz, Math.atan2(-ox, -oz)]; // lamp panel faces the field centre
    });
  });
  if (masts.length) {
    const mastGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.25, 0.45, 26, 6).translate(0, 13, 0),
      new THREE.BoxGeometry(4, 2.4, 0.4).translate(0, 26.5, 0), // lamp panel, faces the field after rotation
    ]);
    const mesh = new THREE.InstancedMesh(mastGeo, new THREE.MeshStandardMaterial({ color: '#8b9096', metalness: 0.6, roughness: 0.5 }), masts.length);
    const dummy = new THREE.Object3D();
    masts.forEach(([x, z, yaw], i) => {
      dummy.position.set(x, heightAt(x, z) - 0.2, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = true;
    scene.add(mesh);
  }

  // a tall white fence all round the central stadium
  // concrete panels between square posts every ~3 m, with a cap along the top
  const walls = fenceEdges(data.greens, data.roads).flatMap(([ax, az, bx, bz]) => {
    const L = Math.hypot(bx - ax, bz - az), yaw = -Math.atan2(bz - az, bx - ax), y = Math.min(heightAt(ax, az), heightAt(bx, bz)) - 0.3;
    const at = (g, u) => g.translate(u, 0, 0).rotateY(yaw).translate((ax + bx) / 2, y, (az + bz) / 2);
    const parts = [at(new THREE.BoxGeometry(L, FENCE_H, 0.16).translate(0, FENCE_H / 2, 0), 0), at(new THREE.BoxGeometry(L, 0.12, 0.3).translate(0, FENCE_H + 0.06, 0), 0)];
    for (let k = 0, n = Math.max(1, Math.round(L / 3)); k <= n; k++) parts.push(at(new THREE.BoxGeometry(0.36, FENCE_H + 0.25, 0.36).translate(0, (FENCE_H + 0.25) / 2, 0), -L / 2 + (L * k) / n));
    return parts;
  });
  if (walls.length) {
    const fence = new THREE.Mesh(mergeGeometries(walls), new THREE.MeshStandardMaterial({ color: '#eeece6', roughness: 0.9, emissive: '#5a5852', // white even on its shaded side
      // the ground layers are pulled forward with polygon offset (terrain.js); pull the fence further, or the field shows through it
      polygonOffset: true, polygonOffsetFactor: -24, polygonOffsetUnits: -96 }));
    fence.castShadow = fence.receiveShadow = true;
    fence.userData.stream = true;
    scene.add(fence);
  }
  return { lines: lines.length, masts: masts.length, fences: walls.length };
}

const FENCE_H = 2.8;
const CENTRAL_STADIUM = [-68, -471]; // the town stadium on Соборна вулиця: the only one with the tall white fence

const STREETS = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street']);
const CLEAR = 3; // from the carriageway edge: the 2.2 m sidewalk (terrain.js SIDEWALK_WIDTH) and a little more

/** Moves a point out of the carriageway and sidewalk of every street it is too close to. */
export function clearOfRoads(x, z, roads) {
  for (const [kind, w, r] of roads) {
    if (!STREETS.has(kind)) continue;
    for (let q = 0; q + 3 < r.length; q += 2) {
      const ax = r[q], az = r[q + 1], dx = r[q + 2] - ax, dz = r[q + 3] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz), need = w / 2 + CLEAR;
      if (d >= need || d < 1e-6) continue;
      x = px + ((x - px) / d) * need;
      z = pz + ((z - pz) / d) * need;
    }
  }
  return [x, z];
}

/** Sides [ax, az, bx, bz] of the stadium around `at`: the fence runs all round it, kept off the streets' sidewalks. */
export function fenceEdges(greens, roads = [], at = CENTRAL_STADIUM) {
  const st = greens.find(([kind, f]) => kind === 'stadium' && pointInPolygon(at[0], at[1], f));
  if (!st) return [];
  const f = [];
  for (let i = 0; i < st[1].length; i += 2) f.push(...clearOfRoads(st[1][i], st[1][i + 1], roads));
  return Array.from({ length: f.length / 2 }, (_, k) => { const i = k * 2, j = (i + 2) % f.length; return [f[i], f[i + 1], f[j], f[j + 1]]; });
}
