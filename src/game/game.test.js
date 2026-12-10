import { describe, it, expect, vi } from 'vitest';
import { CONFIG } from '../config.js';

// the real drones and AD build 3D models; these fakes keep only what the rules read
vi.mock('./drones.js', () => ({
  createDrones: ({ hooks }) => { globalThis.droneHooks = hooks; return { list: [], spawn() {}, update() {}, blast() {}, surfaceAt: () => 0, remove() {} }; },
}));
vi.mock('./defenses.js', () => ({
  createDefenses: () => {
    const units = [];
    return {
      units, fpvs: [], update() {}, blast() {}, jammedAt: () => 0, resupply() {}, fix() {},
      place(type, x, z, heading = 0) { const u = { type, x, z, alive: true, kills: 0, level: 1, root: { rotation: { y: heading } }, spec: CONFIG.defenses[type] }; units.push(u); return u; },
      remove(u) { units.splice(units.indexOf(u), 1); },
    };
  },
}));
const { createGame } = await import('./game.js');

const house = (id) => ({ id, pop: 10, hp: 100, maxHp: 100, damage: 0, base: 0, flat: [0, 0, 1, 0, 1, 1] });
const town = (buildings = [house(0), house(1)]) => ({ buildings, redraw() {}, near: () => [] });
const newGame = (city = town(), traffic) => createGame({ scene: null, city, effects: {}, conditions: {}, traffic });
const TYPE = Object.keys(CONFIG.defenses)[0];
/** Runs the game until the current wave's all-clear (the fake drones never arrive, so the wave just plays out). */
const playWave = (g) => { expect(g.startWave()).toBe(null); for (let i = 0; i < 5000 && g.state.waveActive; i++) g.update(0.1); };

describe('save and load', () => {
  it('a saved game comes back with the same wave, money and weapons', () => {
    const a = newGame();
    expect(a.place(TYPE, 100, 200)).toBe(null);
    playWave(a);
    a.units[0].kills = 7;
    a.state.money = 1e6;
    expect(a.upgrade(a.units[0])).toBe(null); // upgrades work outside the arcade too
    const snap = JSON.parse(JSON.stringify(a.snapshot())); // through text, as in localStorage
    const b = newGame();
    expect(b.restore(snap)).toBe(true);
    expect(b.state).toMatchObject({ wave: 1, money: a.state.money, kills: a.state.kills });
    expect(b.units.map((u) => [u.type, u.x, u.z, u.kills, u.level])).toEqual([[TYPE, 100, 200, 7, 2]]);
    expect(b.units[0].spec.range).toBeGreaterThan(CONFIG.defenses[TYPE].range);
    expect(b.refundOf(b.units[0])).toBe(a.refundOf(a.units[0])); // the upgrade's price counts in the refund
  });

  it('a broken or tampered save is refused or clamped, never trusted', () => {
    const g = newGame();
    expect(g.restore(null)).toBe(false);
    expect(g.restore({ v: 2, state: {} })).toBe(false);
    const ok = g.restore({ v: 1, state: { money: 'lots', wave: 1e15, popLost: -5, attackMode: 'evil' }, units: [{ type: 'nuke', x: 0, z: 0 }, { type: TYPE, x: 1e9, z: 0 }] });
    expect(ok).toBe(true);
    expect(g.state.money).toBe(CONFIG.startMoney); // not a number: ignored
    expect(g.state.wave).toBe(1e9); // clamped
    expect(g.state.popLost).toBe(0);
    expect(g.state.attackMode).toBe('auto');
    expect(g.units).toHaveLength(0);
  });

  it('an arcade run is never saved', () => {
    const g = newGame();
    g.startArcade();
    expect(g.snapshot()).toBe(null);
  });
});

