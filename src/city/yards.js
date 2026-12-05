// Where the empty land around buildings gets used: a parking lot and a playground beside apartment blocks, benches
// along the entrance side, a bin site by the lot, a clothes-drying frame, a row of tin garages behind some blocks,
// and around each private house a fenced plot (yard in front, vegetable garden behind, away from the street).
// Pure layout: rectangles { cx, cz, ux, uz, a, b } (half sizes a along u, b across), drawn by yardModels.js.
import { pointInPolygon } from '../lib/geo.js';
import { orientedBox } from './stadiums.js';
import { PLAZA } from './stationSquare.js';

const CELL = 40;
const STALL = 2.7, LOT_DEPTH = 5.5, PLAY = 6; // parking stall width, lot depth, half size of a playground

export const corners = (r) => {
  const vx = -r.uz, vz = r.ux;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([p, q]) => [r.cx + r.ux * r.a * p + vx * r.b * q, r.cz + r.uz * r.a * p + vz * r.b * q]);
};

export function inRect(r, x, z) {
  const dx = x - r.cx, dz = z - r.cz;
  return Math.abs(dx * r.ux + dz * r.uz) <= r.a && Math.abs(-dx * r.uz + dz * r.ux) <= r.b;
}

/** Separating-axis test for two oriented rectangles (touching edges don't count). */
export function rectsOverlap(p, q) {
  const cp = corners(p), cq = corners(q);
  for (const r of [p, q]) {
    for (const [ax, az] of [[r.ux, r.uz], [-r.uz, r.ux]]) {
      const span = (c) => {
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < 8; i += 2) { const d = c[i] * ax + c[i + 1] * az; lo = Math.min(lo, d); hi = Math.max(hi, d); }
        return [lo, hi];
      };
      const [a0, a1] = span(cp), [b0, b1] = span(cq);
      if (a1 <= b0 + 0.01 || b1 <= a0 + 0.01) return false;
    }
  }
  return true;
}

/** Rectangle in a building's frame: origin o, axis f (unit), s = f turned left; f in [f0, f1], s in [s0, s1]. */
export function frameRect(ox, oz, fx, fz, f0, f1, s0, s1) {
  const cf = (f0 + f1) / 2, cs = (s0 + s1) / 2;
  return { cx: ox + fx * cf - fz * cs, cz: oz + fz * cf + fx * cs, ux: fx, uz: fz, a: (f1 - f0) / 2, b: (s1 - s0) / 2 };
}

/**
 * city: { buildings, near(x, z, r) }; onRoad(x, z) / onRail(x, z): depth into the ribbon (> 0 = on it);
 * onDrive: the same for streets cars use (driveways lead to them).
 * Returns { lots: [{ rect, stalls, drive: rect | null }], playgrounds: [rect], plots: [{ rect, garden: rect | null }] }.
 */
