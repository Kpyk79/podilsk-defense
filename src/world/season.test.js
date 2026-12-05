import { it, expect } from 'vitest';
import { seasonOf, snowCover } from './season.js';

it('months map to seasons, snow settles when it falls or a winter day freezes', () => {
  expect([0, 3, 6, 9, 11].map(seasonOf)).toEqual(['winter', 'spring', 'summer', 'autumn', 'winter']);
  expect(snowCover({ kind: 'snow', temp: 0.7 }, 11)).toBe(1);
  expect(snowCover({ kind: 'clear', temp: -5 }, 0)).toBeGreaterThan(0);
  expect(snowCover({ kind: 'clear', temp: 5 }, 0)).toBe(0);
  expect(snowCover({ kind: 'rain', temp: -5 }, 6)).toBe(0);
});
