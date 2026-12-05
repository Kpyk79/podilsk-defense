import { it, expect } from 'vitest';
import { billboardSpots } from './billboards.js';

it('billboards stand every few hundred metres beside main streets, facing them, never on blocked spots', () => {
  const road = ['primary', 10, [0, 0, 1000, 0]];
  const spots = billboardSpots([road, ['residential', 6, [0, 50, 1000, 50]]], () => false);
  expect(spots.length).toBe(3); // at 190, 570, 950 m
  for (const [x, z, yaw] of spots) {
    expect(Math.abs(z)).toBeCloseTo(11); // half the road plus 6 m
    expect(Math.sign(Math.cos(yaw))).toBe(-Math.sign(z)); // the face points back at the road
    expect(x).toBeGreaterThan(0);
  }
  expect(billboardSpots([road], () => true)).toEqual([]);
});