export function layoutYards(city, onRoad, onRail, onDrive = onRoad) {
  const placed = new Map(); // cell → rects already used
  const cellOf = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  const nearPlaced = (r) => {
    const out = [], R = Math.max(r.a, r.b) + 30;
    for (let ix = Math.floor((r.cx - R) / CELL); ix <= Math.floor((r.cx + R) / CELL); ix++)
      for (let iz = Math.floor((r.cz - R) / CELL); iz <= Math.floor((r.cz + R) / CELL); iz++) out.push(...(placed.get(`${ix},${iz}`) ?? []));
    return out;
  };
  const take = (r) => { const k = cellOf(r.cx, r.cz); if (!placed.has(k)) placed.set(k, []); placed.get(k).push(r); return r; };
  const c = (r) => corners(r);

  /** Free land: no road, track, other building or used rectangle inside (own building `self` allowed). */
  function clear(r, self) {
    const cs = c(r);
    // perimeter samples every ~3 m against roads and tracks
    for (let i = 0; i < 8; i += 2) {
      const ax = cs[i], az = cs[i + 1], bx = cs[(i + 2) % 8], bz = cs[(i + 3) % 8];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
      for (let k = 0; k < n; k++) {
        const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
        if (onRoad(x, z) > -0.5 || onRail(x, z) > -1) return false;
      }
    }
    if (onRoad(r.cx, r.cz) > -0.5) return false;
    // the station square is paved and laid out by stationSquare.js: no garages or bins on it
    if (pointInPolygon(r.cx, r.cz, PLAZA) || [0, 2, 4, 6].some((i) => pointInPolygon(cs[i], cs[i + 1], PLAZA))) return false;
    for (const o of city.near(r.cx, r.cz, Math.max(r.a, r.b) + 20)) {
      if (o === self) continue;
      for (let i = 0; i < o.flat.length; i += 2) if (inRect(r, o.flat[i], o.flat[i + 1])) return false;
      for (let i = 0; i < 8; i += 2) if (pointInPolygon(cs[i], cs[i + 1], o.flat)) return false;
      if (pointInPolygon(r.cx, r.cz, o.flat)) return false;
    }
    if (self) for (let i = 0; i < 8; i += 2) if (pointInPolygon(cs[i], cs[i + 1], self.flat)) return false;
    return !nearPlaced(r).some((q) => rectsOverlap(r, q));
  }

  /** Shortest straight 4 m driveway from a lot edge (not the one facing its block) to a street, or null. */
  function driveway(r) {
    const vx = -r.uz, vz = r.ux;
    let best = null;
    for (const [nx, nz, ex, ez] of [[r.ux, r.uz, r.cx + r.ux * r.a, r.cz + r.uz * r.a], [vx, vz, r.cx + vx * r.b, r.cz + vz * r.b], [-vx, -vz, r.cx - vx * r.b, r.cz - vz * r.b]]) {
      for (let d = 1; d <= 60 && (!best || d < best.d); d++) {
        const x = ex + nx * d, z = ez + nz * d;
        if (city.near(x, z, 10).some((o) => pointInPolygon(x, z, o.flat)) || onRail(x, z) > -1) break;
        if (onDrive(x, z) > 0.5) { best = { d, ex, ez, nx, nz }; break; }
      }
    }
    return best && frameRect(best.ex, best.ez, best.nx, best.nz, -0.5, best.d + 0.5, -2, 2);
  }

  const lots = [], playgrounds = [], plots = [], benches = [], bins = [], dryers = [], garages = [];
  const apts = city.buildings.filter((b) => b.isApt && !b.stall);
  for (const b of apts) {
    const o = orientedBox(b.flat);
    if (o.a < 7) continue;
    const vx = -o.uz, vz = o.ux;
    let lotSide = 0, lotHalf = 0;
    // parking along a long side, 2.5 m off the wall (a footpath)
    lot: for (const s of [1, -1]) {
      for (const k of [0.85, 0.6, 0.4]) {
        const half = Math.min(o.a * k, 30);
        if (half < STALL * 1.5) continue;
        const r = frameRect(o.cx, o.cz, vx * s, vz * s, o.b + 2.5, o.b + 2.5 + LOT_DEPTH, -half, half);
        if (!clear(r, b)) continue;
        const drive = driveway(r);
        if (drive) take(drive);
        lots.push({ rect: take(r), stalls: Math.floor((2 * half) / STALL), drive });
        lotSide = s; lotHalf = half;
        break lot;
      }
    }
    const yard = -lotSide || 1; // entrances face the yard, away from the parking
    const fit = (fx, fz, f0, f1, s0, s1, along = 0) => {
      const r = frameRect(o.cx + o.ux * along, o.cz + o.uz * along, fx, fz, f0, f1, s0, s1);
      return clear(r, b) ? take(r) : null;
    };
    // benches by the entrances, every 12 m along the yard side, backs to the wall
    for (let t = -o.a + 4; t <= o.a - 4; t += 12) { const r = fit(vx * yard, vz * yard, o.b + 1, o.b + 1.8, -1, 1, t); if (r) benches.push(r); }
    // bin site just past the end of the parking
    if (lotSide) for (const e of [1, -1]) { const r = fit(vx * lotSide, vz * lotSide, o.b + 2.5, o.b + 4.5, -2.2, 2.2, e * (lotHalf + 3.5)); if (r) { bins.push(r); break; } }
    // a playground for every other block (bigger blocks always): in the yard, clear of the walls
    if (!(b.id % 2 && o.a * o.b < 300)) {
      play: for (const s of [-1, 1]) {
        for (const along of [0, -o.a / 2, o.a / 2]) {
          for (const off of [5, 9]) {
            const f0 = o.b + off;
            const r = frameRect(o.cx + o.ux * along, o.cz + o.uz * along, vx * s, vz * s, f0, f0 + 2 * PLAY, -PLAY, PLAY);
            if (clear(r, b)) { playgrounds.push(take(r)); break play; }
          }
        }
      }
    }
    // clothes-drying frame out in the yard
    dry: for (const f0 of [8, 14, 22]) for (const t of [o.a / 2, -o.a / 2, 0]) { const r = fit(vx * yard, vz * yard, o.b + f0, o.b + f0 + 1, -3.5, 3.5, t); if (r) { dryers.push(r); break dry; } }
    // a row of tin garages behind every third block, doors towards the block
    if (b.id % 3 === 0) {
      gar: for (const s of [yard, -yard]) for (const f0 of [20, 28, 36]) for (let n = 6; n >= 3; n--) {
        const r = fit(vx * s, vz * s, o.b + f0, o.b + f0 + 6, -n * 1.6, n * 1.6);
        if (r) { garages.push({ rect: r, n }); break gar; }
      }
    }
  }

  // private houses: fenced plot, the house near the street-side fence, the garden at the back
  for (const b of city.buildings) {
    if (b.isApt || b.stall || !b.ranges.length) continue; // landmarks drawn by their own model have no ranges
    const o = orientedBox(b.flat);
    if (o.a > 14) continue;
    const axes = [[o.ux, o.uz, o.a, o.b], [-o.ux, -o.uz, o.a, o.b], [-o.uz, o.ux, o.b, o.a], [o.uz, -o.ux, o.b, o.a]];
    // front: the side facing the nearest road
    let front = axes[0], best = -Infinity;
    for (const ax of axes) {
      const d = onRoad(o.cx + ax[0] * (ax[2] + 5), o.cz + ax[1] * (ax[2] + 5));
      if (d > best) { best = d; front = ax; }
    }
    const [fx, fz, hf, hs] = front;
    for (const [G, m, fd] of [[14, 3, 3], [10, 3, 2], [10, 1.5, 1.5], [6, 1.5, 1], [6, 0.8, 0.8], [0, 0.8, 0.8]]) { // shrink until it fits
      const r = frameRect(o.cx, o.cz, fx, fz, -(hf + 3 + G), hf + fd, -(hs + m), hs + m);
      if (!clear(r, b)) continue;
      const garden = G >= 6 ? frameRect(o.cx, o.cz, fx, fz, -(hf + 2.5 + G), -(hf + 2.5), -(hs + m - 0.8), hs + m - 0.8) : null;
      plots.push({ rect: take(r), garden });
      break;
    }
  }
  return { lots, playgrounds, plots, benches, bins, dryers, garages };
}

/**
 * Way out of a stall: [[x, z], …] from the stall to the street end of the driveway.
 * car: { x, z, lot: rect, drive: rect, s }; rects as in yards.js (lot: u away from the block, v along the row).
 */
export function exitPath({ x, z, lot, drive, s }) {
  const vx = -lot.uz, vz = lot.ux;
  const P = (f, t) => [lot.cx + lot.ux * f + vx * t, lot.cz + lot.uz * f + vz * t];
  const lane = lot.a + 3; // in front of the row, on the far side from the block
  const pts = [[x, z], P(lane, s)];
  const along = drive.ux * lot.ux + drive.uz * lot.uz; // 1: driveway leaves the far side, else from an end
  if (along > 0.7) pts.push(P(lane, 0));
  else {
    const end = Math.sign(drive.ux * vx + drive.uz * vz) * lot.b;
    pts.push(P(lane, end + Math.sign(end) * 2.5));
  }
  pts.push([drive.cx + drive.ux * drive.a, drive.cz + drive.uz * drive.a]); // street end
  return pts;
}
