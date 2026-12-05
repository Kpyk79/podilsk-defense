import { describe, it, expect } from 'vitest';
import { garlandSpans } from './newYear.js';

describe('garlandSpans', () => {
  const road = ['primary', 10, [0, 0, 200, 0]];
  it('crosses main streets every 45 m, kerb to kerb plus pavement', () => {
    const s = garlandSpans([road], () => true);
    expect(s.map((p) => p.ax)).toEqual([22.5, 67.5, 112.5, 157.5]);
    expect(Math.abs(s[0].az - s[0].bz)).toBeCloseTo(13);
  });
  it('skips side streets, empty stretches, and thins out over budget', () => {
    expect(garlandSpans([['residential', 6, [0, 0, 200, 0]]], () => true)).toEqual([]);
    expect(garlandSpans([road], () => false)).toEqual([]);
    expect(garlandSpans([road], () => true, 2)).toHaveLength(2);
  });
});
