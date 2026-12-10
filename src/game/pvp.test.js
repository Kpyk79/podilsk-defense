import { describe, it, expect } from 'vitest';
import { planCost, roundBudget, budgetDue } from './pvp.js';
import { CONFIG } from '../config.js';
import { cleanCode } from '../net/room.js';

describe('pvp rules', () => {
  it('a wave costs what its attackers are worth to the defence', () => {
    expect(planCost({ shahed: 10, missile: 2, altitude: 140, direction: 90 })).toBe(10 * CONFIG.drones.shahed.reward + 2 * CONFIG.drones.missile.reward);
    expect(planCost({ shahed: -3, fpv: 'x' })).toBe(0);
  });
  it('the attack budget grows each round', () => {
    expect(roundBudget(1)).toBe(CONFIG.pvp.budgetStart);
    expect(roundBudget(3) - roundBudget(2)).toBe(CONFIG.pvp.budgetStep);
  });
  it('the budget of a finished wave is paid once, even if the message about it was lost', () => {
    expect(budgetDue(0, 0, 6)).toEqual({ add: 0, granted: 0 });
    expect(budgetDue(0, 1, 6)).toEqual({ add: roundBudget(2), granted: 1 });
    expect(budgetDue(1, 3, 6)).toEqual({ add: roundBudget(3) + roundBudget(4), granted: 3 });
    expect(budgetDue(3, 3, 6)).toEqual({ add: 0, granted: 3 });
    expect(budgetDue(5, 6, 6)).toEqual({ add: 0, granted: 5 }); // the last wave brings no next round
  });
  it('room codes are five safe letters', () => {
    expect(cleanCode(' ab-c1d9x ')).toBe('ABC1D');
  });
});
