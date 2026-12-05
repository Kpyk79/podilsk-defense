// Road overpasses over the railway. OSM tags only the deck (bridge=yes); the approach ramps are the
// neighbouring road pieces, so the lift is defined along the deck's axis extended by a ramp each way.
// Everything that drives or walks on roads adds bridgeLift() to the ground height.
import { heightAt } from './height.js';

export const DECK_HEIGHT = 7.5; // clearance over the rails
export const RAMP = 80;
const SIDE = 4; // beyond the carriageway edge: sidewalks and railings

let list = [];

function crosses(ax, az, bx, bz, cx, cz, dx, dz) {
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d;
  const u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/** bridges: [[width, flat]] from city.json; only the ones spanning a railway are raised. */
export function setBridges(bridges = [], rails = []) {
  list = [];
  for (const [width, flat] of bridges) {
    const ax = flat[0], az = flat[1], bx = flat.at(-2), bz = flat.at(-1);
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 5) continue;
    const overRail = rails.some((r) => {
      for (let i = 2; i < r.length; i += 2) if (crosses(ax, az, bx, bz, r[i - 2], r[i - 1], r[i], r[i + 1])) return true;
      return false;
    });
    if (!overRail) continue;
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    const half = width / 2 + SIDE;
    const pad = RAMP + half;
    list.push({ ax, az, ux, uz, len, half, width, minX: Math.min(ax, bx) - pad, maxX: Math.max(ax, bx) + pad, minZ: Math.min(az, bz) - pad, maxZ: Math.max(az, bz) + pad });
  }
  return list;
}

export const bridges = () => list;

/** Lift profile along a bridge: 0 → deck height over the ramp, flat over the deck. */
export function profile(t, len) {
  const k = t < 0 ? 1 + t / RAMP : t > len ? 1 - (t - len) / RAMP : 1;
  const c = Math.max(0, Math.min(1, k));
  return DECK_HEIGHT * c * c * (3 - 2 * c);
}

/**
 * How far a road point (x, z) is raised by an overpass. With a travel direction (dx, dz) only roads running
 * along the bridge are lifted, so a street passing underneath stays on the ground.
 */
export function bridgeLift(x, z, dx = 0, dz = 0) {
  for (const b of list) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
    const px = x - b.ax, pz = z - b.az;
    const t = px * b.ux + pz * b.uz;
    if (Math.abs(px * b.uz - pz * b.ux) > b.half) continue;
    if ((dx || dz) && Math.abs(dx * b.ux + dz * b.uz) < 0.7 * Math.hypot(dx, dz)) continue;
    const h = profile(t, b.len);
    if (h > 0) return h;
  }
  return 0;
}

/** Ground height for something on a road, including overpass decks. */
export const roadHeight = (x, z, dx = 0, dz = 0) => heightAt(x, z) + bridgeLift(x, z, dx, dz);
