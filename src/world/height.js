// Ground height lookup (metres above the town-centre level). Flat until a height grid is loaded.
let grid = null; // { x0, z0, step, nx, nz, h: Float32Array }

export function setHeightGrid(g) { grid = g; }

/** Bilinear ground height at (x, z). */
export function heightAt(x, z) {
  if (!grid) return 0;
  const fx = Math.min(grid.nx - 1.001, Math.max(0, (x - grid.x0) / grid.step));
  const fz = Math.min(grid.nz - 1.001, Math.max(0, (z - grid.z0) / grid.step));
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const i = iz * grid.nx + ix, h = grid.h;
  return (h[i] * (1 - tx) + h[i + 1] * tx) * (1 - tz) + (h[i + grid.nx] * (1 - tx) + h[i + grid.nx + 1] * tx) * tz;
}
