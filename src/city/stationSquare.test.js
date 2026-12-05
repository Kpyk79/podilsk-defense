import { it, expect } from 'vitest';
import { withStationSquare, PLAZA } from './stationSquare.js';
import { pointInPolygon } from '../lib/geo.js';

it('paves the station square, plants firs and drops the park patches under it', () => {
  const inside = ['park', [-80, -40, -70, -40, -70, -30, -80, -30]], outside = ['park', [300, 300, 310, 300, 310, 310]];
  expect(pointInPolygon(-75, -35, PLAZA)).toBe(true);
  const g = withStationSquare([inside, outside]);
  expect(g).toContain(outside);
  expect(g).not.toContain(inside);
  expect(g.filter(([k]) => k === 'plaza').length).toBe(1);
  expect(g.filter(([k]) => k === 'firs').length).toBe(2);
});
