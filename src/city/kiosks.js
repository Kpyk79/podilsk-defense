// The market (landuse=retail) after the aerial photo: long footprints are barrel-vaulted sheet-metal hangars,
// everything else is filled with rows of small kiosks (back-to-back rows along the long side, an aisle after
// every two rows).
import * as THREE from 'three';
import { pointInPolygon, polygonArea } from '../lib/geo.js';
import { orientedBox } from './stadiums.js';

const PITCH = 3.2, ROW = 3.2, AISLE_EVERY = 3; // every third row is left empty as a walkway
const VAULT = 15; // widest single vault; wider hangars get several side by side

/** A hangar if the footprint is a long, filled rectangle: its oriented box, else null. */
export function hangarBox(flat) {
  const o = orientedBox(flat);
  const fill = polygonArea(flat) / (4 * o.a * o.b);
  return o.a >= 20 && o.a / o.b >= 2.2 && fill >= 0.8 ? o : null;
}

/** Kiosks inside footprint `flat`: [{ flat: 4 corners, h }]; small footprints get one kiosk. rnd: () => 0..1 */
export function kiosks(flat, rnd) {
  const o = orientedBox(flat);
  const vx = -o.uz, vz = o.ux;
  const box = (cu, cv, a, b, h) => ({
    h,
    flat: [[-a, -b], [a, -b], [a, b], [-a, b]].flatMap(([u, v]) => [o.cx + o.ux * (cu + u) + vx * (cv + v), o.cz + o.uz * (cu + u) + vz * (cv + v)]),
  });
  const out = [];
  const nu = Math.floor((2 * o.a) / PITCH), nv = Math.floor((2 * o.b) / ROW);
  for (let r = 0; r < nv; r++) {
    if (r % AISLE_EVERY === AISLE_EVERY - 1) continue;
    const cv = -o.b + ROW * (r + 0.5) + (o.b * 2 - nv * ROW) / 2;
    for (let c = 0; c < nu; c++) {
      const cu = -o.a + PITCH * (c + 0.5) + (o.a * 2 - nu * PITCH) / 2;
      const x = o.cx + o.ux * cu + vx * cv, z = o.cz + o.uz * cu + vz * cv;
      if (!pointInPolygon(x, z, flat)) continue;
      out.push(box(cu, cv, PITCH / 2 - 0.15 - rnd() * 0.3, ROW / 2 - 0.15, 2.4 + rnd() * 1));
    }
  }
  if (!out.length) out.push(box(0, 0, Math.min(o.a, 1.6), Math.min(o.b, 1.4), 2.4 + rnd() * 0.8));
  return out;
}

/**
 * Barrel-vaulted hangar(s) over oriented box o into bucket (Bucket.tri). Walls at y = 0 start on the ground.
 * Texture: u along the hangar (2 m per tile, the ribs), v along the arc. Returns the ridge height.
 */
export function barrelHangar(bucket, o, roofColor, wallColor, wallH = 3.2) {
  const n = Math.ceil((2 * o.b) / VAULT), half = o.b / n, rise = Math.min(half * 0.75, 6), SEG = 10;
  const vx = -o.uz, vz = o.ux;
  const P = (u, v, y) => new THREE.Vector3(o.cx + o.ux * u + vx * v, y, o.cz + o.uz * u + vz * v);
  const along = new THREE.Vector3(o.ux, 0, o.uz), side = new THREE.Vector3(vx, 0, vz);
  const tu = (u) => (u + o.a) / 2;
  for (let k = 0; k < n; k++) {
    const c = -o.b + half * (2 * k + 1); // vault centre line
    const prof = Array.from({ length: SEG + 1 }, (_, i) => {
      const t = i / SEG;
      return [c - half + 2 * half * t, wallH + rise * Math.sin(Math.PI * t)];
    });
    let arc = 0;
    for (let i = 0; i < SEG; i++) {
      const [v0, y0] = prof[i], [v1, y1] = prof[i + 1];
      const len = Math.hypot(v1 - v0, y1 - y0);
      const ref = new THREE.Vector3(0, 1, 0).addScaledVector(side, (v0 + v1) / 2 - c);
      const A = P(-o.a, v0, y0), B = P(o.a, v0, y0), C = P(o.a, v1, y1), D = P(-o.a, v1, y1);
      const ta = arc / 4, tb = (arc + len) / 4;
      bucket.tri(A, B, C, [tu(-o.a), ta], [tu(o.a), ta], [tu(o.a), tb], roofColor, ref);
      bucket.tri(A, C, D, [tu(-o.a), ta], [tu(o.a), tb], [tu(-o.a), tb], roofColor, ref);
      arc += len;
    }
    // gable ends: a fan from the floor centre up to the arch
    for (const s of [-1, 1]) {
      const ref = along.clone().multiplyScalar(s), u = s * o.a, mid = P(u, c, 0);
      const pts = [[c - half, 0], ...prof, [c + half, 0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [v0, y0] = pts[i], [v1, y1] = pts[i + 1];
        bucket.tri(mid, P(u, v0, y0), P(u, v1, y1), [c / 2, 0], [v0 / 2, y0 / 4], [v1 / 2, y1 / 4], wallColor, ref);
      }
    }
  }
  // long side walls up to the eaves
  for (const s of [-1, 1]) {
    const v = s * o.b, ref = side.clone().multiplyScalar(s);
    const A = P(-o.a, v, 0), B = P(o.a, v, 0), C = P(o.a, v, wallH), D = P(-o.a, v, wallH);
    bucket.tri(A, B, C, [tu(-o.a), 0], [tu(o.a), 0], [tu(o.a), wallH / 4], wallColor, ref);
    bucket.tri(A, C, D, [tu(-o.a), 0], [tu(o.a), wallH / 4], [tu(-o.a), wallH / 4], wallColor, ref);
  }
  return wallH + rise;
}
