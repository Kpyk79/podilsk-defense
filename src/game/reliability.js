// Wear and breakdowns of air-defence systems and what a quick repair costs.
// Numbers: CONFIG.defenses[*].breakChance (per burst or launch) and repairTime (s the crew needs on its own).

/** A quick repair leaves this many seconds of work. */
export const QUICK = 3;

/** Chance that one burst or launch breaks the weapon: the base rate grows with the use since the last service (up to x4). */
export const breakOdds = (spec, worn) => (spec.breakChance ?? 0) * Math.min(4, 1 + worn / 40);

/** Price of a quick repair: a share of the unit's price, less the longer the crew has already worked; never under 50. */
export const quickRepairCost = (spec, left, total) => Math.max(50, Math.round(spec.cost * 0.12 * Math.min(1, left / Math.max(1, total))));
