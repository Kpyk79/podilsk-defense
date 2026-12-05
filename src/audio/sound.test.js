import { describe, it, expect } from 'vitest';
import { SIREN_ALERT, SIREN_CLEAR } from './sound.js';

describe('town siren pitch', () => {
  it('spins up, then wails (alert) or holds (all clear), then winds down', () => {
    for (const pts of [SIREN_ALERT, SIREN_CLEAR]) {
      pts.forEach(([t, f], i) => { expect(f).toBeGreaterThan(0); if (i) expect(t).toBeGreaterThan(pts[i - 1][0]); });
      expect(pts[0][1]).toBeLessThan(100);
      expect(pts.at(-1)[1]).toBeLessThan(100);
    }
    const mid = SIREN_ALERT.slice(1, -1).map(([, f]) => f);
    expect(Math.max(...mid) - Math.min(...mid)).toBeGreaterThan(100); // a wail
    const held = SIREN_CLEAR.slice(1, -1).map(([, f]) => f);
    expect(Math.max(...held) - Math.min(...held)).toBeLessThan(20); // a steady note
  });
});
