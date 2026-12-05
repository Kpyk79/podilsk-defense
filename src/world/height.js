// Ground height lookup (metres above the town-centre level). Flat until a height grid is loaded.
let grid = null; // { x0, z0, step, nx, nz, h: Float32Array }

export function setHeightGrid(g) { grid = g; }

/** Bilinear height from the elevation grid. */
export function rawHeightAt(x, z) {
  if (!grid) return 0;
  const fx = Math.min(grid.nx - 1.001, Math.max(0, (x - grid.x0) / grid.step));
  const fz = Math.min(grid.nz - 1.001, Math.max(0, (z - grid.z0) / grid.step));
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const i = iz * grid.nx + ix, h = grid.h;
  return (h[i] * (1 - tx) + h[i + 1] * tx) * (1 - tz) + (h[i + grid.nx] * (1 - tx) + h[i + grid.nx + 1] * tx) * tz;
}

// The ground is drawn as triangles on a coarser square grid (QUALITY.terrainStep). Between its vertices the
// drawn surface can sit metres above the elevation data in hollows, burying roads and cars. So everything that
// stands on the ground asks for the height of the drawn triangles instead.
let surf = null; // { x0, step, n, h: Float32Array } — vertex heights of the drawn fine ground

/** Must match the ground mesh: square cells of `step` from `-half`, split by the (i+1, j)–(i, j+1) diagonal. */
export function setSurfaceGrid(step, half = 4400) {
  if (!step) { surf = null; return; }
  const n = Math.floor((2 * half) / step) + 1 - ((2 * half) % step === 0 ? 1 : 0); // vertices strictly below +half
  const h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = rawHeightAt(-half + i * step, -half + j * step);
  surf = { x0: -half, step, n, h };
}

// earthworks laid over the relief (overpass embankments, world/bridges.js), drawn as their own mesh
let extra = null;
export function setGroundExtra(fn) { extra = fn; }

/** Ground height at (x, z) as drawn, including embankments. */
export function heightAt(x, z) {
  return extra ? baseHeightAt(x, z) + extra(x, z) : baseHeightAt(x, z);
}

/** The drawn relief alone. */
export function baseHeightAt(x, z) {
  if (!surf) return rawHeightAt(x, z);
  const fx = (x - surf.x0) / surf.step, fz = (z - surf.x0) / surf.step;
  const ix = Math.floor(fx), iz = Math.floor(fz);
  if (ix < 0 || iz < 0 || ix >= surf.n - 1 || iz >= surf.n - 1) return rawHeightAt(x, z); // horizon ring
  const tx = fx - ix, tz = fz - iz, k = iz * surf.n + ix, h = surf.h;
  const h00 = h[k], h10 = h[k + 1], h01 = h[k + surf.n], h11 = h[k + surf.n + 1];
  return tx + tz <= 1 ? h00 + tx * (h10 - h00) + tz * (h01 - h00) : h11 + (1 - tx) * (h01 - h11) + (1 - tz) * (h10 - h11);
}
