// Concrete structure of the overpasses: girders and deck underside over the tracks, retaining walls along
// the ramps, parapets, abutments and piers (avoiding the rails).
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { bridges, profile, RAMP } from '../world/bridges.js';

const STEP = 4, GIRDER = 1.4, PARAPET = 1.1, ROAD_Y = 0.35;

export function buildBridges(scene, rails) {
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

  for (const b of list) {
    const nx = -b.uz, nz = b.ux; // left of the axis
    const at = (t, side) => {
      const x = b.ax + b.ux * t + nx * side, z = b.az + b.uz * t + nz * side;
      const g = heightAt(x, z);
      return { x, z, g, top: g + profile(t, b.len) + ROAD_Y };
    };
    for (let t = -RAMP; t < b.len + RAMP; t += STEP) {
      const t2 = Math.min(t + STEP, b.len + RAMP);
      if (profile(t, b.len) < 0.05 && profile(t2, b.len) < 0.05) continue;
      const deck = t >= 0 && t2 <= b.len;
      for (const side of [-b.half, b.half]) {
        const p = at(t, side), q = at(t2, side);
        // over the tracks a girder, along the ramps a wall down to the ground
        const lowP = deck ? p.top - GIRDER : Math.min(p.g, p.top - GIRDER), lowQ = deck ? q.top - GIRDER : Math.min(q.g, q.top - GIRDER);
        quad([p.x, lowP, p.z], [q.x, lowQ, q.z], [q.x, q.top, q.z], [p.x, p.top, p.z]);
        quad([p.x, p.top, p.z], [q.x, q.top, q.z], [q.x, q.top + PARAPET, q.z], [p.x, p.top + PARAPET, p.z]);
      }
      if (deck) { // underside of the deck
        const l0 = at(t, -b.half), l1 = at(t2, -b.half), r0 = at(t, b.half), r1 = at(t2, b.half);
        quad([l0.x, l0.top - GIRDER, l0.z], [r0.x, r0.top - GIRDER, r0.z], [r1.x, r1.top - GIRDER, r1.z], [l1.x, l1.top - GIRDER, l1.z]);
      }
    }
    // abutments at both ends and piers in between where no track runs
    const piers = [0, b.len];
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
  return mesh;
}
