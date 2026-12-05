// Game rules: money, attacks (automatic or planned by the player), building damage,
// placement validation, win/lose.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { pointInPolygon } from '../lib/geo.js';
import { createDrones } from './drones.js';
import { createDefenses } from './defenses.js';
import { silentAudio } from '../audio/sound.js';

export function createGame({ scene, city, effects, audio = silentAudio, conditions, traffic = null, emergency = null }) {
  const listeners = new Set();
  const state = {
    money: CONFIG.startMoney, wave: 0, waveActive: false, enemies: 0, kills: 0, gameOver: false, speed: 1,
    popTotal: city.buildings.reduce((s, b) => s + b.pop, 0), popLost: 0, buildingsLost: 0,
    attackMode: 'auto', // 'auto' | 'manual'
    killed: 0, injured: 0, escaped: 0, buildingsHit: 0,
  };
  const emit = (event) => listeners.forEach((fn) => fn(state, event));
  const set = (patch, event) => { Object.assign(state, patch); emit(event); };

  let defenses = null;
  const drones = createDrones({
    scene, city, effects, audio,
    hooks: {
      damageBuilding,
      killed: (d) => set({ kills: state.kills + 1, money: state.money + d.spec.reward }),
      blast: (pos, r) => defenses.blast(pos, r),
      impact,
      escaped: () => set({ escaped: state.escaped + 1 }),
      jammedAt: (pos, jam) => defenses.jammedAt(pos, jam),
      pickUnit: () => {
        const alive = defenses.units.filter((u) => u.alive && u.spec.kind !== 'ew');
        return alive.length ? alive[Math.floor(Math.random() * alive.length)] : null;
      },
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
  });

  /** 0 open ground .. 1 dense housing around (x, z): AD avoids downing targets over it. */
  function groundRisk(x, z) {
    let w = 0;
    for (const b of city.near(x, z, 70)) if (!b.destroyed && Math.hypot(b.cx - x, b.cz - z) < 90) w += b.isApt ? 4 : 1;
    return Math.min(1, w / 10);
  }

  // casualties gathered while one blast damages buildings, reported together by impact()
  let hit = { killed: 0, injured: 0, building: null };
  function impact(pos) {
    const street = traffic ? traffic.blast(pos, 30) : { killed: 0, injured: 0 };
    const killed = hit.killed + street.killed, injured = hit.injured + street.injured;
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
      b.fall = { t: -(0.12 + Math.random() * 0.3), target: 0.5 + 0.5 * power, dust: 0 };
      if (src) {
        const dx = b.cx - src.x, dz = b.cz - src.z, l = Math.hypot(dx, dz) || 1;
        const lean = b.h * (0.04 + 0.18 * power) * (0.6 + Math.random() * 0.4);
        b.lean = { x: (dx / l) * lean, z: (dz / l) * lean };
      }
      collapsing.push(b);
      // crews on the roof go down with the building
      for (const u of defenses.units) if (u.alive && u.y > b.base + 1 && pointInPolygon(u.x, u.z, b.flat)) defenses.blast({ x: u.x, y: u.y, z: u.z }, 3);
      effects.chunks(new THREE.Vector3(b.cx, b.base + b.h * 0.6, b.cz), 10, 1);
      set({ popLost, buildingsLost: state.buildingsLost + 1, buildingsHit: state.buildingsHit + (before === 0 ? 1 : 0) }, 'damage');
    } else set({ popLost, buildingsHit: state.buildingsHit + (before === 0 ? 1 : 0) }, 'damage');
    if ((state.popLost / state.popTotal) * 100 >= CONFIG.losePopulationPercent && !state.gameOver) set({ gameOver: true });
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

  /** Sells a unit back: full price before the first attack, half afterwards; wrecks are only cleared. */
  function sell(u) {
    if (!defenses.units.includes(u)) return 'Засіб уже прибрано';
    const refund = !u.alive ? 0 : Math.round(u.spec.cost * (state.wave === 0 ? 1 : CONFIG.sellRefund));
    defenses.remove(u);
    set({ money: state.money + refund }, { type: 'sold', refund });
    return null;
  }

  /** Moves a unit to (x, z); it is out of action while redeploying. */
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
      spread: num(p.spread, 0, 180, 40),
      interval: num(p.interval, 0.2, 10, 2),
      meshShare: num(p.meshShare, 0, 1, 0),
      crpaShare: num(p.crpaShare, 0, 1, 0),
      transitShare: num(p.transitShare, 0, 1, 0),
      targets: (Array.isArray(p.targets) ? p.targets : []).slice(0, 8)
        .filter((t) => Number.isFinite(t?.x) && Number.isFinite(t?.z)).map((t) => ({ x: t.x, z: t.z })),
    };
  }

  let queue = [], spawnTimer = 0, plan = null;
  function startWave(manualPlan) {
    if (state.waveActive || state.gameOver) return 'Атака вже триває';
    const wave = state.wave + 1;
    plan = manualPlan ? sanitizePlan(manualPlan) : CONFIG.autoAttack(wave);
    queue = Object.keys(CONFIG.drones).flatMap((k) => Array(plan[k] ?? 0).fill(k));
    if (!queue.length) return 'Немає жодного засобу атаки';
    for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    spawnTimer = 0;
    audio.siren();
    set({ wave, waveActive: true, lastPlan: plan }, 'waveStart');
    return null;
  }

  function endWave() {
    const safe = 100 - (state.popLost / state.popTotal) * 100;
    const reward = CONFIG.waveReward + Math.round(safe * CONFIG.rewardPerSafePercent);
    audio.allClear();
    set({ waveActive: false, money: state.money + reward }, { type: 'waveEnd', reward });
  }

  function update(dt) {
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
    for (let i = collapsing.length - 1; i >= 0; i--) {
      const b = collapsing[i], f = (b.fall ??= { t: 0, target: 1, dust: 0 });
      f.t += dt;
      if (f.t <= 0) continue;
      // the roof falls almost freely (the floors below slow it a little), floor by floor down to the rubble
      b.collapse = Math.min(f.target, (0.5 * 9.8 * 0.7 * f.t * f.t) / Math.max(3, b.h * 0.8));
      const top = b.base + b.h * (1 - b.collapse * 0.8);
      if (b.fire) b.fire.y = top;
      if ((f.dust -= dt) <= 0) { // dust rolling out from the foot, pieces breaking off the top
        f.dust = 0.12;
        effects.dust(b.cx, b.base, b.cz, b.radius, 2 + Math.round(b.radius / 8));
        if (Math.random() < 0.5) effects.chunks(new THREE.Vector3(b.cx + (Math.random() - 0.5) * b.radius, top, b.cz + (Math.random() - 0.5) * b.radius), 2, 0.4);
      }
      city.redraw(b);
      if (b.collapse >= f.target) {
        effects.dust(b.cx, b.base, b.cz, b.radius, 6 + Math.round(b.radius / 3)); // the final slump
        collapsing.splice(i, 1);
      }
    }
    if (state.enemies !== drones.list.length) set({ enemies: drones.list.length });
  }

  const SAVED_STATE = ['money', 'wave', 'kills', 'killed', 'injured', 'escaped', 'buildingsHit', 'buildingsLost', 'popLost', 'attackMode'];
  /** Everything needed to continue later; only between waves (no drones in the air). */
  function snapshot() {
    if (state.waveActive) return null;
    return {
      v: 1, buildings: city.buildings.length, at: Date.now(),
      state: Object.fromEntries(SAVED_STATE.map((k) => [k, state[k]])),
      units: defenses.units.filter((u) => u.alive).map((u) => ({ type: u.type, x: u.x, z: u.z, heading: u.root.rotation.y, kills: u.kills })),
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
        city.redraw(b);
      }
    }
    for (const u of (Array.isArray(snap.units) ? snap.units : []).slice(0, 200)) {
      if (!CONFIG.defenses[u?.type] || !Number.isFinite(u.x) || !Number.isFinite(u.z) || Math.abs(u.x) > CONFIG.placeHalfSize || Math.abs(u.z) > CONFIG.placeHalfSize) continue;
      defenses.place(u.type, u.x, u.z, +u.heading || 0).kills = Math.max(0, Math.round(+u.kills) || 0);
    }
    set(patch, 'loaded');
    return true;
  }

  return {
    snapshot, restore,
    state, update, place, canPlace, startWave, sell, relocate,
    setSpeed: (speed) => set({ speed }),
    setAttackMode: (attackMode) => set({ attackMode }),
    onChange: (fn) => { listeners.add(fn); fn(state); },
    units: defenses.units,
    drones: drones.list,
    fpvs: defenses.fpvs,
    groundRisk,
    surfaceAt: drones.surfaceAt,
  };
}
