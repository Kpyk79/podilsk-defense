// The market (landuse=retail) is drawn as rows of small kiosks instead of its OSM/Microsoft footprints:
// each footprint is filled with back-to-back kiosk rows along its long side, with an aisle after every two rows.
import { pointInPolygon } from '../lib/geo.js';
import { orientedBox } from './stadiums.js';

const PITCH = 3.2, ROW = 3.2, AISLE_EVERY = 3; // every third row is left empty as a walkway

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
