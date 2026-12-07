// Soviet five-storey blocks ("khrushchevkas") often have no height or floor count in OSM, so the converter makes
// them one-storey. A long narrow residential slab standing among known apartment blocks is taken for one.
import { polygonArea, centroid } from '../lib/geo.js';
import { orientedBox } from './stadiums.js';

const TYPES = new Set(['yes', 'residential', 'apartments']); // not 'house': Microsoft footprints with guessed heights
export const FIVE_STOREYS = 16.5; // 5 × 3.1 m + 1 m, as tools/osm2city.mjs counts levels
const NEAR = 200, MIN_NEIGHBOURS = 3;

/** True for the footprint of a panel block: at least 35 m long, 9–16 m deep, close to a rectangle. */
export function isSlab(flat) {
  const o = orientedBox(flat);
  const len = 2 * o.a, wid = 2 * o.b;
  return len >= 35 && wid >= 9 && wid <= 16 && polygonArea(flat) / (len * wid) > 0.8;
}

/** data.buildings rows [h, type, flat] with low slabs among apartment blocks raised to five storeys. */
export function raiseSlabs(rows) {
  const apts = rows.filter(([h, t]) => t === 'apartments' || (h >= 12 && t !== 'industrial')).map(([, , f]) => centroid(f));
  return rows.map((row) => {
    const [h, type, flat] = row;
    if (h >= 9 || !TYPES.has(type) || !isSlab(flat)) return row;
    const [x, z] = centroid(flat);
    let n = 0;
    for (const [ax, az] of apts) if (Math.hypot(ax - x, az - z) < NEAR && ++n >= MIN_NEIGHBOURS) return [FIVE_STOREYS, type, flat];
    return row;
  });
}
