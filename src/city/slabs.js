// Soviet five-storey blocks ("khrushchevkas") often have no height or floor count in OSM, so the converter makes
// them one-storey. A long narrow residential slab among other blocks (known apartment buildings or more such
// slabs) is taken for one, unless it stands on farm or industrial land, where long sheds look the same.
import { polygonArea, centroid, pointInPolygon } from '../lib/geo.js';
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

const lowSlab = ([h, type, flat]) => h < 9 && TYPES.has(type) && isSlab(flat);

/** data.buildings rows [h, type, flat] with low slabs among blocks raised to five storeys.
 * zones: farm / industrial land polygons (flat) where slabs are left as they are. */
export function raiseSlabs(rows, zones = []) {
  const slab = rows.map(lowSlab);
  const blocks = rows.flatMap((row, i) => (slab[i] || row[1] === 'apartments' || (row[0] >= 12 && row[1] !== 'industrial') ? [[i, ...centroid(row[2])]] : []));
  return rows.map((row, i) => {
    if (!slab[i]) return row;
    const [x, z] = centroid(row[2]);
    if (zones.some((f) => pointInPolygon(x, z, f))) return row;
    let n = 0;
    for (const [j, bx, bz] of blocks) if (j !== i && Math.hypot(bx - x, bz - z) < NEAR && ++n >= MIN_NEIGHBOURS) return [FIVE_STOREYS, row[1], row[2]];
    return row;
  });
}
