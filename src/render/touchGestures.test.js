import { describe, it, expect } from 'vitest';
import { twistDelta } from './touchGestures.js';

describe('twistDelta', () => {
  it('takes the short way round across the ±π seam', () => {
    expect(twistDelta(0.1, 0.3)).toBeCloseTo(0.2);
    expect(twistDelta(3.1, -3.1)).toBeCloseTo(2 * Math.PI - 6.2);
    expect(twistDelta(-3.1, 3.1)).toBeCloseTo(-(2 * Math.PI - 6.2));
  });
});
