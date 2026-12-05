import { describe, it, expect } from 'vitest';
import { kiosks, hangarBox } from './kiosks.js';
import { pointInPolygon } from '../lib/geo.js';

const rnd = () => 0.5;

describe('kiosks', () => {
  it('fills a large footprint with rows, leaving aisles', () => {
    const flat = [0, 0, 32, 0, 32, 16, 0, 16]; // 10 columns × 5 rows, rows 3 is an aisle
    const ks = kiosks(flat, rnd);
    expect(ks.length).toBe(10 * 4);
    for (const k of ks) {
      const cx = (k.flat[0] + k.flat[4]) / 2, cz = (k.flat[1] + k.flat[5]) / 2;
      expect(pointInPolygon(cx, cz, flat)).toBe(true);
      expect(k.h).toBeGreaterThan(2);
      expect(k.h).toBeLessThan(3.5);
    }
  });

  it('makes hangars only of long filled rectangles', () => {
    expect(hangarBox([0, 0, 60, 0, 60, 12, 0, 12])).not.toBe(null);
    expect(hangarBox([0, 0, 30, 0, 30, 20, 0, 20])).toBe(null); // too square
    expect(hangarBox([0, 0, 60, 0, 60, 2, 2, 12, 0, 12])).toBe(null); // mostly empty box
  });

  it('puts one kiosk on a tiny footprint', () => {
    expect(kiosks([0, 0, 2, 0, 2, 2, 0, 2], rnd)).toHaveLength(1);
  });
});
