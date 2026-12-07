import { describe, it, expect } from 'vitest';
import { newlyReached, loadUnlocked, ACH_KEY } from './achievements.js';

const S = { kills: 0, wave: 0, buildingsHit: 0, killed: 0, mode: 'defense', combo: 1, score: 0, money: 0 };
const W = { hits: 0, units: 0 };

describe('achievements', () => {
  it('unlocks the first kill once', () => {
    expect(newlyReached(new Set(), { ...S, kills: 1 }, { type: 'kill', cls: 'drone' }, W)).toEqual(['first']);
    expect(newlyReached(new Set(['first']), { ...S, kills: 2 }, null, W)).toEqual([]);
  });
  it('a clean wave needs no new hits since the wave began, from wave 3', () => {
    const end = { type: 'waveEnd' };
    expect(newlyReached(new Set(), { ...S, wave: 3, buildingsHit: 4 }, end, { hits: 4 })).toContain('clean');
    expect(newlyReached(new Set(), { ...S, wave: 3, buildingsHit: 5 }, end, { hits: 4 })).not.toContain('clean');
    expect(newlyReached(new Set(), { ...S, wave: 2 }, end, W)).not.toContain('clean');
  });
  it('wave goals count only at the all-clear', () => {
    expect(newlyReached(new Set(), { ...S, wave: 5, buildingsHit: 1 }, 'waveStart', W)).not.toContain('wave5');
    expect(newlyReached(new Set(), { ...S, wave: 5, buildingsHit: 1 }, { type: 'waveEnd' }, W)).toContain('wave5');
  });
  it('drops unknown or broken saved ids', () => {
    expect([...loadUnlocked({ getItem: (k) => (k === ACH_KEY ? '["first","nope"]' : null) })]).toEqual(['first']);
    expect(loadUnlocked({ getItem: () => '{bad' }).size).toBe(0);
  });
});
