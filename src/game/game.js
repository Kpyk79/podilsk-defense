// Game rules: money, attacks (automatic or planned by the player), building damage,
// placement validation, win/lose.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { pointInPolygon } from '../lib/geo.js';
import { createDrones } from './drones.js';
import { createDefenses } from './defenses.js';
import { quickRepairCost, QUICK } from './reliability.js';
import { silentAudio } from '../audio/sound.js';
import { comboMoney, fineDue, comboMult, interestOn, upgradeCost, upgradedSpec, twinned, arcadePlan } from './arcade.js';

const A = CONFIG.arcade;

export function createGame({ scene, city, effects, audio = silentAudio, conditions, traffic = null, emergency = null, trains = null }) {
  const listeners = new Set();
  /** A game before its first wave. */
  const fresh = () => ({
    money: CONFIG.startMoney, wave: 0, waveActive: false, enemies: 0, kills: 0, gameOver: false,
    popLost: 0, buildingsLost: 0,
    attackMode: 'auto', // 'auto' | 'manual'
    killed: 0, injured: 0, escaped: 0, buildingsHit: 0,
    mode: 'defense', // 'defense' | 'arcade'
    score: 0, combo: 1, nextIn: 0, // arcade: points, current kill multiplier, seconds to the next wave
  });
  const state = { ...fresh(), speed: 1, popTotal: city.buildings.reduce((s, b) => s + b.pop, 0) };
  const arcade = () => state.mode === 'arcade';
  let clock = 0, lastKill = -1e9, streak = 0, lostAtStart = 0, waveFined = 0;
  const emit = (event) => listeners.forEach((fn) => fn(state, event));
  const set = (patch, event) => { Object.assign(state, patch); emit(event); };

  let defenses = null;
  const drones = createDrones({
    scene, city, effects, audio,
    hooks: {
      damageBuilding,
      killed,
      blast: (pos, r) => defenses.blast(pos, r),
      impact,
      escaped: () => set({ escaped: state.escaped + 1 }),
      jammedAt: (pos, jam) => defenses.jammedAt(pos, jam),
      pickPrey,
      nearestUnit: (pos, maxDist) => {
        let best = null, bd = maxDist;
        for (const u of defenses.units) {
          const dist = Math.hypot(u.x - pos.x, u.z - pos.z);
          if (u.alive && dist < bd) { best = u; bd = dist; }
        }
        return best;
      },
    },
  });
  defenses = createDefenses({
    scene, drones, effects, audio, conditions, groundRisk, surfaceAt: (x, z) => drones.surfaceAt(x, z),
    impact: (pos, r, dmg) => drones.blast(pos, r, dmg, 0.5), // our own missiles/drones falling in town
    notify: (text) => emit({ type: 'adNote', text }),
    lost: (unit) => emit({ type: 'unitLost', unit }),
  });

  /** A target for a hunting drone among `kinds` ('unit' AD crews, 'car', 'ped'): { label, alive(), at(v) } or null. */
  function pickPrey(kinds) {
    for (const kind of [...kinds].sort(() => Math.random() - 0.5)) {
      if (kind === 'train') { const p = trains?.prey?.(); if (p) return p; continue; }
      if (kind !== 'unit') { const p = traffic?.prey?.(kind); if (p) return p; continue; }
      const alive = defenses.units.filter((u) => u.alive && u.spec.kind !== 'ew');
      const u = alive[Math.floor(Math.random() * alive.length)];
      if (u) return { label: `Засіб ППО: ${u.spec.short}`, alive: () => u.alive, at: (v) => v.set(u.x, u.y + 1.5, u.z) };
    }
    return null;
  }

  function killed(d) {
    const ev = { type: 'kill', cls: d.spec.cls };
    if (!arcade()) return set({ kills: state.kills + 1, money: state.money + d.spec.reward }, ev);
    streak = clock - lastKill <= A.comboWindow ? streak + 1 : 1;
    lastKill = clock;
    const combo = comboMult(streak, A);
    set({ kills: state.kills + 1, money: state.money + comboMoney(d.spec.reward, combo, A), score: state.score + d.spec.reward * combo, combo }, ev);
  }

  /** Arcade fine for harm to the town (charged in the 'damage' update that follows); summed up at the all-clear. */
  function fine(full) {
    const amount = fineDue(full, waveFined, A);
    waveFined += amount;
    state.money = Math.max(0, state.money - amount);
  }

  /** 0 open ground .. 1 dense housing around (x, z): AD avoids downing targets over it. */
  function groundRisk(x, z) {
    let w = 0;
    for (const b of city.near(x, z, 70)) if (!b.destroyed && Math.hypot(b.cx - x, b.cz - z) < 90) w += b.isApt ? 4 : 1;
    return Math.min(1, w / 10);
  }

  // casualties gathered while one blast damages buildings, reported together by impact()
  let hit = { killed: 0, injured: 0, building: null };
  /** A blast near the ground: people and cars within `radius` of it (the warhead's), and the casualties of the buildings it hit. */
  function impact(pos, radius = 30) {
    const street = traffic ? traffic.blast(pos, radius) : { killed: 0, injured: 0 };
    const rail = trains?.blast?.(pos, radius, effects) ?? { killed: 0, injured: 0 };
    const killed = hit.killed + street.killed + rail.killed, injured = hit.injured + street.injured + rail.injured;
    if (killed || injured) set({ killed: state.killed + killed, injured: state.injured + injured }, { type: 'casualties', killed, injured });
    if (killed || injured || hit.building) emergency?.report({ x: pos.x, z: pos.z, killed, injured, building: hit.building });
    hit = { killed: 0, injured: 0, building: null };
  }

  const collapsing = [];
  /** src: the blast { x, z, damage } — the warhead decides how the building comes down. */
  function damageBuilding(b, amount, src) {
    if (b.destroyed || amount <= 0) return;
    const frac = Math.min(1, amount / b.maxHp, Math.max(0, b.hp) / b.maxHp);
    const before = b.damage;
    b.hp -= amount;
    b.damage = b.hp <= 0 ? 1 : Math.min(1, 1 - b.hp / b.maxHp);
    // "city intact" counts homes lost: a building's people weighted by how badly it is damaged
    const popLost = state.popLost + b.pop * (b.damage - before);
    if (arcade() && state.waveActive) {
      fine(((popLost - state.popLost) / state.popTotal) * 100 * A.finePerPercent);
      if (b.hp <= 0) { streak = 0; state.combo = 1; } // a building brought down breaks the kill combo
    }
    // people at home: during an alarm most of them are in shelters
    const inside = b.pop * (state.waveActive ? 0.3 : 1);
    hit.injured += Math.round(inside * frac * 0.5 * Math.random());
    hit.killed += Math.round(inside * frac * 0.12 * Math.random());
    if (!hit.building || b.damage > hit.building.damage) hit.building = b;
    if (b.damage > 0.3 && !b.fire) b.fire = effects.addFire(b.cx, b.base + b.h * (1 - b.collapse * 0.8), b.cz, 0.5, Math.min(10, b.radius * 1.2));
    if (b.fire) b.fire.intensity = 0.3 + b.damage;
    if (b.hp <= 0) {
      b.destroyed = true;
      // a heavy warhead (or a big overkill) drops the building flat and throws it away from the blast;
      // a small one brings down only the upper floors. A short pause first, while the frame gives way.
      const power = Math.min(1, (src?.damage ?? 300) / 600 + (-b.hp / b.maxHp) * 0.5);
      const delay = 0.12 + Math.random() * 0.3;
      b.fall = { t: -delay, target: 0.5 + 0.5 * power, dust: 0 };
      city.shatter?.(b, src ?? null, power, delay); // the building breaks into pieces of itself (fracture.js)
      collapsing.push(b);
      // crews on the roof go down with the building
      for (const u of defenses.units) if (u.alive && u.y > b.base + 1 && pointInPolygon(u.x, u.z, b.flat)) defenses.blast({ x: u.x, y: u.y, z: u.z }, 3);
      effects.chunks(new THREE.Vector3(b.cx, b.base + b.h * 0.6, b.cz), 10, 1);
      set({ popLost, buildingsLost: state.buildingsLost + 1, buildingsHit: state.buildingsHit + (before === 0 ? 1 : 0) }, 'damage');
    } else set({ popLost, buildingsHit: state.buildingsHit + (before === 0 ? 1 : 0) }, 'damage');
    if ((state.popLost / state.popTotal) * 100 >= (arcade() ? A.losePercent : state.mode === 'pvp' ? CONFIG.pvp.losePercent : CONFIG.losePopulationPercent) && !state.gameOver) set({ gameOver: true });
    city.redraw(b);
  }

  function canPlace(type, x, z, self = null) {
    const spec = CONFIG.defenses[type];
    if (!spec) return 'Невідомий тип';
    if (state.gameOver) return 'Гру закінчено';
    if (!self && state.money < spec.cost) return 'Не вистачає грошей';
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > CONFIG.placeHalfSize || Math.abs(z) > CONFIG.placeHalfSize) return 'За межами карти';
    if (defenses.units.some((u) => u !== self && u.alive && Math.hypot(u.x - x, u.z - z) < CONFIG.minDefenseSpacing)) return 'Надто близько до іншої техніки';
    return null;
  }

  function place(type, x, z) {
    const err = canPlace(type, x, z);
    if (err) return err;
    defenses.place(type, x, z);
    set({ money: state.money - CONFIG.defenses[type].cost }, 'placed');
    return null;
  }

  /** What selling `u` returns: its price plus upgrades paid, in full before the first attack, half afterwards. */
  const refundOf = (u) => (!u.alive ? 0 : Math.round((u.spec.cost + (u.upgraded ?? 0)) * (state.wave === 0 ? 1 : CONFIG.sellRefund)));

  /** Sells a unit back: full price before the first attack, half afterwards; wrecks are only cleared. */
  function sell(u) {
    if (!defenses.units.includes(u)) return 'Засіб уже прибрано';
    const refund = refundOf(u);
    defenses.remove(u);
    set({ money: state.money + refund }, { type: 'sold', refund });
    return null;
  }

  /** Moves a unit to (x, z); it is out of action while redeploying. */
  /** Raises a unit to `level`: the upgraded spec, the EW cover ring grown with the reach. */
  function setLevel(u, level) {
    const base = CONFIG.defenses[u.type];
    u.level = level;
    u.spec = upgradedSpec(base, level);
    if (base.twin && level >= A.maxLevel) { u.spec = twinned(u.spec); u.twin?.(); }
    const k = u.spec.range / base.range;
    u.zone?.scale.set(k, 1, k);
  }
  /** Pay to raise a placed unit's level (reach, rate of fire, ammo). */
  function upgrade(u) {
    if (!u.alive) return 'Знищений засіб не прокачати';
    const level = u.level ?? 1, cost = upgradeCost(u.spec, level, A);
    if (cost === null) return 'Найвищий рівень';
    if (state.money < cost) return 'Не вистачає грошей';
    u.upgraded = (u.upgraded ?? 0) + cost;
    setLevel(u, level + 1);
    set({ money: state.money - cost }, { type: 'upgraded', level: u.level });
    return null;
  }
  /** Price of a quick repair of a broken unit, or null when it needs none (the crew fixes it for free, only slower). */
  const repairCost = (u) => (u.alive && u.broken > QUICK ? quickRepairCost(u.spec, u.broken, u.brokenMax) : null);
  function repair(u) {
    const cost = repairCost(u);
    if (cost === null) return 'Ремонт не потрібен';
    if (state.money < cost) return 'Не вистачає грошей';
    defenses.fix(u);
    set({ money: state.money - cost }, { type: 'repaired', cost });
    return null;
  }
  const nextUpgrade = (u) => (u.alive ? upgradeCost(CONFIG.defenses[u.type], u.level ?? 1, A) : null);

  /** Starts an arcade run instead of the usual defence (only before the first wave). */
  /** PvP (test): the town in pvp mode; the attacker starts with the first round's attack money. */
  function startPvp(money) {
    if (state.wave > 0 || state.waveActive) return 'PvP можна почати лише з нуля';
    set({ mode: 'pvp', attackMode: 'manual', ...(money != null && { money }) }, 'mode');
    return null;
  }
  /** PvP attacker: bring a building to the damage the defender's page reports (its fire and collapse come with it). */
  function syncBuilding(b, damage) {
    if (damage < b.damage - 0.01) { if (b.fire) { effects.removeFire?.(b.fire); b.fire = null; } city.rebuild?.(b); }
    if (damage > b.damage + 0.01) damageBuilding(b, (damage - b.damage) * b.maxHp + (damage >= 1 ? 1 : 0), null);
    hit = { killed: 0, injured: 0, building: null }; // casualties are counted on the defender's page
  }
  /** PvP attacker: show the defender's numbers. */
  let mirrored = false; // the attacker's page shows the defender's count of attackers in the air, not its own (none)
  const mirror = (patch) => { mirrored = true; set(patch, 'mirror'); };

  function startArcade() {
    if (state.wave > 0 || state.waveActive) return 'Аркаду можна почати лише з нуля';
    set({ mode: 'arcade', money: A.startMoney, attackMode: 'auto', score: 0, combo: 1 }, 'mode');
    return null;
  }

  function relocate(u, x, z) {
    if (!u.alive) return 'Знищений засіб не можна перемістити';
    const err = canPlace(u.type, x, z, u);
    if (err) return err;
    const dist = Math.hypot(u.x - x, u.z - z);
    defenses.relocate(u, x, z, state.wave === 0 && !state.waveActive ? 0 : CONFIG.redeployTime + dist / 15);
    set({}, 'moved');
    return null;
  }

  /** Validates and clamps a player-made attack plan (it comes from UI inputs). */
  function sanitizePlan(p) {
    const num = (v, lo, hi, def) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : def);
    return {
      ...Object.fromEntries(Object.entries(CONFIG.drones).map(([k, d]) => [k, Math.round(num(p[k], 0, d.max, 0))])),
      altitude: num(p.altitude, 30, 2000, 140),
      direction: num(p.direction, 0, 360, 90),
      dirs: Object.fromEntries(Object.keys(CONFIG.drones).filter((k) => Number.isFinite(+p.dirs?.[k])).map((k) => [k, num(p.dirs[k], 0, 360, 90)])), // PvP: a side per kind
      spread: num(p.spread, 0, 180, 40),
      interval: num(p.interval, 0.2, 10, 2),
      meshShare: num(p.meshShare, 0, 1, 0),
      crpaShare: num(p.crpaShare, 0, 1, 0),
      kit: Object.fromEntries(Object.keys(CONFIG.drones).filter((k) => p.kit?.[k]).map((k) => [k, { mesh: Math.round(num(p.kit[k].mesh, 0, 200, 0)), crpa: Math.round(num(p.kit[k].crpa, 0, 200, 0)) }])), // PvP: how many of a kind were bought with mesh / CRPA
      transitShare: num(p.transitShare, 0, 1, 0),
      targets: (Array.isArray(p.targets) ? p.targets : []).slice(0, 8)
        .filter((t) => Number.isFinite(t?.x) && Number.isFinite(t?.z)).map((t) => ({ x: t.x, z: t.z })),
    };
  }

  let queue = [], spawnTimer = 0, plan = null;
  /** The arcade's next wave, known ahead so the alert map can show where it comes from. */
  const nextPlan = () => arcadePlan(CONFIG.autoAttack(state.wave + 1), CONFIG.drones, A, state.wave + 1);
  function startWave(manualPlan) {
    if (state.waveActive || state.gameOver) return 'Атака вже триває';
    const wave = state.wave + 1;
    plan = arcade() ? nextPlan() : manualPlan ? sanitizePlan(manualPlan) : CONFIG.autoAttack(wave);
    lostAtStart = state.popLost; waveFined = 0;
    queue = Object.keys(CONFIG.drones).flatMap((k) => Array(plan[k] ?? 0).fill(k));
    if (!queue.length) return 'Немає жодного засобу атаки';
    for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    spawnTimer = 0;
    audio.siren();
    set({ wave, waveActive: true, lastPlan: plan, nextIn: 0 }, 'waveStart');
    return null;
  }

  /** Damaged homes the budget can rebuild now, cheapest first: { list, spent, popBack, all } (all: every damaged one). */
  function repairPlan(money = state.money) {
    const cost = (b) => Math.ceil(b.damage * (CONFIG.repairPerBuilding + b.pop * CONFIG.repairPerPerson));
    const all = city.buildings.filter((o) => o.damage > 0 && !collapsing.includes(o)).sort((p, q) => cost(p) - cost(q));
    const list = [];
    let spent = 0, popBack = 0;
    for (const b of all) {
      if (spent + cost(b) > money) break;
      spent += cost(b); popBack += b.pop * b.damage; list.push(b);
    }
    return { list, spent, popBack, all: all.length };
  }
  /** The player's call: rebuild what the budget allows, between waves. */
  function rebuild() {
    if (state.waveActive) return 'Відбудова — лише після відбою';
    const r = repairPlan();
    if (!r.all) return 'Руйнувань немає';
    if (!r.list.length) return 'Не вистачає грошей на відбудову';
    for (const b of r.list) {
      if (b.fire) { effects.removeFire?.(b.fire); b.fire = null; }
      if (city.rebuild) city.rebuild(b); else Object.assign(b, { hp: b.maxHp, damage: 0, destroyed: false, collapse: 0 });
    }
    set({ money: state.money - r.spent, popLost: Math.max(0, state.popLost - r.popBack) }, { type: 'rebuilt', spent: r.spent, count: r.list.length, left: r.all - r.list.length });
    return null;
  }

  function endWave() {
    defenses.resupply(); // the supply run: ammunition, spares, service
    const safe = 100 - (state.popLost / state.popTotal) * 100;
    const base = CONFIG.waveReward + Math.round(safe * CONFIG.rewardPerSafePercent);
    audio.allClear();
    if (!arcade()) {
      return set({ waveActive: false, money: state.money + base }, { type: 'waveEnd', reward: base });
    }
    // arcade: interest on what was saved (before this pay), a bonus for a wave with no hits, then a short break
    const interest = interestOn(state.money, A), clean = ((state.popLost - lostAtStart) / state.popTotal) * 100 < A.cleanBelow ? A.cleanBonus : 0, reward = base + interest + clean;
    set({ waveActive: false, money: state.money + reward, score: state.score + clean + 100 * state.wave, nextIn: A.breakSec },
      { type: 'waveEnd', reward, interest, clean, fines: Math.round(waveFined) });
  }

  function update(dt) {
    clock += dt;
    if (arcade() && !state.waveActive && state.nextIn > 0 && !state.gameOver) { // endless: the next wave comes by itself
      const left = Math.max(0, state.nextIn - dt);
      if (Math.ceil(left) !== Math.ceil(state.nextIn)) set({ nextIn: left }); else state.nextIn = left;
      if (left === 0) startWave();
    }
    if (state.waveActive && !state.gameOver) {
      spawnTimer -= dt;
      if (queue.length && spawnTimer <= 0) {
        drones.spawn(queue.pop(), plan);
        spawnTimer = plan.interval * (0.6 + Math.random() * 0.8);
      }
      if (!queue.length && !drones.list.length) endWave();
    }
    drones.update(dt);
    defenses.update(dt);
    emergency?.update(dt);
    city.updateDebris?.(dt);
    for (let i = collapsing.length - 1; i >= 0; i--) {
      const b = collapsing[i], f = (b.fall ??= { t: 0, target: 1, dust: 0 });
      f.t += dt;
      if (f.t <= 0) continue;
      // the roof falls almost freely (the floors below slow it a little), floor by floor down to the rubble
      b.collapse = Math.min(f.target, (0.5 * 9.8 * 0.7 * f.t * f.t) / Math.max(3, b.h * 0.8));
      const top = b.base + b.h * (1 - b.collapse * 0.8);
      if (b.fire) b.fire.y = top;
      if ((f.dust -= dt) <= 0) { // dust rolling out from the foot
        f.dust = 0.12;
        effects.dust(b.cx, b.base, b.cz, b.radius, 2 + Math.round(b.radius / 8));
      }
      if (!b.shattered) city.redraw(b);
      if (b.collapse >= f.target) {
        effects.dust(b.cx, b.base, b.cz, b.radius, 6 + Math.round(b.radius / 3)); // the final slump
        collapsing.splice(i, 1);
      }
    }
    if (state.enemies !== drones.list.length && !mirrored) set({ enemies: drones.list.length });
  }

  /** Back to a whole town with no weapons and no attackers, before the first wave (the main menu starts the next game). */
  function reset() {
    queue = []; plan = null; collapsing.length = 0;
    [...drones.list].forEach(drones.remove);
    [...defenses.units].forEach(defenses.remove);
    for (const b of city.buildings) {
      if (b.fire) { effects.removeFire?.(b.fire); b.fire = null; }
      if (b.damage > 0 || b.destroyed) { if (city.rebuild) city.rebuild(b); else Object.assign(b, { hp: b.maxHp, damage: 0, destroyed: false, collapse: 0 }); }
    }
    audio.stopSiren?.();
    clock = 0; lastKill = -1e9; streak = 0; lostAtStart = 0; waveFined = 0; mirrored = false;
    set(fresh(), 'reset');
  }

  const SAVED_STATE = ['money', 'wave', 'kills', 'killed', 'injured', 'escaped', 'buildingsHit', 'buildingsLost', 'popLost', 'attackMode'];
  /** Everything needed to continue later; only between waves (no drones in the air). */
  function snapshot() {
    if (state.waveActive || arcade() || state.mode === 'pvp') return null; // an arcade run or a PvP match is not saved: it is one go
    return {
      v: 1, buildings: city.buildings.length, at: Date.now(),
      state: Object.fromEntries(SAVED_STATE.map((k) => [k, state[k]])),
      units: defenses.units.filter((u) => u.alive).map((u) => ({ type: u.type, x: u.x, z: u.z, heading: u.root.rotation.y, kills: u.kills, level: u.level ?? 1 })),
      damaged: city.buildings.filter((b) => b.damage > 0).map((b) => [b.id, b.hp, b.damage]),
    };
  }
  /** Loads a snapshot; anything malformed is skipped or clamped rather than trusted. */
  function restore(snap) {
    if (!snap || snap.v !== 1 || typeof snap.state !== 'object') return false;
    const n = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
    const patch = {};
    for (const k of SAVED_STATE) {
      const v = snap.state[k];
      if (k === 'attackMode') { if (v === 'auto' || v === 'manual') patch[k] = v; continue; }
      const c = n(v, 0, k === 'popLost' ? state.popTotal : 1e9);
      if (c !== null) patch[k] = k === 'popLost' ? c : Math.round(c);
    }
    // buildings first: a unit saved on a roof of a now-ruined building must land on the rubble
    if (snap.buildings === city.buildings.length && Array.isArray(snap.damaged)) { // same town data: building ids match
      for (const row of snap.damaged) {
        const b = Array.isArray(row) ? city.buildings[row[0]] : null;
        const hp = n(row?.[1], -1e6, b?.maxHp ?? 0), dmg = n(row?.[2], 0, 1);
        if (!b || hp === null || dmg === null) continue;
        Object.assign(b, { hp, damage: dmg, destroyed: hp <= 0, collapse: hp <= 0 ? 1 : 0 });
        if (!(hp <= 0 && city.shatter?.(b, null, 1, 0, true))) city.redraw(b);
      }
    }
    for (const u of (Array.isArray(snap.units) ? snap.units : []).slice(0, 200)) {
      if (!CONFIG.defenses[u?.type] || !Number.isFinite(u.x) || !Number.isFinite(u.z) || Math.abs(u.x) > CONFIG.placeHalfSize || Math.abs(u.z) > CONFIG.placeHalfSize) continue;
      const unit = defenses.place(u.type, u.x, u.z, +u.heading || 0);
      unit.kills = Math.max(0, Math.round(+u.kills) || 0);
      const level = Math.min(A.maxLevel, Math.max(1, Math.round(+u.level) || 1));
      if (level > 1) { // what it paid comes from the rules, not the save
        for (let l = 1; l < level; l++) unit.upgraded = (unit.upgraded ?? 0) + upgradeCost(CONFIG.defenses[u.type], l, A);
        setLevel(unit, level);
      }
    }
    set(patch, 'loaded');
    return true;
  }

  return {
    snapshot, restore, reset,
    state, update, place, canPlace, startWave, nextPlan, sell, refundOf, relocate, upgrade, nextUpgrade, repair, repairCost, startArcade, startPvp, syncBuilding, mirror, repairPlan, rebuild,
    setSpeed: (speed) => set({ speed }),
    setAttackMode: (attackMode) => { if (!arcade()) set({ attackMode }); },
    onChange: (fn) => { listeners.add(fn); fn(state); },
    units: defenses.units,
    drones: drones.list,
    fpvs: defenses.fpvs,
    groundRisk,
    surfaceAt: drones.surfaceAt,
  };
}
