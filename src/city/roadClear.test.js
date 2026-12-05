import { describe, it, expect } from 'vitest';
import { clearRoads } from './roadClear.js';

const box = (x, z, s = 8) => [x, z, x + s, z, x + s, z + s, x, z + s];
const roads = [['residential', 6, [-100, 0, 100, 0]], ['service', 3, [-100, 50, 100, 50]]];

describe('clearRoads', () => {
  it('drops houses on the carriageway and keeps the rest', () => {
    const b = [[4, 'house', box(0, -4)], [4, 'house', box(0, 1)], [4, 'house', box(0, 6)], [4, 'house', box(0, 47)]];
    const kept = clearRoads(b, roads).map(([, , f]) => f[1]);
    expect(kept).toEqual([6, 47]); // on the road (-4), corner 2 m into it (1) go; roadside and service-lane ones stay
  });

  it('drops buildings standing on railway tracks', () => {
    const rails = [[-100, 200, 100, 200]];
    const b = [[4, 'house', box(0, 197)], [6, 'house', box(0, 210)]];
    expect(clearRoads(b, roads, rails).map(([, , f]) => f[1])).toEqual([210]);
  });
});
