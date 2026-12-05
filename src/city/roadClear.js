// Drops buildings that stand on a carriageway (mostly ML-detected footprints that landed on a road).
import { ROAD_KINDS } from './roads.js';
import { polygonArea } from '../lib/geo.js';

const CELL = 40;

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L = dx * dx + dz * dz;
  const t = L > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L)) : 0;
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

/** Spatial index of road ribbons; returns depth(x, z): how far (m) the point is inside the nearest ribbon (> 0 = on it). */
export function roadDepth(roads, keep) {
  const grid = new Map();
  for (const [kind, width, flat] of roads) {
    if (!keep(kind)) continue;
    for (let i = 2; i < flat.length; i += 2) {
      const seg = [flat[i - 2], flat[i - 1], flat[i], flat[i + 1], width / 2];
      const pad = width / 2 + 2;
      for (let gx = Math.floor((Math.min(seg[0], seg[2]) - pad) / CELL); gx <= Math.floor((Math.max(seg[0], seg[2]) + pad) / CELL); gx++) {
        for (let gz = Math.floor((Math.min(seg[1], seg[3]) - pad) / CELL); gz <= Math.floor((Math.max(seg[1], seg[3]) + pad) / CELL); gz++) {
          const k = `${gx},${gz}`;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(seg);
        }
      }
    }
  }
  return (x, z) => {
    let best = -Infinity;
    for (const [ax, az, bx, bz, hw] of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      best = Math.max(best, hw - segDist(x, z, ax, az, bx, bz));
    }
    return best;
  };
}

/**
 * buildings: [[h, type, flat]], roads: [[kind, width, flat]], rails: [flat] → buildings not on a road or a track
 * (service lanes into yards are ignored; a track bed counts as 5 m wide).
 */
export function clearRoads(buildings, roads, rails = []) {
  const depth = roadDepth(roads, (kind) => ROAD_KINDS.car.has(kind) && kind !== 'service');
  const railDepth = roadDepth(rails.map((f) => ['rail', 5, f]), () => true);
  return buildings.filter(([, , flat]) => {
    for (let i = 0; i < flat.length; i += 2) if (railDepth(flat[i], flat[i + 1]) > 0) return false; // nothing may stand on the tracks
    const n0 = flat.length / 2;
    let mx = 0, mz = 0;
    for (let i = 0; i < flat.length; i += 2) { mx += flat[i] / n0; mz += flat[i + 1] / n0; }
    if (railDepth(mx, mz) > -1) return false;
    let cx = 0, cz = 0;
    const small = Math.abs(polygonArea(flat)) < 300; // big real buildings go only if the road runs through their middle
    for (let i = 0; i < flat.length; i += 2) {
      if (small && depth(flat[i], flat[i + 1]) > 0.6) return false; // a corner clearly on the asphalt
      cx += flat[i]; cz += flat[i + 1];
    }
    const n = flat.length / 2;
    return depth(cx / n, cz / n) <= -1;
  });
}
