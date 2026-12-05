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

import { isCathedral } from './cathedral.js';
it('the cathedral model replaces only the St Nicholas footprint', () => {
  const sobor = [18, 'cathedral', [660, 1139, 692.4, 1125.6, 711, 1163.7, 724.9, 1157.8, 740.5, 1190.5, 701.5, 1206.6, 692.8, 1210.2]];
  expect(isCathedral(sobor)).toBe(true);
  expect(isCathedral([18, 'cathedral', [0, 0, 10, 0, 10, 10]])).toBe(false);
});

import { isFireStation } from './fireStation.js';
it('the fire station model replaces only the 4 ДПРЧ footprint', () => {
  const dprch = [4.7, 'yes', [21.6, -496.4, 20.8, -499.4, 32.5, -504.6, 39.1, -488.3, 52.5, -495, 55.4, -489.1, 22.5, -469, 15.7, -494.5]];
  expect(isFireStation(dprch)).toBe(true);
  expect(isFireStation([5, 'house', [52.1, -504.9, 51.9, -518.2, 55.9, -518.3, 56.1, -505]])).toBe(false);
});
