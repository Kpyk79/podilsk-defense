import { describe, it, expect } from 'vitest';
import { sector, threatList } from './alertMap.js';

describe('alert map', () => {
  it('lists threats most numerous first and drops zeros', () => {
    const drones = { a: { short: 'A' }, b: { short: 'B' }, c: { short: 'C' } };
    expect(threatList({ a: 2, b: 5, c: 0 }, drones)).toEqual([['B', 5], ['A', 2]]);
    expect(threatList(null, drones)).toEqual([]);
  });
  it('draws a sector around the bearing (north is up, east is right)', () => {
    const d = sector(90, 40, 10, 40); // from the east
    const xs = [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => +m[1]);
    expect(xs.every((x) => x > 0)).toBe(true);
    expect(d).toMatch(/A40 40 0 0 1/);
    expect(sector(0, 270, 10, 40)).toMatch(/A40 40 0 1 1/); // wider than a half turn takes the long arc
  });
});
