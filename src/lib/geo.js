// Pure geometry / math helpers (no three.js), covered by tests in geo.test.js.
// Polygons and polylines are flat arrays: [x0, z0, x1, z1, ...].

export function pointInPolygon(x, z, flat) {
  let inside = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const xi = flat[i], zi = flat[i + 1], xj = flat[j], zj = flat[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function polygonArea(flat) {
  let a = 0;
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length;
    a += flat[i] * flat[j + 1] - flat[j] * flat[i + 1];
  }
  return Math.abs(a) / 2;
}

export function bbox(flat) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < flat.length; i += 2) {
    minX = Math.min(minX, flat[i]); maxX = Math.max(maxX, flat[i]);
    minZ = Math.min(minZ, flat[i + 1]); maxZ = Math.max(maxZ, flat[i + 1]);
  }
  return { minX, minZ, maxX, maxZ };
}

export function centroid(flat) {
  let x = 0, z = 0;
  const n = flat.length / 2;
  for (let i = 0; i < flat.length; i += 2) { x += flat[i]; z += flat[i + 1]; }
  return [x / n, z / n];
}

/**
 * Triangle-strip ribbon along a polyline, with mitred joints (clamped).
 * Returns { positions, uvs, indices }: u across the ribbon (0..1), v = distance along it in metres.
 */
export function ribbon(flat, width, y = 0) {
  const n = flat.length / 2;
  const positions = [], uvs = [], indices = [];
  if (n < 2) return { positions, uvs, indices };
  const half = width / 2;
  let dist = 0;
  for (let i = 0; i < n; i++) {
    const x = flat[i * 2], z = flat[i * 2 + 1];
    const prev = i > 0 ? [x - flat[i * 2 - 2], z - flat[i * 2 - 1]] : null;
    const next = i < n - 1 ? [flat[i * 2 + 2] - x, flat[i * 2 + 3] - z] : null;
    const norm = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
    const d0 = prev ? norm(prev) : norm(next);
    const d1 = next ? norm(next) : d0;
    let tx = d0[0] + d1[0], tz = d0[1] + d1[1];
    const tl = Math.hypot(tx, tz);
    if (tl < 1e-6) { tx = d0[0]; tz = d0[1]; } else { tx /= tl; tz /= tl; }
    // normal (left side) of the tangent, scaled by miter length (clamped to avoid spikes)
    const cos = Math.max(0.35, tx * d0[0] + tz * d0[1]);
    const nx = -tz * (half / cos), nz = tx * (half / cos);
    if (prev) dist += Math.hypot(prev[0], prev[1]);
    positions.push(x + nx, y, z + nz, x - nx, y, z - nz);
    uvs.push(0, dist, 1, dist);
    if (i < n - 1) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  return { positions, uvs, indices };
}

/**
 * Time for a projectile fired from `s` at `speed` to meet a target at `p` moving with `v`.
 * Vectors are [x, y, z]. Returns the smallest positive time, or null if unreachable.
 */
export function interceptTime(s, p, v, speed) {
  const dx = p[0] - s[0], dy = p[1] - s[1], dz = p[2] - s[2];
  const a = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] - speed * speed;
  const b = 2 * (dx * v[0] + dy * v[1] + dz * v[2]);
  const c = dx * dx + dy * dy + dz * dz;
  if (Math.abs(a) < 1e-9) return b < 0 ? -c / b : null;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const r = Math.sqrt(disc);
  const t1 = (-b - r) / (2 * a), t2 = (-b + r) / (2 * a);
  const t = Math.min(t1, t2) > 0 ? Math.min(t1, t2) : Math.max(t1, t2);
  return t > 0 ? t : null;
}

/** Squared distance from point c to segment a-b (all [x, y, z]). */
export function segmentPointDist2(a, b, c) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  const len2 = abx * abx + aby * aby + abz * abz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, (acx * abx + acy * aby + acz * abz) / len2)) : 0;
  const x = acx - abx * t, y = acy - aby * t, z = acz - abz * t;
  return x * x + y * y + z * z;
}

/** Deterministic PRNG so the city looks the same every load. */
export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Polyline shifted sideways by d (left of travel for d > 0), using the averaged normal at each joint. */
export function offsetLine(flat, d) {
  const n = flat.length / 2, out = new Array(flat.length);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let dx = flat[b * 2] - flat[a * 2], dz = flat[b * 2 + 1] - flat[a * 2 + 1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    out[i * 2] = flat[i * 2] - dz * d;
    out[i * 2 + 1] = flat[i * 2 + 1] + dx * d;
  }
  return out;
}
