// Arcade mode economy: endless faster waves, a kill combo, interest on savings, fines for hits on the town and
// paid upgrades of placed weapons. Pure functions; game.js applies them. Numbers: CONFIG.arcade.

/** Reward multiplier after `streak` kills in a row: x1, then +1 every comboStep kills, up to comboMax. */
export const comboMult = (streak, a) => Math.min(a.comboMax, 1 + Math.floor(Math.max(0, streak - 1) / a.comboStep));

/** Money for a kill worth `reward` at combo `combo`: the combo counts for money only in part. */
export const comboMoney = (reward, combo, a) => Math.round(reward * (1 + (combo - 1) * a.comboMoney));

/** Interest paid on unspent money at the end of a wave. */
export const interestOn = (money, a) => Math.min(a.interestCap, Math.floor(Math.max(0, money) * a.interest));

/** The part of a fine still charged this wave, given what was already fined (fines stop at fineCap a wave). */
export const fineDue = (amount, finedThisWave, a) => Math.max(0, Math.min(amount, a.fineCap - finedThisWave));

/** Price of raising a unit from `level` to level + 1, or null at the top level. */
export const upgradeCost = (spec, level, a) => (level >= a.maxLevel ? null : Math.round(spec.cost * a.upgradeShare * level));

const LONGER = ['range'], FASTER = ['fireInterval', 'burstPause', 'reload', 'rebuild', 'launchInterval', 'reaction'], MORE = ['salvo', 'stock', 'mag', 'burst', 'reserve', 'spare'];
/** A unit's spec at `level` (1 = as bought): +20% reach, -15% waits, +25% ammo per level above 1. */
export function upgradedSpec(base, level) {
  const k = level - 1, s = { ...base };
  for (const f of LONGER) if (typeof s[f] === 'number') s[f] = s[f] * (1 + 0.2 * k);
  for (const f of FASTER) if (typeof s[f] === 'number') s[f] = s[f] * (1 - 0.15 * k);
  for (const f of MORE) if (typeof s[f] === 'number') s[f] = Math.round(s[f] * (1 + 0.25 * k));
  return s;
}

/** A twin-gun spec (spec.twin, at the top upgrade level): a second gun doubles the rate of fire and the belt. */
export const twinned = (s) => ({ ...s, fireInterval: s.fireInterval / 2, mag: s.mag * 2, reserve: s.reserve * 2, twinned: true });

/** Attacker multiplier of arcade wave `wave`: grows step by step from densityStart up to density. */
export const arcadeDensity = (wave, a) => (wave == null ? a.density : Math.min(a.density, a.densityStart + a.densityStep * (wave - 1)));

/** Share of arcade wave `wave`'s attackers that take an unusual path: none at first, more each wave. */
export const arcadeCunning = (wave, a) => (wave == null || wave < a.cunningFrom ? 0 : Math.min(a.cunningMax, a.cunningStep * (wave - a.cunningFrom + 1)));

/** An automatic wave made denser, quicker and, later on, craftier for the arcade; its power builds up with the wave number. */
export function arcadePlan(plan, drones, a, wave) {
  const p = { ...plan, interval: plan.interval * a.pace, cunning: arcadeCunning(wave, a) }, k = arcadeDensity(wave, a);
  for (const [key, d] of Object.entries(drones)) p[key] = Math.min(d.max, Math.round((plan[key] ?? 0) * k));
  return p;
}