describe('wave all-clear pay', () => {
  it('defence: the base reward for a town left whole', () => {
    const g = newGame();
    playWave(g);
    expect(g.state.money).toBe(CONFIG.startMoney + CONFIG.waveReward + 100 * CONFIG.rewardPerSafePercent);
  });

  it('damaged homes are rebuilt only when the player says so, cheapest first, while the money lasts', () => {
    const a = { ...house(0), damage: 0.5, hp: 50 }, b = { ...house(1), pop: 1e6, damage: 1, hp: 0, destroyed: true }; // b: far too dear
    const g = newGame(town([a, b]));
    g.state.popLost = 5 + 1e6;
    playWave(g);
    expect(a.damage).toBe(0.5); // the all-clear spends nothing by itself
    const money = g.state.money, price = Math.ceil(0.5 * (CONFIG.repairPerBuilding + 10 * CONFIG.repairPerPerson));
    expect(g.repairPlan()).toMatchObject({ spent: price, all: 2 });
    expect(g.rebuild()).toBe(null);
    expect(a).toMatchObject({ damage: 0, hp: 100, destroyed: false });
    expect(b.damage).toBe(1);
    expect(g.state.popLost).toBe(1e6);
    expect(g.state.money).toBe(money - price);
    expect(g.rebuild()).toBe('Не вистачає грошей на відбудову');
  });

  it('arcade: reward, interest on savings and the clean-wave bonus, then a break before the next wave', () => {
    const A = CONFIG.arcade, g = newGame(), events = [];
    g.startArcade();
    g.onChange((s, e) => { if (e?.type === 'waveEnd') events.push(e); });
    playWave(g);
    const interest = Math.min(A.interestCap, Math.floor(A.startMoney * A.interest));
    const base = CONFIG.waveReward + 100 * CONFIG.rewardPerSafePercent;
    expect(events[0]).toMatchObject({ reward: base + interest + A.cleanBonus, interest, clean: A.cleanBonus, fines: 0 });
    expect(g.state.money).toBe(A.startMoney + base + interest + A.cleanBonus);
    expect(g.state.nextIn).toBe(A.breakSec);
  });
});

describe('back to the main menu', () => {
  it('reset leaves a whole town, no weapons and a fresh budget', () => {
    const a = { ...house(0), damage: 0.5, hp: 50 };
    const g = newGame(town([a, house(1)]));
    g.place(TYPE, 100, 200);
    g.startArcade();
    g.state.popLost = 5;
    g.reset();
    expect(g.units).toHaveLength(0);
    expect(a).toMatchObject({ damage: 0, hp: 100 });
    expect(g.state).toMatchObject({ mode: 'defense', wave: 0, money: CONFIG.startMoney, popLost: 0, waveActive: false });
    expect(g.startArcade()).toBe(null); // a new run can start
  });
});

describe('hunting drones', () => {
  it('a Shahed can be sent after a train', () => {
    const train = { label: 'Поїзд', alive: () => true, at: (v) => v.set(5, 3, 6) };
    newGame(town(), null);
    expect(droneHooks.pickPrey(['train'])).toBe(null); // no trains on this map
    const g = createGame({ scene: null, city: town(), effects: {}, conditions: {}, trains: { prey: () => train, blast: () => ({ killed: 2, injured: 3 }) } });
    expect(droneHooks.pickPrey(['train'])).toBe(train);
    droneHooks.impact({ x: 5, y: 3, z: 6 }); // the hit counts the people on the train
    expect(g.state).toMatchObject({ killed: 2, injured: 3 });
  });

  it('pick an AD crew or traffic by their prey list, following the target as it moves', () => {
    const car = { label: 'Автомобіль', alive: () => true, at: (v) => v.set(1, 2, 3) };
    const g = newGame(town(), { prey: (k) => (k === 'car' ? car : null) });
    const v = { set(x, y, z) { Object.assign(this, { x, y, z }); return this; } };
    expect(droneHooks.pickPrey(['ped'])).toBe(null); // nobody on the street
    expect(droneHooks.pickPrey(['ped', 'car'])).toBe(car);
    const u = g.place(TYPE, 100, 200) === null && g.units[0];
    const p = droneHooks.pickPrey(['unit']);
    expect(p.label).toContain(u.spec.short);
    expect(p.at(v)).toMatchObject({ x: 100, z: 200 });
    u.alive = false;
    expect(p.alive()).toBe(false);
    expect(droneHooks.pickPrey(['unit'])).toBe(null);
  });
});
