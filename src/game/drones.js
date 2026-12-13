// Enemy drones and cruise missiles: flight, navigation under jamming, mesh link, falling wreckage
// and blasts on the city.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { pointInPolygon } from '../lib/geo.js';
import { heightAt } from '../world/height.js';
import { enemyModel, screenMarker } from '../render/models.js';

// on-screen marker colour and size, engine sound, by enemy class
export const MARKER = { drone: ['#ff4a3a', 0.025], jet: ['#ff8a2a', 0.027], missile: ['#ffcf4a', 0.03], fpv: ['#ff4ad8', 0.02] };
const SOUND = { drone: 'shahed', jet: 'missile', missile: 'missile', fpv: 'fpv' }; // spec.sound overrides (molniya)
const tmp = new THREE.Vector3(), GOAL = new THREE.Vector3(), WANT = new THREE.Vector3();
const DEG = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);
// unusual paths (plan.cunning, arcade): around to a flank, low under the radar, or weaving
const TRICKS = { flank: 'обхід з флангу', low: 'низько, під радаром', zigzag: 'зигзаг' };
const SPOT_CHANCE = 0.35; // per look (every 0.5 s) that a drone takes an AD unit within spec.spot for its target

/** Rotates unit vector `dir` toward unit vector `want` by at most `maxAngle` radians (in place). */
export function steer(dir, want, maxAngle) {
  const angle = dir.angleTo(want);
  if (angle <= maxAngle || angle < 1e-6) return dir.copy(want);
  const axis = tmp.crossVectors(dir, want);
  if (axis.lengthSq() < 1e-10) axis.set(0, 1, 0);
  return dir.applyAxisAngle(axis.normalize(), maxAngle).normalize();
}

/** The spinning propellers of a model (Molniya-2 has two). */
function propsOf(obj) {
  const props = [];
  obj.traverse((o) => { if (o.name === 'prop') props.push(o); });
  return props;
}

/** Spawn point for an attack from compass bearing `deg` (0 = north, 90 = east). */
export function spawnPoint(deg, radius, altitude) {
  return new THREE.Vector3(Math.sin(deg * DEG) * radius, altitude, -Math.cos(deg * DEG) * radius);
}

