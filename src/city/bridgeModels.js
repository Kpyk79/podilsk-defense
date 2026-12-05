// Overpasses: the concrete deck over the tracks (girders, underside, parapets, abutments, piers that avoid
// the rails) and the earth embankments of the ramps, drawn with the ground's own material.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { bridges, deckTop, RAMP, SKIRT, STAIRS } from '../world/bridges.js';

const GIRDER_ROAD = 1.4, PARAPET = 1.1, ROAD_Y = 0.35;

export function buildBridges(scene, rails, groundMaterial) {
  const list = bridges();
  if (!list.length) return null;
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const nearRail = (x, z) => rails.some((r) => {
    for (let i = 2; i < r.length; i += 2) {
      const ax = r[i - 2], az = r[i - 1], dx = r[i] - ax, dz = r[i + 1] - az, L = dx * dx + dz * dz;
      const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
      if (Math.hypot(x - ax - t * dx, z - az - t * dz) < 4) return true;
    }
    return false;
  });

  const mound = { pos: [], uv: [] };
  for (const b of list) {
    const nx = -b.uz, nz = b.ux; // left of the axis
    const at = (t, side) => {
      const x = b.ax + b.ux * t + nx * side, z = b.az + b.uz * t + nz * side;
      const g = heightAt(x, z);
      return { x, z, g, top: deckTop(b, t) + (b.foot ? 0 : ROAD_Y) }; // walkers step on a footbridge's own floor
    };
    const GIRDER = b.foot ? 0.7 : GIRDER_ROAD;
    { // the deck runs straight (deckTop is linear), so one piece per side covers the whole span
      const t = 0, t2 = b.len;
      for (const side of [-b.half, b.half]) { // girder and parapet on each edge of the deck
        const p = at(t, side), q = at(t2, side);
        quad([p.x, p.top - GIRDER, p.z], [q.x, q.top - GIRDER, q.z], [q.x, q.top, q.z], [p.x, p.top, p.z]);
        quad([p.x, p.top, p.z], [q.x, q.top, q.z], [q.x, q.top + PARAPET, q.z], [p.x, p.top + PARAPET, p.z]);
      }
      const l0 = at(t, -b.half), l1 = at(t2, -b.half), r0 = at(t, b.half), r1 = at(t2, b.half); // underside
      quad([l0.x, l0.top - GIRDER, l0.z], [r0.x, r0.top - GIRDER, r0.z], [r1.x, r1.top - GIRDER, r1.z], [l1.x, l1.top - GIRDER, l1.z]);
      if (b.foot) quad([l0.x, l0.top - 0.05, l0.z], [r0.x, r0.top - 0.05, r0.z], [r1.x, r1.top - 0.05, r1.z], [l1.x, l1.top - 0.05, l1.z]); // walkway (a path ribbon is narrower)
    }
    if (b.foot) { stairs(b, at, -1, quad); stairs(b, at, 1, quad); } else embankmentMesh(b, mound);
    // abutments at both ends and piers in between where no track runs
    const piers = b.foot ? [] : [0, b.len];
    for (let t = 18; t < b.len - 10; t += 18) piers.push(t);
    for (const t of piers) {
      const c = at(t, 0);
      if (t > 0 && t < b.len && nearRail(c.x, c.z)) continue;
      const w = t === 0 || t === b.len ? b.half : b.half * 0.7, d = t === 0 || t === b.len ? 1.5 : 0.8;
      const corner = (s, a) => at(t + a, s);
      const pts = [corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d)];
      const top = c.top - GIRDER;
      for (let i = 0; i < 4; i++) {
        const p = pts[i], q = pts[(i + 1) % 4];
        quad([p.x, Math.min(p.g, q.g) - 0.5, p.z], [q.x, Math.min(p.g, q.g) - 0.5, q.z], [q.x, top, q.z], [p.x, top, p.z]);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#a9a69c', roughness: 0.9, side: THREE.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);

  if (!mound.pos.length) return mesh;
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(mound.pos, 3));
  mg.setAttribute('uv', new THREE.Float32BufferAttribute(mound.uv, 2));
  mg.computeVertexNormals();
  const earth = groundMaterial.clone();
  Object.assign(earth, { polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -1 }); // wins where it meets the flat ground
  const ramps = new THREE.Mesh(mg, earth);
  ramps.receiveShadow = true;
  scene.add(ramps);
  return mesh;
}

/** Flight of steps from one end of footbridge b down to the ground, running on along its axis (dir -1: start, 1: end). */
function stairs(b, at, dir, quad) {
  const t0 = dir < 0 ? 0 : b.len, n = 24;
  const top = at(t0, 0).top, foot = at(t0 + dir * STAIRS, 0).g;
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const t = t0 + (dir * STAIRS * i) / n, y = top + ((foot - top) * i) / n;
    const l = at(t, -b.half), r = at(t, b.half);
    if (prev) { // riser down to this step's level, then its tread
      quad([prev.l.x, prev.y, prev.l.z], [prev.r.x, prev.y, prev.r.z], [prev.r.x, y, prev.r.z], [prev.l.x, y, prev.l.z]);
      quad([prev.l.x, y, prev.l.z], [prev.r.x, y, prev.r.z], [r.x, y, r.z], [l.x, y, l.z]);
      for (const [p, q] of [[prev.l, l], [prev.r, r]]) quad([p.x, y, p.z], [q.x, y, q.z], [q.x, y + 1, q.z], [p.x, prev.y + 1, p.z]); // handrail walls
    }
    prev = { l, r, y };
  }
  // posts under the landing
  const c = at(t0, 0);
  for (const s of [-b.half, b.half]) {
    const p = at(t0 - dir * 0.4, s), q = at(t0 + dir * 0.4, s);
    quad([p.x, c.g - 0.5, p.z], [q.x, c.g - 0.5, q.z], [q.x, top, q.z], [p.x, top, p.z]);
  }
}

/** Grid of triangles over both ramps of bridge b, following heightAt (which includes the embankment). */
function embankmentMesh(b, out) {
  const nx = -b.uz, nz = b.ux, W = b.half + SKIRT, S = 4;
  const P = (t, o) => {
    const x = b.ax + b.ux * t + nx * o, z = b.az + b.uz * t + nz * o;
    return [x, heightAt(x, z) - 0.02, z];
  };
  for (const [t0, t1] of [[-RAMP, -0.01], [b.len + 0.01, b.len + RAMP]]) {
    const nt = Math.ceil((t1 - t0) / S), no = Math.ceil((2 * W) / S);
    for (let i = 0; i < nt; i++) for (let j = 0; j < no; j++) {
      const ta = t0 + ((t1 - t0) * i) / nt, tb = t0 + ((t1 - t0) * (i + 1)) / nt;
      const oa = -W + (2 * W * j) / no, ob = -W + (2 * W * (j + 1)) / no;
      const a = P(ta, oa), b2 = P(tb, oa), c = P(tb, ob), d = P(ta, ob);
      for (const v of [a, b2, c, a, c, d]) { out.pos.push(...v); out.uv.push(v[0] / 36000 + 0.5, 0.5 - v[2] / 36000); }
    }
  }
}
