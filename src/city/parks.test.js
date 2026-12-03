import { describe, it, expect } from 'vitest';
import { parkSpots } from './parks.js';

const park = [0, 0, 100, 0, 100, 100, 0, 100];
describe('parkSpots', () => {
  it('puts benches along alleys inside parks and a bed where three alleys meet', () => {
    const roads = [
      ['footway', 2, [10, 50, 50, 50]], ['footway', 2, [50, 50, 90, 50]], ['footway', 2, [50, 50, 50, 90]],
      ['footway', 2, [200, 50, 260, 50]], // outside the park
      ['residential', 7, [10, 10, 90, 10]],
    ];
    const { benches, beds } = parkSpots(roads, [park]);
    expect(beds).toEqual([[50, 50]]);
    expect(benches.length).toBeGreaterThan(3);
    expect(benches.every(([x, z]) => x > 0 && x < 100 && z > 0 && z < 100)).toBe(true);
    // 1.6 m off the alley centre line (half width + 0.6)
    expect(benches.filter(([, z]) => Math.abs(z - 50) < 3).every(([, z]) => Math.abs(Math.abs(z - 50) - 1.6) < 1e-6)).toBe(true);
  });
});
