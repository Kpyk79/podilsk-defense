import { describe, it, expect } from 'vitest';
import { turnTo } from './compassRose.js';

describe('turnTo', () => {
  it('takes the short way round', () => {
    expect(turnTo(0.5, 0)).toBeCloseTo(-0.5);
    expect(turnTo(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(turnTo(-Math.PI / 2, 0)).toBeCloseTo(Math.PI / 2);
  });
});
