import { describe, it, expect } from 'vitest';
import { twistDelta, classifyGesture } from './touchGestures.js';

describe('twistDelta', () => {
  it('takes the short way round across the ±π seam', () => {
    expect(twistDelta(0.1, 0.3)).toBeCloseTo(0.2);
    expect(twistDelta(3.1, -3.1)).toBeCloseTo(2 * Math.PI - 6.2);
    expect(twistDelta(-3.1, 3.1)).toBeCloseTo(-(2 * Math.PI - 6.2));
  });
});

describe('classifyGesture', () => {
  const start = { angle: 0, spread: 200, y0: 400, y1: 400 };
  it('a pinch with a small wobble is a zoom, not a turn', () => {
    expect(classifyGesture(start, { angle: 0.08, spread: 240, y0: 395, y1: 410 })).toBe('zoom');
  });
  it('a clear twist is a turn, both fingers going up is a tilt, a tiny move is nothing yet', () => {
    expect(classifyGesture(start, { angle: 0.3, spread: 205, y0: 380, y1: 420 })).toBe('rotate');
    expect(classifyGesture(start, { angle: 0.02, spread: 201, y0: 370, y1: 372 })).toBe('tilt');
    expect(classifyGesture(start, { angle: 0.05, spread: 204, y0: 395, y1: 405 })).toBe(null);
  });
  it('fingers one above the other moving together pan, they do not tilt', () => {
    const vertical = { angle: Math.PI / 2, spread: 200, y0: 300, y1: 500 };
    expect(classifyGesture(vertical, { angle: Math.PI / 2 + 0.02, spread: 201, y0: 270, y1: 471 })).toBe(null);
  });
});
