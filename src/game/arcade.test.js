import { describe, it, expect } from 'vitest';
import { comboMoney, fineDue, comboMult, interestOn, upgradeCost, upgradedSpec, twinned, arcadePlan, arcadeDensity, arcadeCunning } from './arcade.js';

const A = { comboStep: 3, comboMax: 5, interest: 0.1, interestCap: 2000, upgradeShare: 0.6, maxLevel: 3, density: 1.5, pace: 0.5, densityStart: 0.6, densityStep: 0.1 };

describe('arcade economy', () => {
  it('combo grows every 3 kills and caps at x5', () => {
    expect([1, 3, 4, 6, 7, 40].map((s) => comboMult(s, A))).toEqual([1, 1, 2, 2, 3, 5]);
  });
  it('combo money grows slower than points', () => {
    expect(comboMoney(100, 1, { comboMoney: 0.25 })).toBe(100);
    expect(comboMoney(100, 5, { comboMoney: 0.25 })).toBe(200);
  });
  it('interest is 10% of savings, capped, never negative', () => {
    expect(interestOn(5000, A)).toBe(500);
    expect(interestOn(99999, A)).toBe(2000);
    expect(interestOn(-50, A)).toBe(0);
  });
  it('fines stop at the per-wave cap', () => {
    const a = { fineCap: 2000 };
    expect(fineDue(500, 0, a)).toBe(500);
    expect(fineDue(500, 1800, a)).toBe(200);
    expect(fineDue(150, 2000, a)).toBe(0);
  });
  it('upgrades cost more each level and stop at the top', () => {
    expect(upgradeCost({ cost: 1000 }, 1, A)).toBe(600);
    expect(upgradeCost({ cost: 1000 }, 2, A)).toBe(1200);
    expect(upgradeCost({ cost: 1000 }, 3, A)).toBeNull();
  });
  it('an upgraded spec reaches further and fires faster without touching the original', () => {
    const base = { range: 1000, fireInterval: 1, salvo: 4, name: 'x' };
    const s = upgradedSpec(base, 3);
    expect(s).toMatchObject({ range: 1400, fireInterval: 0.7, salvo: 6, name: 'x' });
    expect(base.range).toBe(1000);
    expect(upgradedSpec(base, 1)).toEqual(base);
  });
  it('arcade waves are denser and quicker, within each drone cap', () => {
    const p = arcadePlan({ shahed: 10, fpv: 30, interval: 2 }, { shahed: { max: 80 }, fpv: { max: 40 } }, A);
    expect(p).toMatchObject({ shahed: 15, fpv: 40, interval: 1 });
  });
  it('wave power builds up gradually and stops at full density', () => {
    expect([1, 2, 5, 10, 30].map((w) => +arcadeDensity(w, A).toFixed(2))).toEqual([0.6, 0.7, 1, 1.5, 1.5]);
    expect(arcadePlan({ shahed: 10, interval: 2 }, { shahed: { max: 80 } }, A, 1).shahed).toBe(6);
  });
});

describe('twinned', () => {
  it('a second gun doubles the rate and the belt', () => {
    const s = twinned({ fireInterval: 0.1, mag: 50, reserve: 400, range: 1100 });
    expect(s).toMatchObject({ fireInterval: 0.05, mag: 100, reserve: 800, range: 1100, twinned: true });
  });
});

describe('arcadeCunning', () => {
  const a = { cunningFrom: 3, cunningStep: 0.08, cunningMax: 0.7 };
  it('none in the first waves, then more each wave up to the cap', () => {
    expect(arcadeCunning(2, a)).toBe(0);
    expect(arcadeCunning(3, a)).toBeCloseTo(0.08);
    expect(arcadeCunning(5, a)).toBeCloseTo(0.24);
    expect(arcadeCunning(40, a)).toBe(0.7);
  });
});
