import { it, expect } from 'vitest';
import { seasonOf, snowCover, repaint } from './season.js';

it('months map to seasons, snow settles when it falls or a winter day freezes', () => {
  expect([0, 3, 6, 9, 11].map(seasonOf)).toEqual(['winter', 'spring', 'summer', 'autumn', 'winter']);
  expect(snowCover({ kind: 'snow', temp: 0.7 }, 11)).toBe(1);
  expect(snowCover({ kind: 'clear', temp: -5 }, 0)).toBeGreaterThan(0);
  expect(snowCover({ kind: 'clear', temp: 5 }, 0)).toBe(0);
  expect(snowCover({ kind: 'rain', temp: -5 }, 6)).toBe(0);
});

it('repaints green grass dry in winter and yellow in autumn, leaves summer alone', () => {
  const green = [70, 130, 50];
  expect(repaint(green, { tone: [1, 1, 1], mix: 0 })).toEqual(green);
  const [r, g, b] = repaint(green, { tone: [1.08, 0.98, 0.82], mix: 0.85 });
  expect(r).toBeGreaterThan(green[0]);
  expect(g).toBeLessThan(green[1]);
  expect(r).toBeGreaterThan(b);
  const [ar, , ab] = repaint(green, { tone: [1.25, 1.02, 0.55], mix: 0.6 });
  expect(ar - ab).toBeGreaterThan(r - b);
});
