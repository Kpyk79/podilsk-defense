// PvP rules that need no page: what a wave costs the attacker and the attack budget of each round.
import { CONFIG } from '../config.js';

/** Cost of a wave plan to the attacker: each attacker costs what shooting it down pays the defence. */
export const planCost = (plan) => Object.entries(CONFIG.drones).reduce((s, [k, d]) => s + Math.max(0, Math.round(+plan?.[k] || 0)) * d.reward, 0);

/** Attack money granted at the start of round r (1-based); what is not spent carries over. */
export const roundBudget = (r) => CONFIG.pvp.budgetStart + CONFIG.pvp.budgetStep * (r - 1);

/** Budget still owed for the waves finished so far (`granted` of them already paid), so a lost "wave over" message costs nothing. */
export function budgetDue(granted, finished, rounds = CONFIG.pvp.rounds) {
  let add = 0, g = granted;
  for (; g < Math.min(finished, rounds - 1); g++) add += roundBudget(g + 2);
  return { add, granted: g };
}
