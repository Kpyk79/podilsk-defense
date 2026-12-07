import { describe, it, expect } from 'vitest';
import { isSlab, raiseSlabs, FIVE_STOREYS } from './slabs.js';

const rect = (x, z, w, d) => [x, z, x + w, z, x + w, z + d, x, z + d];
const block = (x, z) => [16.5, 'apartments', rect(x, z, 60, 12)];

describe('panel blocks', () => {
  it('knows a slab footprint', () => {
    expect(isSlab(rect(0, 0, 60, 12))).toBe(true);
    expect(isSlab(rect(0, 0, 20, 12))).toBe(false); // too short
    expect(isSlab(rect(0, 0, 60, 30))).toBe(false); // too deep: a hall or a shed
  });
  it('raises a low slab among apartment blocks, not a lone one or a house', () => {
    const rows = [block(0, 100), block(100, 0), block(-100, 0), [4, 'yes', rect(0, 0, 60, 12)], [4, 'yes', rect(3000, 3000, 60, 12)], [7, 'house', rect(0, -60, 60, 12)]];
    const out = raiseSlabs(rows);
    expect(out[3][0]).toBe(FIVE_STOREYS);
    expect(out[4][0]).toBe(4);
    expect(out[5][0]).toBe(7);
  });
  it('raises a cluster of low slabs on its own, but not on farm land', () => {
    const rows = [0, 40, 80, 120].map((z) => [4, 'yes', rect(0, z, 60, 12)]);
    expect(raiseSlabs(rows).every(([h]) => h === FIVE_STOREYS)).toBe(true);
    expect(raiseSlabs(rows, [rect(-10, -10, 100, 200)]).every(([h]) => h === 4)).toBe(true);
  });
});
