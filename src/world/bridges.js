// Road overpasses over the railway. OSM tags only the deck (bridge=yes). The approaches are earth
// embankments added to the ground height (heightAt), so every road, junction and house near them follows;
// the deck itself is a structure: things on roads add bridgeLift() over it.
import { heightAt, setGroundExtra } from './height.js';

export const DECK_HEIGHT = 7.5; // clearance over the rails
export const RAMP = 80;
const SIDE = 4; // beyond the carriageway edge: sidewalks and railings
export const SKIRT = 30; // side slope of the embankments

let list = [];

function crosses(ax, az, bx, bz, cx, cz, dx, dz) {
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d;
  const u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/** bridges: [[width, flat, foot?]] from city.json; only the ones spanning a railway are raised. Footbridges have stairs, not ramps. */
export function setBridges(bridges = [], rails = []) {
  list = [];
  for (const [width, flat, foot] of bridges) {
    const ax = flat[0], az = flat[1], bx = flat.at(-2), bz = flat.at(-1);
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 5) continue;
    const overRail = rails.some((r) => {
      for (let i = 2; i < r.length; i += 2) if (crosses(ax, az, bx, bz, r[i - 2], r[i - 1], r[i], r[i + 1])) return true;
      return false;
    });
    if (!overRail) continue;
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    const half = width / 2 + (foot ? 0.6 : SIDE);
    const pad = RAMP + half;
    // the deck runs straight between the ground heights at its ends, whatever dips beneath it
    list.push({ ax, az, ux, uz, len, half, width, foot: !!foot, g0: heightAt(ax, az), g1: heightAt(bx, bz), minX: Math.min(ax, bx) - pad, maxX: Math.max(ax, bx) + pad, minZ: Math.min(az, bz) - pad, maxZ: Math.max(az, bz) + pad });
  }
  setGroundExtra(list.some((b) => !b.foot) ? embankment : null);
  return list;
}

export const bridges = () => list;

/** Lift profile along a bridge: 0 → deck height over the ramp, flat over the deck. */
export function profile(t, len) {
  const k = t < 0 ? 1 + t / RAMP : t > len ? 1 - (t - len) / RAMP : 1;
  const c = Math.max(0, Math.min(1, k));
  return DECK_HEIGHT * c * c * (3 - 2 * c);
}

const smooth = (c) => c * c * (3 - 2 * c);
/**
 * Earth ramps leading up to each deck: full height under the carriageway, sloping away on the sides, so
 * junctions and side streets near a bridge climb with the ground instead of being cut by walls.
 * Zero under the deck itself, where the tracks run.
 */
export function embankment(x, z) {
  let best = 0;
  for (const b of list) {
    if (b.foot) continue;
    if (x < b.minX - SKIRT || x > b.maxX + SKIRT || z < b.minZ - SKIRT || z > b.maxZ + SKIRT) continue;
    const px = x - b.ax, pz = z - b.az;
    const t = px * b.ux + pz * b.uz;
    if (t >= 0 && t <= b.len) continue;
    const off = Math.abs(px * b.uz - pz * b.ux);
    const side = off <= b.half ? 1 : smooth(Math.max(0, 1 - (off - b.half) / SKIRT));
    best = Math.max(best, profile(t, b.len) * side);
  }
  return best;
}

/**
 * How far a road point (x, z) is raised by a bridge deck (the ramps are ground: see embankment). With a
 * travel direction (dx, dz) only roads running along the bridge are lifted, so a street passing under stays down.
 */
export function bridgeLift(x, z, dx = 0, dz = 0) {
  for (const b of list) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
    const px = x - b.ax, pz = z - b.az;
    const t = px * b.ux + pz * b.uz;
    if (t < 0 || t > b.len || Math.abs(px * b.uz - pz * b.ux) > b.half) continue;
    if ((dx || dz) && Math.abs(dx * b.ux + dz * b.uz) < 0.7 * Math.hypot(dx, dz)) continue;
    return deckTop(b, t) - heightAt(x, z);
  }
  return 0;
}

/** Road level on bridge b at distance t along it. */
export const deckTop = (b, t) => b.g0 + ((b.g1 - b.g0) * t) / b.len + DECK_HEIGHT;

/** Ground height for something on a road, including bridge decks. */
export const roadHeight = (x, z, dx = 0, dz = 0) => heightAt(x, z) + bridgeLift(x, z, dx, dz);
