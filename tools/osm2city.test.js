import { describe, it, expect } from 'vitest';
import { relationRings } from './osm2city.mjs';

const p = (lat, lon) => ({ lat, lon });
describe('relationRings', () => {
  it('joins outer ways (one reversed) into a closed ring and skips inner ones', () => {
    const rings = relationRings([
      { type: 'way', role: 'outer', geometry: [p(0, 0), p(0, 1), p(1, 1)] },
      { type: 'way', role: 'outer', geometry: [p(0, 0), p(1, 0), p(1, 1)] },
      { type: 'way', role: 'inner', geometry: [p(0.2, 0.2), p(0.2, 0.4), p(0.4, 0.4), p(0.2, 0.2)] },
    ]);
    expect(rings).toEqual([[p(0, 0), p(0, 1), p(1, 1), p(1, 0), p(0, 0)]]);
  });
});
