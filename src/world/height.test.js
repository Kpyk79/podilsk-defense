import { describe, it, expect } from 'vitest';
import { setHeightGrid, setSurfaceGrid, heightAt, rawHeightAt } from './height.js';

describe('heightAt follows the drawn ground', () => {
  it('matches the raw grid at mesh vertices and lies on the mesh triangles between them', () => {
    // a bowl: 20 m elevation grid, the drawn mesh uses 60 m cells
    const nx = 441, x0 = -4400;
    const h = Float32Array.from({ length: nx * nx }, (_, k) => ((x0 + (k % nx) * 20) ** 2 + (x0 + Math.floor(k / nx) * 20) ** 2) / 4000);
    setHeightGrid({ x0, z0: x0, step: 20, nx, nz: nx, h });
    setSurfaceGrid(60);
    expect(heightAt(-4400 + 60 * 70, -4400 + 60 * 71)).toBeCloseTo(rawHeightAt(-4400 + 60 * 70, -4400 + 60 * 71), 4);
    // mid-cell of a convex bowl: the chord is above the curve, and heightAt must report the chord
    const x = -4400 + 60 * 70 + 30, z = -4400 + 60 * 71 + 10;
    expect(heightAt(x, z)).toBeGreaterThan(rawHeightAt(x, z));
    setSurfaceGrid(0);
    expect(heightAt(x, z)).toBeCloseTo(rawHeightAt(x, z), 6);
  });
});
