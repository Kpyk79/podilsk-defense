// Road overpasses over the railway. OSM tags only the deck (bridge=yes). The approaches are earth
// embankments added to the ground height (heightAt), so every road, junction and house near them follows;
// the deck itself is a structure: things on roads add bridgeLift() over it.
import { heightAt, setGroundExtra } from './height.js';

export const DECK_HEIGHT = 7.5; // clearance over the rails
export const RAMP = 80;
const SIDE = 4; // beyond the carriageway edge: sidewalks and railings
export const SKIRT = 30; // side slope of the embankments
export const STAIRS = 14; // footbridge flights, running on along the deck
const ZONE = 12; // footways this close to a footbridge are rerouted over its stairs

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
    const reach = b.foot ? STAIRS : 0; // footbridge stairs carry walkers too
    if (t < -reach || t > b.len + reach || Math.abs(px * b.uz - pz * b.ux) > b.half) continue;
    if ((dx || dz) && Math.abs(dx * b.ux + dz * b.uz) < 0.7 * Math.hypot(dx, dz)) continue;
    if (t < 0 || t > b.len) return stairTop(b, t) - heightAt(x, z);
    return deckTop(b, t) - heightAt(x, z);
  }
  return 0;
}

/** Level on a footbridge flight at distance t along the bridge (t < 0 or t > len): straight from the deck to the ground. */
export function stairTop(b, t) {
  const end = t < 0 ? 0 : b.len, u = Math.min(1, Math.abs(t - end) / STAIRS);
  const top = deckTop(b, end), foot = heightAt(b.ax + b.ux * (end + Math.sign(t - end) * STAIRS), b.az + b.uz * (end + Math.sign(t - end) * STAIRS));
  return top + (foot - top) * u;
}

/**
 * Footways near a footbridge cut out and replaced by one walk up the stairs, over the deck and down: the OSM
 * ways there (deck, steps) rarely line up with the drawn flights. The new way has kind 'stairs': walked, not drawn.
 */
export function footbridgeRoads(roads) {
  const foot = list.filter((b) => b.foot);
  if (!foot.length) return roads;
  let out = roads;
  for (const b of foot) {
    const t0 = -STAIRS - 2, t1 = b.len + STAIRS + 2;
    const P = (t) => [b.ax + b.ux * t, b.az + b.uz * t].map((v) => Math.round(v * 10) / 10);
    const ends = [P(t0), P(t1)];
    const next = [];
    for (const r of out) {
      if (r[0] !== 'footway') { next.push(r); continue; }
      for (const piece of clipOutside(r[2], b, t0, t1)) {
        // a piece that stops at the zone walks on to the nearer end of the bridge way
        const join = (x, z) => ends.reduce((a, e) => (Math.hypot(e[0] - x, e[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? e : a));
        const f = [...piece.flat];
        if (piece.cutStart) f.unshift(...join(f[0], f[1]));
        if (piece.cutEnd) f.push(...join(f.at(-2), f.at(-1)));
        if (f.length >= 4) next.push([r[0], r[1], f, ...r.slice(3)]);
      }
    }
    next.push(['stairs', b.width, [...P(t0), ...P(-STAIRS), ...P(0), ...P(b.len), ...P(b.len + STAIRS), ...P(t1)]]);
    out = next;
  }
  return out;
}

/** Parts of polyline flat outside bridge b's zone (t0..t1 along it, ZONE across), each noting where it was cut. */
function clipOutside(flat, b, t0, t1) {
  const loc = (i) => { const px = flat[i] - b.ax, pz = flat[i + 1] - b.az; return [px * b.ux + pz * b.uz, px * b.uz - pz * b.ux]; };
  const inside = ([t, o]) => t > t0 && t < t1 && Math.abs(o) < ZONE;
  const pieces = [];
  let cur = null;
  for (let i = 0; i < flat.length; i += 2) {
    const a = loc(i), inA = inside(a);
    if (i > 0) {
      const p = loc(i - 2), inP = inside(p);
      if (inP !== inA) { // boundary crossing: find it by bisection (segments are short)
        let lo = 0, hi = 1;
        for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; (inside([p[0] + (a[0] - p[0]) * m, p[1] + (a[1] - p[1]) * m]) === inP ? (lo = m) : (hi = m)); }
        const x = flat[i - 2] + (flat[i] - flat[i - 2]) * hi, z = flat[i - 1] + (flat[i + 1] - flat[i - 1]) * hi;
        if (inP) cur = { flat: [x, z], cutStart: true, cutEnd: false };
        else { cur.flat.push(x, z); cur.cutEnd = true; pieces.push(cur); cur = null; }
      } else if (!inA && !inP && segmentHits(p, a, t0, t1)) { // passes straight through the zone between two vertices
        cur.cutEnd = true; pieces.push(cur); cur = null; // shortcut: the far side is rejoined at its own vertex
        cur = { flat: [], cutStart: true, cutEnd: false };
      }
    }
    if (!inA) { if (!cur) cur = { flat: [], cutStart: false, cutEnd: false }; cur.flat.push(flat[i], flat[i + 1]); }
  }
  if (cur && cur.flat.length) pieces.push(cur);
  return pieces.filter((x) => x.flat.length >= 2);
}

/** Does the segment p→a (in bridge coordinates) cross the zone's middle line? */
function segmentHits(p, a, t0, t1) {
  if ((p[1] > 0) === (a[1] > 0)) return false;
  const m = p[1] / (p[1] - a[1]), t = p[0] + (a[0] - p[0]) * m;
  return t > t0 && t < t1;
}

/** Road level on bridge b at distance t along it. */
export const deckTop = (b, t) => b.g0 + ((b.g1 - b.g0) * t) / b.len + DECK_HEIGHT;

/** Ground height for something on a road, including bridge decks. */
export const roadHeight = (x, z, dx = 0, dz = 0) => heightAt(x, z) + bridgeLift(x, z, dx, dz);
