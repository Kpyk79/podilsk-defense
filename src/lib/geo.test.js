import { describe, it, expect } from 'vitest';
import { pointInPolygon, polygonArea, ribbon, interceptTime, segmentPointDist2, mulberry32 } from './geo.js';

const square = [0, 0, 10, 0, 10, 10, 0, 10];

describe('geo', () => {
  it('pointInPolygon', () => {
    expect(pointInPolygon(5, 5, square)).toBe(true);
    expect(pointInPolygon(15, 5, square)).toBe(false);
    expect(pointInPolygon(-1, -1, square)).toBe(false);
  });

  it('polygonArea', () => {
    expect(polygonArea(square)).toBe(100);
  });

  it('ribbon has 2 verts per point and correct width on straight line', () => {
    const r = ribbon([0, 0, 10, 0, 20, 0], 4);
    expect(r.positions.length).toBe(18);
    expect(r.indices.length).toBe(12);
    expect(Math.abs(r.positions[2] - r.positions[5])).toBeCloseTo(4); // z spread = width
    expect(r.uvs[r.uvs.length - 1]).toBeCloseTo(20); // v = distance
  });

  it('interceptTime: static target', () => {
    expect(interceptTime([0, 0, 0], [100, 0, 0], [0, 0, 0], 50)).toBeCloseTo(2);
  });

  it('interceptTime: moving target is met where it will be', () => {
    const t = interceptTime([0, 0, 0], [100, 0, 0], [0, 0, 30], 50);
    const hit = [100, 0, 30 * t];
    expect(Math.hypot(...hit)).toBeCloseTo(50 * t, 5);
  });

  it('interceptTime: unreachable target', () => {
    expect(interceptTime([0, 0, 0], [100, 0, 0], [200, 0, 0], 50)).toBeNull();
  });

  it('segmentPointDist2', () => {
    expect(segmentPointDist2([0, 0, 0], [10, 0, 0], [5, 3, 0])).toBeCloseTo(9);
    expect(segmentPointDist2([0, 0, 0], [10, 0, 0], [13, 4, 0])).toBeCloseTo(25);
  });

  it('mulberry32 is deterministic', () => {
    const a = mulberry32(7), b = mulberry32(7);
    expect(a()).toBe(b());
  });
});

describe('offsetLine', () => {
  it('shifts a polyline sideways, both sides, keeping the point count', async () => {
    const { offsetLine } = await import('./geo.js');
    const line = [0, 0, 10, 0, 20, 0]; // heading +x
    expect(offsetLine(line, 3)).toEqual([0, 3, 10, 3, 20, 3]);
    expect(offsetLine(line, -3)).toEqual([0, -3, 10, -3, 20, -3]);
  });
});