export function createDrones({ scene, city, effects, audio, hooks }) {
  const list = [];
  let nextId = 1;
  // nothing stands higher than this above the ground next to it (+ slope): above it the roof check is skipped
  const ROOFS = city.buildings.reduce((m, b) => Math.max(m, b.top - b.base), 0) + 25;
  const hitsSurface = (p, ground, lift = 0) => p.y - ground < ROOFS && p.y <= surfaceAt(p.x, p.z) + lift;

  function pickBuilding() {
    const alive = city.buildings.filter((b) => !b.destroyed);
    for (let k = 0; k < 12; k++) {
      const b = alive[Math.floor(Math.random() * alive.length)];
      if (b.isApt || Math.random() < 0.3) return b;
    }
    return alive[0];
  }

  /** Height of whatever is under (x, z): roof of an intact building or the ground. */
  function surfaceAt(x, z) {
    let top = heightAt(x, z);
    for (const b of city.near(x, z, 1)) {
      if (pointInPolygon(x, z, b.flat)) top = Math.max(top, b.base + b.h * (1 - b.collapse * 0.8));
    }
    return top;
  }

  function spawn(kind, plan) {
    const spec = CONFIG.drones[kind], cls = spec.cls;
    const bearing = (plan.dirs?.[kind] ?? plan.direction) + (Math.random() - 0.5) * plan.spread;
    // some shaheds only cross the town high up on their way to another target
    const transit = cls === 'drone' && Math.random() < (plan.transitShare ?? 0);
    const altitude = transit ? 1500 + Math.random() * 3500
      : cls === 'missile' ? Math.min(spec.altitude, plan.altitude)
        : cls === 'drone' ? plan.altitude * (0.85 + Math.random() * 0.3) : spec.altitude * (0.8 + Math.random() * 0.4);
    let pos = spawnPoint(bearing, CONFIG.spawnRadius, altitude);
    let aim, label;
    // hunters (FPV, Molniya) go for what moves: people, cars, AD crews; launched a few km out from a relay
    const prey = (spec.prey && hooks.pickPrey?.(spec.prey)) || (!transit && Math.random() < (spec.trainShare ?? 0) && hooks.pickPrey?.(['train'])) || null;
    if (prey) {
      aim = prey.at(new THREE.Vector3());
      label = prey.label;
    } else if (transit) {
      aim = spawnPoint(bearing + 180 + (Math.random() - 0.5) * 50, CONFIG.spawnRadius * 1.3, altitude);
      label = 'Транзит: проліт через місто';
    } else if (plan.targets.length) {
      const t = plan.targets[(nextId - 1) % plan.targets.length];
      const jitter = 25; // salvo on one point still spreads a little
      aim = new THREE.Vector3(t.x + (Math.random() - 0.5) * jitter, 0, t.z + (Math.random() - 0.5) * jitter);
      aim.y = surfaceAt(aim.x, aim.z);
      label = 'Задана точка';
    } else {
      const b = pickBuilding();
      aim = new THREE.Vector3(b.cx, b.top, b.cz);
      label = b.isApt ? 'Багатоповерхівка' : 'Приватний сектор';
    }
    if (cls === 'fpv') pos = spawnPoint(bearing, spec.range, 0).add(aim).setY(heightAt(aim.x, aim.z) + altitude);
    const trick = !transit && Math.random() < (plan.cunning ?? 0) ? pickTrick(cls) : null;
    let via = null;
    if (trick === 'flank') { // a turning point off to the side or behind the target: it comes in from where nobody looks
      const side = bearing + (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 90);
      via = spawnPoint(side, 1500 + Math.random() * 1000, altitude).add(new THREE.Vector3(aim.x, 0, aim.z));
    }
    if (trick) label = `${label} · ${TRICKS[trick]}`;
    const obj = enemyModel(kind);
    const marker = screenMarker(...MARKER[cls]);
    obj.add(marker);
    obj.position.copy(pos);
    scene.add(obj);
    const linked = cls === 'drone' || cls === 'jet', kit = plan.kit?.[kind];
    list.push({
      id: nextId++, kind, spec, obj, marker, pos, speed: spec.speed, hp: spec.hp, altitude: trick === 'low' ? 45 : altitude, props: propsOf(obj),
      dir: new THREE.Vector3(aim.x - pos.x, 0, aim.z - pos.z).normalize(),
      aim, prey, targetLabel: label, state: 'cruise', transit, wobble: Math.random() * 10, via, zigzag: trick === 'zigzag',
      vel: new THREE.Vector3(), spin: new THREE.Vector3(), sound: audio.engine(spec.sound ?? SOUND[cls], pos),
      // PvP kit: exact counts bought (the queue is shuffled, so the first n of a kind is a random n); else a share
      mesh: linked && (kit ? kit.mesh-- > 0 : Math.random() < plan.meshShare),
      crpa: linked && (kit ? kit.crpa-- > 0 : Math.random() < plan.crpaShare),
      navErr: new THREE.Vector3(), driftAng: Math.random() * Math.PI * 2, navState: 'GNSS: норма', link: '—',
    });
  }

  function blast(pos, radius, damage, power) {
    effects.explosion(pos, power, pos.y < 30);
    for (const b of city.near(pos.x, pos.z, radius + 30)) {
      if (b.destroyed) continue;
      const inside = pointInPolygon(pos.x, pos.z, b.flat);
      const flat = inside ? 0 : Math.max(0, Math.hypot(b.cx - pos.x, b.cz - pos.z) - b.radius * 0.6);
      const d = Math.hypot(flat, Math.max(0, pos.y - b.top)); // a blast above the roof is that much further away
      if (d > radius) continue;
      hooks.damageBuilding(b, damage * (1 - d / radius), { x: pos.x, z: pos.z, damage });
    }
    hooks.blast(pos, radius);
    if (pos.y - surfaceAt(pos.x, pos.z) < 40) hooks.impact?.(pos, radius);
  }

  function remove(d) {
    d.sound.stop();
    scene.remove(d.obj);
    const i = list.indexOf(d);
    if (i >= 0) list.splice(i, 1);
    d.removed = true;
  }

  /** Called by weapons. Returns true when the hit downs the drone. */
  function damage(d, amount) {
    if (d.state === 'falling' || d.hp <= 0) return false;
    d.hp -= amount;
    if (d.hp > 0) return false;
    hooks.killed(d);
    d.marker.visible = false;
    effects.explosion(d.pos, 0.35, false);
    if (d.spec.cls === 'missile' && Math.random() < 0.5) { // warhead detonates in the air
      effects.explosion(d.pos, 1.2, false);
      effects.chunks(d.pos, 6, 0.6);
      remove(d);
      return true;
    }
    d.state = 'falling';
    d.navState = 'Збито';
    d.vel.copy(d.dir).multiplyScalar(d.speed * 0.7);
    d.spin.set(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 6 - 3);
    d.sound.stop(); // engine dies when hit
    d.sound = { update() {}, stop() {} };
    return true;
  }

  /** GNSS jamming makes the drone think it is somewhere else; the mesh link can correct that. */
  function navigate(d, dt) {
    const J = CONFIG.jamming;
    const nav = d.spec.nav;
    if (nav === 'ins') { d.navState = 'Інерціальна + рельєф'; d.link = 'автономна'; return; }
    if (nav === 'fiber') { d.navState = 'Оператор по оптоволокну'; d.link = 'оптоволокно: РЕБ не діє'; return; }
    if (nav === 'rf') {
      d.link = 'радіоканал';
      d.navState = 'Оператор по радіо';
      if (hooks.jammedAt(d.pos, 'rf')) { // control and video jammed: the operator loses it and it crashes
        d.navState = 'Зв’язок подавлено РЕБ';
        damage(d, 999);
      }
      return;
    }
    const gnssJam = hooks.jammedAt(d.pos, 'gnss');
    const meshJam = d.mesh && hooks.jammedAt(d.pos, 'mesh');
    const linkUp = d.mesh && !meshJam;
    d.link = !d.mesh ? 'немає модема' : linkUp ? 'mesh: зв’язок є' : 'mesh: зв’язок втрачено';
    if (gnssJam && !linkUp) {
      d.driftAng += (Math.random() - 0.5) * 0.6 * dt;
      const rate = d.crpa ? J.crpaDriftSpeed : J.driftSpeed;
      d.navErr.x += Math.cos(d.driftAng) * rate * dt;
      d.navErr.z += Math.sin(d.driftAng) * rate * dt;
      d.navState = `GNSS подавлено${d.crpa ? ' (CRPA)' : ''}, похибка ${Math.round(d.navErr.length())} м`;
    } else {
      d.navErr.multiplyScalar(Math.exp(-0.25 * dt)); // fix reacquired: slowly correct the course
      d.navState = gnssJam ? 'GNSS подавлено, корекція через mesh' : 'GNSS: норма';
    }
  }

  function startDive(d) {
    d.state = 'dive';
    if (!d.mesh || hooks.jammedAt(d.pos, 'mesh') || Math.random() > CONFIG.jamming.operatorRetarget) return;
    const unit = hooks.nearestUnit(d.aim, 1500);
    if (unit) {
      d.aim.set(unit.x, unit.y + 2, unit.z);
      d.targetLabel = `Перенацілено оператором: ${unit.spec.short}`;
    }
  }

  /** A trick that suits the class: FPVs start close, so they can only weave; missiles already fly low. */
  function pickTrick(cls) {
    const ok = cls === 'fpv' ? ['zigzag'] : cls === 'missile' ? ['flank', 'zigzag'] : ['flank', 'low', 'zigzag'];
    return ok[Math.floor(Math.random() * ok.length)];
  }

  /** On its way the drone looks around; an AD unit within spec.spot becomes its target (not every look: it may miss it). */
  function spotUnit(d) {
    d.spotIn = 0.5;
    const u = hooks.nearestUnit(d.pos, d.spec.spot);
    if (!u || Math.random() > SPOT_CHANCE) return;
    d.onUnit = true;
    d.prey = { label: `Атакує засіб ППО: ${u.spec.short}`, alive: () => u.alive, at: (v) => v.set(u.x, u.y + 1.5, u.z) };
    d.prey.at(d.aim);
    d.targetLabel = d.prey.label;
  }

  function update(dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i];
      const spec = d.spec;
      if (d.state === 'falling') {
        d.vel.y -= CONFIG.gravity * dt;
        d.vel.multiplyScalar(Math.exp(-0.15 * dt));
        d.pos.addScaledVector(d.vel, dt);
        d.obj.rotation.x += d.spin.x * dt; d.obj.rotation.y += d.spin.y * dt; d.obj.rotation.z += d.spin.z * dt;
        d.obj.position.copy(d.pos);
        effects.trail(d.pos, 'wreck');
        if (hitsSurface(d.pos, heightAt(d.pos.x, d.pos.z))) {
          const live = Math.random() < 0.35; // wreckage may still carry the warhead
          blast(d.pos, spec.blastRadius * (live ? 0.8 : 0.3), spec.blastDamage * (live ? 0.6 : 0.1), live ? 0.9 : 0.4);
          remove(d);
        }
        continue;
      }

      navigate(d, dt);
      if (d.state === 'falling') continue; // EW cut its link
      if (spec.spot && d.state === 'cruise' && !d.transit && !d.pilotDir && !d.onUnit && (d.spotIn = (d.spotIn ?? 0) - dt) <= 0) spotUnit(d);
      if (d.prey) { if (d.prey.alive()) d.prey.at(d.aim); else d.prey = null; } // the operator follows a moving target
      // where the drone will really go: its own (possibly wrong) idea of the target
      const goal = GOAL.copy(d.via ?? d.aim).sub(d.navErr);
      const flat = Math.hypot(goal.x - d.pos.x, goal.z - d.pos.z);
      if (d.via && (flat < 250 || d.onUnit)) d.via = null; // turned the corner (or found an AD unit): now for the target
      if (d.transit && d.pos.x * d.dir.x + d.pos.z * d.dir.z > 0 && Math.hypot(d.pos.x, d.pos.z) > CONFIG.spawnRadius * 1.05) {
        remove(d); // flew on past the town
        hooks.escaped?.(d);
        continue;
      }
      if (!d.transit && !d.via && d.state === 'cruise' && flat < Math.max(spec.diveDist * 0.4, d.altitude * 3.5)) startDive(d);
      const diving = d.state === 'dive';
      d.wobble += dt;
      // cruise missiles hug the terrain; drones hold their altitude but never below 40 m above ground
      const ground = heightAt(d.pos.x, d.pos.z);
      const hug = d.spec.cls === 'missile' || d.spec.cls === 'fpv';
      // FPVs hop over roofs on the way (surfaceAt), missiles follow the terrain
      const cruiseY = (hug ? (d.spec.cls === 'fpv' ? surfaceAt(d.pos.x, d.pos.z) : ground) + d.altitude : Math.max(d.altitude, ground + 40)) + Math.sin(d.wobble * 0.7) * 4;
      const want = diving
        ? WANT.copy(goal).sub(d.pos).normalize()
        : WANT.set(goal.x - d.pos.x, (cruiseY - d.pos.y) * 8, goal.z - d.pos.z).normalize();
      if (d.zigzag && !diving) WANT.applyAxisAngle(UP, Math.sin(d.wobble * 0.6) * 0.7).normalize(); // weaves ±40° off its course
      if (d.pilotDir) d.dir.copy(d.pilotDir); // flown by the player (fpvPilot.js)
      else steer(d.dir, want, spec.turnRate * (diving ? 3 : 1) * dt);
      d.speed = spec.speed * (diving ? 1.45 : 1);
      d.pos.addScaledVector(d.dir, d.speed * dt);
      d.obj.position.copy(d.pos);
      d.sound.update(d.pos);
      d.obj.lookAt(tmp.copy(d.pos).sub(d.dir)); // Object3D.lookAt turns +z to the point; models face -z
      d.obj.rotateZ(Math.sin(d.wobble * 0.9) * 0.08);
      for (const p of d.props) p.rotation[p.userData.axis ?? (d.spec.cls === 'fpv' ? 'y' : 'z')] += dt * 60;
      if ((d.spec.cls === 'missile' || d.spec.cls === 'jet') && Math.random() < 0.6) effects.trail(tmp.copy(d.pos).addScaledVector(d.dir, -4), 'missile');
      d.distToTarget = Math.hypot(d.aim.x - d.pos.x, d.aim.z - d.pos.z);
      d.eta = d.transit ? Infinity : d.distToTarget / d.speed;

      if (d.pilotDir && hitsSurface(d.pos, ground, 0.5)) { // the player's crash is a show only: the town is not hit
        effects.explosion(d.pos, 1.2, true);
        d.crashed = true;
        remove(d);
      } else if (hitsSurface(d.pos, ground, 0.5) || (diving && d.pos.distanceTo(goal) < 2)) {
        blast(d.pos, spec.blastRadius, spec.blastDamage, { missile: 2, jet: 1.5, drone: 1.2, fpv: 0.4 }[spec.cls]);
        remove(d);
      }
    }
  }

  return { list, spawn, update, damage, blast, surfaceAt, remove };
}
