import { describe, it, expect, vi } from 'vitest';

vi.mock('../quality.js', () => ({ QUALITY: {} })); // streetLights reads the device tier at import
import { garlandSpans } from './newYear.js';
import { lampSpots } from './streetLights.js';

describe('garlandSpans', () => {
  const lamps = lampSpots([['primary', 10, [0, 0, 400, 0]]], () => true, 1000);
  it('ties each garland to a lamp and spans to the far side of the street', () => {
    const s = garlandSpans(lamps);
    expect(s.length).toBeGreaterThan(2);
    for (const g of s) {
      expect(lamps.some((l) => l.x === g.ax && l.z === g.az)).toBe(true);
      expect(Math.abs(g.az - g.bz)).toBeCloseTo(12.4);
      expect(g.ax).toBeCloseTo(g.bx);
    }
  });
  it('keeps clear of corners and of each other', () => {
    const s = garlandSpans(lamps);
    expect(s.every((g) => g.ax >= 15 && g.ax <= 385)).toBe(true);
    for (const a of s) for (const b of s) if (a !== b) expect(Math.hypot(a.mx - b.mx, a.mz - b.mz)).toBeGreaterThanOrEqual(70);
  });
  it('skips side streets', () => {
    expect(garlandSpans(lampSpots([['residential', 6, [0, 0, 400, 0]]], () => true, 1000))).toEqual([]);
  });
});
