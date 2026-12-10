import { describe, it, expect } from 'vitest';
import { breakOdds, quickRepairCost } from './reliability.js';
import { CONFIG } from '../config.js';

describe('reliability', () => {
  it('the dearer the system, the more reliable it is', () => {
    const odds = (k) => breakOdds(CONFIG.defenses[k], 0);
    expect(odds('mg')).toBeGreaterThan(odds('zu23') * 0.99);
    expect(odds('zu23')).toBeGreaterThan(odds('gepard'));
    expect(odds('gepard')).toBeGreaterThan(odds('patriot') * 0.99);
    expect(breakOdds(CONFIG.defenses.rifle, 100)).toBe(0); // a rifleman does not "break"
  });
  it('wear raises the odds, but only up to four times', () => {
    const s = CONFIG.defenses.mg;
    expect(breakOdds(s, 40)).toBeCloseTo(s.breakChance * 2);
    expect(breakOdds(s, 1000)).toBeCloseTo(s.breakChance * 4);
  });
  it('a quick repair costs a share of the price, less the further the crew has got', () => {
    const s = { cost: 9000 };
    expect(quickRepairCost(s, 90, 90)).toBe(1080);
    expect(quickRepairCost(s, 45, 90)).toBe(540);
    expect(quickRepairCost({ cost: 100 }, 1, 90)).toBe(50);
  });
  it('a gun that is faster than its target limit cannot take it', () => {
    const { mg, zu23, gepard } = CONFIG.defenses, { geran4, geran5, shahed, missile } = CONFIG.drones;
    expect(mg.maxSpeed).toBeGreaterThanOrEqual(shahed.speed);
    expect(mg.maxSpeed).toBeLessThan(geran4.speed);
    expect(zu23.maxSpeed).toBeGreaterThanOrEqual(geran4.speed);
    expect(zu23.maxSpeed).toBeLessThan(geran5.speed);
    expect(gepard.maxSpeed).toBeGreaterThanOrEqual(geran5.speed);
    expect(gepard.maxSpeed).toBeLessThan(missile.speed);
  });
});
