// Air defence and EW units. Behaviour depends on spec.kind:
//   gun      ballistic rounds with lead + drop compensation (AK, MG, ZU-23-2, Gepard)
//   missile  guided interceptors with proportional navigation (MANPADS, SAM, Patriot)
//   drone    FPV interceptor drones flown from a van
//   ew       jams GNSS or the mesh link inside its radius
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { interceptTime, segmentPointDist2 } from '../lib/geo.js';
import { interceptorModel, screenMarker, rangeRing } from '../render/models.js';
import { AD_MODELS, quadModel, jetDroneModel, SEARCH_BEAM } from '../render/adModels.js';
import { steer } from './drones.js';
import { heightAt } from '../world/height.js';
import { breakOdds, QUICK } from './reliability.js';

const G = CONFIG.gravity;
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
const arr = (v) => [v.x, v.y, v.z];

/** Turn `angle` toward `target` by at most `max` (radians, wraps around). */
function approach(angle, target, max) {
  let d = ((target - angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  d = Math.max(-max, Math.min(max, d));
  return angle + d;
}
const angleErr = (a, b) => Math.abs(approach(0, a - b, 9));

/**
 * conditions(spec) → { range, grounded, notes }: what time of day and weather leave of the unit's reach.
 * impact(pos, radius, damage): something of ours fell on the city (failed missile, interceptor debris).
 */
export function createDefenses({ scene, drones, effects, audio, conditions = (s) => ({ range: s.range, grounded: false, notes: [] }), impact = () => {}, groundRisk = () => 0, surfaceAt = heightAt, notify = () => {}, lost = () => {} }) {
  const units = [];
  const bullets = [];
  const missiles = [];
  const fpvs = [];
  let nextId = 1;

  const MAX_TRACERS = 800;
  const tracerPos = new Float32Array(MAX_TRACERS * 6);
  const tracerGeo = new THREE.BufferGeometry();
  tracerGeo.setAttribute('position', new THREE.BufferAttribute(tracerPos, 3).setUsage(THREE.DynamicDrawUsage));
  const tracers = new THREE.LineSegments(tracerGeo, new THREE.LineBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  tracers.frustumCulled = false;
  scene.add(tracers);

  function place(type, x, z, heading = Math.random() * Math.PI * 2) {
    const spec = CONFIG.defenses[type];
    const model = AD_MODELS[spec.model](spec.color);
    const y = surfaceAt(x, z); // ground or a roof
    model.root.position.set(x, y, z);
    model.root.rotation.y = heading;
    model.root.add(screenMarker(spec.kind === 'ew' ? spec.color : '#6fd3ff', 0.018).translateY(8));
    scene.add(model.root);
    const u = {
      id: nextId++, type, spec, ...model, x, y, z, alive: true, cooldown: 0, shots: 0, kills: 0,
      ammo: spec.salvo ?? 0, reload: 0, stock: spec.stock ?? 0, rebuild: 0, target: null, status: 'Чергування',
      rounds: spec.mag ?? 0, jammed: 0, lock: 0, misfires: 0, failures: 0,
      reserve: spec.reserve ?? 0, spare: spec.spare ?? 0, broken: 0, brokenMax: 0, worn: 0, breakdowns: 0,
    };
    if (spec.kind === 'ew') {
      u.zone = rangeRing(spec.range, spec.color);
      u.zone.position.set(x, y + 0.6, z);
      scene.add(u.zone);
    }
    units.push(u);
    return u;
  }

  function destroy(u) {
    if (!u.alive) return;
    u.alive = false;
    u.status = 'Знищено';
    if (u.zone) scene.remove(u.zone);
    effects.explosion(u.root.position.clone().setY(u.y + 2), 0.8, true);
    u.root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material === SEARCH_BEAM) { o.visible = false; return; } // the MVG searchlight goes out with the crew
      o.material = o.material.clone();
      o.material.color?.multiplyScalar(0.25);
    });
    lost(u);
  }

  /** Takes a unit off the map (sold). Its interceptors still in the air are lost with the link. */
  function remove(u) {
    scene.remove(u.root);
    if (u.zone) scene.remove(u.zone);
    u.alive = false;
    u.removed = true;
    const i = units.indexOf(u);
    if (i >= 0) units.splice(i, 1);
  }

  /** Moves a unit: it packs up, drives over and deploys again (out of action for `downtime` s). */
  function relocate(u, x, z, downtime) {
    const y = surfaceAt(x, z);
    Object.assign(u, { x, y, z, moving: downtime, target: null, locked: null });
    u.root.position.set(x, y, z);
    u.zone?.position.set(x, y + 0.6, z);
  }

  let jamTick = -1, jammers = []; // the working jammers, listed once per step
  /** Is (x, y, z) inside an active jammer of the given type? */
  function jammedAt(pos, jam) {
    if (jamTick !== tick) { jamTick = tick; jammers = units.filter((u) => u.spec.jam && u.alive && !(u.moving > 0) && !(u.broken > 0)); }
    return jammers.some((u) => u.spec.jam === jam && Math.hypot(u.x - pos.x, u.z - pos.z) < u.spec.range);
  }

  function canEngage(u, d, from) {
    if (d.state === 'falling') return false;
    const s = u.spec;
    if (s.targets && !s.targets.includes(d.spec.cls)) return false;
    if (s.drone && d.speed > s.drone.speed) return false; // an interceptor quad cannot catch a jet or a missile
    if (s.maxSpeed && d.speed > s.maxSpeed) return false; // a cheap gun cannot lead a fast target
    if (s.maxAlt && d.pos.y > s.maxAlt) return false;
    // radar systems struggle with very low targets (ground clutter) unless they are close
    if (s.minAlt && d.pos.y < s.minAlt && d.pos.distanceTo(from) > 1500) return false;
    // a piston-engined shahed is a weak heat source: IR seekers lock it only up close
    const range = u.env.range * (s.irVsShahed && d.spec.cls === 'drone' ? s.irVsShahed : 1);
    return d.pos.distanceTo(from) <= range && d.pos.y - heightAt(d.pos.x, d.pos.z) > 5;
  }

  /** Crew reaction: a new target needs `reaction` seconds of tracking before the first shot. */
  function tracking(u, target, dt) {
    if (target !== u.locked) { u.locked = target; u.lock = 0; }
    u.lock += dt;
    // a crew already in action re-targets much faster than one woken by the alarm
    const ok = u.lock >= (u.spec.reaction ?? 0) * (u.hot > 0 ? 0.3 : 1);
    if (ok) u.hot = 20;
    return ok;
  }

  /** Random stoppage (jammed round, launcher fault). Returns true while the unit is out of action. */
  function stoppage(u, dt) {
    if (u.jammed <= 0) return false;
    u.jammed -= dt;
    u.status = `${u.spec.kind === 'gun' ? 'Затримка при стрільбі' : 'Збій пускової'}, усунення ${Math.ceil(u.jammed)} с`;
    return true;
  }
  function maybeJam(u) {
    if (Math.random() < (u.spec.jamChance ?? 0)) { u.jammed = u.spec.jamTime; u.misfires++; }
  }

  /** A breakdown, rarer the dearer the system and likelier the more it has fired since the last service. */
  function maybeBreak(u) {
    u.worn++;
    if (Math.random() >= breakOdds(u.spec, u.worn)) return;
    u.broken = u.brokenMax = u.spec.repairTime ?? 60;
    u.breakdowns++;
    u.target = null; u.locked = null;
    notify(`${u.spec.short}: несправність, екіпаж ремонтує ~${Math.round(u.broken)} с`);
  }

  let tick = 0;
  /** How bad it is for the city if this target is downed right now: 0 open ground .. 1 dense housing. */
  function riskOf(d) {
    if (d.riskTick !== undefined && tick - d.riskTick < 20) return d.risk;
    // wreckage keeps ~70% of its speed and falls for roughly sqrt(2h/g) seconds (a bit longer with drag)
    const t = Math.min(40, Math.sqrt((2 * Math.max(d.pos.y, 1)) / G) * 1.3);
    const v = d.speed * 0.7 * t;
    d.risk = groundRisk(d.pos.x + d.dir.x * v, d.pos.z + d.dir.z * v);
    d.riskTick = tick;
    return d.risk;
  }

  /**
   * Picks what to shoot so the city suffers least: urgent attackers first, and targets over housing
   * are left until they cross open ground — unless they are about to strike (then wreckage is the lesser evil).
   */
  function chooseTarget(u, from, engagedBy) {
    let best = null, bestScore = Infinity;
    u.holding = false;
    for (const d of drones.list) {
      if (!canEngage(u, d, from)) continue;
      const risk = riskOf(d);
      const urgent = d.eta < 25;
      if (risk > 0.5 && !urgent) { u.holding = true; continue; }
      const engaged = engagedBy ? engagedBy.filter((m) => m.target === d).length : 0;
      const score = d.pos.distanceTo(from) + engaged * 2500 + (d.spec.cls === 'missile' || d.spec.cls === 'jet' ? -800 : 0)
        + risk * 1500 + (urgent ? -2000 + d.eta * 60 : 0) + (d.transit ? 1500 : 0);
      if (score < bestScore) { best = d; bestScore = score; }
    }
    return best;
  }
  /** Stays on the current target while it can still be engaged: a switch restarts the crew's tracking. */
  function keepTarget(u, from, engagedBy) {
    const d = u.target;
    if (!d || !drones.list.includes(d) || !canEngage(u, d, from) || (riskOf(d) > 0.5 && !(d.eta < 25))) u.target = chooseTarget(u, from, engagedBy);
    return u.target;
  }
  const idle = (u, extra) => (u.holding ? 'Утримання вогню: під ціллю житлова забудова' : `Пошук цілі${extra}`);

  function aimAngles(u, dir) {
    const worldYaw = Math.atan2(-dir.x, -dir.z);
    return [worldYaw - u.root.rotation.y, Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1))];
  }

  /**
   * MVG searchlight: sweeps the sky until the gun has a target, then swings onto it and holds it.
   * Returns true while the target is lit. At night the gunner fires only at a lit target.
   */
  function updateLight(u, dt) {
    const L = u.light;
    const d = u.target && drones.list.includes(u.target) ? u.target : null;
    let yaw, pitch;
    if (d) [yaw, pitch] = aimAngles(u, d.pos.clone().sub(L.pitch.getWorldPosition(new THREE.Vector3())).normalize());
    else {
      u.sweep = (u.sweep ?? Math.random() * 20) + dt;
      yaw = (u.sweep * 0.3 + Math.sin(u.sweep * 0.9) * 0.5) % (Math.PI * 2); // a slow circle with a swing
      pitch = 0.4 + 0.2 * Math.sin(u.sweep * 0.7);
    }
    L.yaw.rotation.y = approach(L.yaw.rotation.y, yaw, 1.4 * dt);
    L.pitch.rotation.x = approach(L.pitch.rotation.x, pitch, 1.4 * dt);
    return !!d && angleErr(yaw, L.yaw.rotation.y) + Math.abs(pitch - L.pitch.rotation.x) < 0.04;
  }

  function updateGun(u, dt) {
    const s = u.spec;
    const lit = u.light ? updateLight(u, dt) : true;
    const dark = u.light && SEARCH_BEAM.visible; // main.js shows the beam at night
    if (u.dish) u.dish.rotation.y += dt * 3;
    u.cooldown -= dt;
    if (stoppage(u, dt)) return;
    if (u.rounds <= 0) {
      if (u.reserve <= 0) { u.status = 'Боєкомплект вичерпано, чекаємо підвозу'; u.target = null; return; }
      u.reload -= dt;
      u.status = `Перезаряджання ${Math.ceil(u.reload)} с`;
      if (u.reload <= 0) { u.rounds = Math.min(s.mag, u.reserve); u.reserve -= u.rounds; }
      return;
    }
    const muzzle = u.muzzle.getWorldPosition(new THREE.Vector3());
    keepTarget(u, muzzle);
    if (!u.target) { u.status = idle(u, ` · ${Math.round(u.env.range)} м`); u.locked = null; return; }
    const d = u.target;
    const vel = tmpB.copy(d.dir).multiplyScalar(d.speed);
    const t = interceptTime(arr(muzzle), arr(d.pos), arr(vel), s.muzzleSpeed);
    if (t === null) return;
    const aim = d.pos.clone().addScaledVector(vel, t).add(new THREE.Vector3(0, 0.5 * G * t * t, 0)).sub(muzzle).normalize();
    const [yaw, pitch] = aimAngles(u, aim);
    u.yaw.rotation.y = approach(u.yaw.rotation.y, yaw, s.turnRate * dt);
    u.pitch.rotation.x = approach(u.pitch.rotation.x, pitch, s.turnRate * dt);
    const ready = tracking(u, d, dt) && (lit || !dark);
    u.status = `${ready ? 'Вогонь' : dark && !lit ? 'Прожектор шукає ціль' : 'Наведення'}: ${d.spec.name}, ${Math.round(d.pos.distanceTo(muzzle))} м`;
    if (!ready || angleErr(yaw, u.yaw.rotation.y) + Math.abs(pitch - u.pitch.rotation.x) > 0.05 || u.cooldown > 0) return;
    u.shots++;
    u.rounds--;
    if (u.rounds <= 0) u.reload = s.magReload;
    const burstEnd = u.shots % s.burst === 0;
    u.cooldown = burstEnd ? s.burstPause : s.fireInterval;
    if (burstEnd) { maybeJam(u); maybeBreak(u); }
    for (let k = 0; k < (s.pellets ?? 1); k++) { // a shotgun fires a cloud of pellets
      const jitter = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2 * s.spread);
      const dir = aim.clone().add(jitter).normalize();
      bullets.push({ p: muzzle.clone(), v: dir.multiplyScalar(s.muzzleSpeed), life: (s.range / s.muzzleSpeed) * 1.6, tracer: k === 0 && u.shots % s.tracerEvery === 0, dmg: s.damage, unit: u, burst: s.airburst ?? 0 });
    }
    effects.muzzleFlash(muzzle);
    audio.gunshot(muzzle, s.sound[0], s.sound[1]);
  }

  function updateMissileUnit(u, dt) {
    const s = u.spec;
    if (u.dish && s.model === 'sam') u.dish.rotation.y += dt * 2.5;
    if (u.ammo <= 0) {
      if (u.spare <= 0) { u.status = 'Ракети закінчились, чекаємо підвозу'; return; }
      u.reload -= dt;
      u.status = `Перезаряджання ${Math.ceil(u.reload)} с`;
      if (u.reload <= 0) { u.ammo = Math.min(s.salvo, u.spare); u.spare -= u.ammo; }
      return;
    }
    u.cooldown -= dt;
    if (stoppage(u, dt)) return;
    const muzzle = u.muzzle.getWorldPosition(new THREE.Vector3());
    const target = keepTarget(u, muzzle, missiles);
    if (!target) { u.status = idle(u, ` · ракет: ${u.ammo}`); u.locked = null; return; }
    const ready = tracking(u, target, dt);
    u.status = `${ready ? 'Пуск' : 'Захоплення'}: ${target.spec.name}, ${(target.pos.distanceTo(muzzle) / 1000).toFixed(1)} км`;
    const flat = tmpA.copy(target.pos).sub(muzzle).setY(0).normalize();
    const [yaw] = aimAngles(u, flat);
    u.yaw.rotation.y = approach(u.yaw.rotation.y, yaw, s.turnRate * dt);
    u.pitch.rotation.x = approach(u.pitch.rotation.x, s.model === 'manpadsTeam' ? 0.5 : 0.75, s.turnRate * dt);
    if (!ready || angleErr(yaw, u.yaw.rotation.y) > 0.06 || u.cooldown > 0) return;
    u.cooldown = 1.2;
    maybeJam(u);
    maybeBreak(u);
    if (u.jammed > 0 || u.broken > 0) return;
    u.ammo--;
    if (u.ammo <= 0) u.reload = s.reload;
    u.target = null; // pick again: the next missile goes to whatever is least covered
    const launchDir = new THREE.Vector3(0, 0, -1).applyQuaternion(u.pitch.getWorldQuaternion(new THREE.Quaternion()));
    const obj = interceptorModel();
    obj.scale.setScalar(s.missile.size);
    obj.position.copy(muzzle);
    scene.add(obj);
    const failAt = Math.random() < (s.missile.failChance ?? 0) ? 0.6 + Math.random() * 3 : Infinity; // motor or guidance failure
    missiles.push({ obj, p: muzzle.clone(), v: launchDir.multiplyScalar(45), target, age: 0, spec: s.missile, unit: u, failAt });
    effects.explosion(muzzle, 0.2 * s.launchSize, false);
    audio.launch(muzzle, s.launchSize);
  }

  function updateDroneUnit(u, dt) {
    const s = u.spec;
    if (u.dish) u.dish.rotation.y += dt * 1.5;
    const own = fpvs.filter((f) => f.unit === u).length;
    if (u.stock + own < s.stock && u.spare > 0) { // the crew readies another from the spares
      u.rebuild -= dt;
      if (u.rebuild <= 0) { u.stock++; u.spare--; u.rebuild = s.rebuild; }
    }
    u.cooldown -= dt;
    if (u.env.grounded) { u.status = `Політи неможливі: ${u.env.notes.at(-1)}`; return; }
    const base = u.muzzle.getWorldPosition(new THREE.Vector3());
    const target = chooseTarget(u, base, fpvs);
    u.status = `Дронів: ${u.stock} на базі, ${own} у повітрі${own >= s.pilots ? ' (обидва оператори зайняті)' : ''}${u.stock + own + u.spare <= 0 ? ' · запас вичерпано, чекаємо підвозу' : ''}`;
    if (!target || u.stock <= 0 || own >= s.pilots || u.cooldown > 0 || !tracking(u, target, dt)) return;
    u.locked = null; // the next launch needs its own target check
    if (fpvs.some((f) => f.target === target)) return; // one interceptor per target at a time
    u.stock--;
    u.cooldown = s.launchInterval;
    maybeBreak(u);
    const obj = s.drone.jet ? jetDroneModel() : quadModel();
    obj.add(screenMarker('#7dff8a', 0.014));
    obj.position.copy(base);
    scene.add(obj);
    fpvs.push({ obj, p: base.clone(), dir: new THREE.Vector3(0, 1, 0), speed: 8, target, age: 0, unit: u, spec: s.drone, sound: audio.engine(s.drone.jet ? 'missile' : 'interceptor', base) });
  }

  const prev = [0, 0, 0], cur = [0, 0, 0];
  function updateBullets(dt) {
    let n = 0;
    // flying targets with their positions as arrays, built once per step rather than per bullet
    const live = drones.list.filter((d) => d.state !== 'falling').map((d) => ({ d, p: arr(d.pos) }));
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      prev[0] = b.p.x; prev[1] = b.p.y; prev[2] = b.p.z;
      b.v.y -= G * dt;
      b.p.addScaledVector(b.v, dt);
      b.life -= dt;
      let hit = false;
      cur[0] = b.p.x; cur[1] = b.p.y; cur[2] = b.p.z;
      for (const { d, p } of live) {
        if (d.state === 'falling') continue;
        const r = d.spec.radius + b.burst; // AHEAD rounds burst into a cloud just ahead of the target
        const reach = 20 + Math.abs(b.v.x * dt) + Math.abs(b.v.z * dt); // the whole step's segment, so fast rounds cannot tunnel
        if (Math.abs(p[0] - cur[0]) > reach || Math.abs(p[2] - cur[2]) > reach) continue; // far away: skip the exact test
        if (segmentPointDist2(prev, cur, p) < r * r) {
          if (b.burst) effects.explosion(b.p, 0.12, false);
          if (drones.damage(d, b.dmg)) b.unit.kills++;
          effects.muzzleFlash(d.pos);
          hit = true;
          break;
        }
      }
      if (hit || b.life <= 0 || b.p.y < heightAt(b.p.x, b.p.z)) { bullets.splice(i, 1); continue; }
      if (b.tracer && n < MAX_TRACERS) {
        const tail = b.p.clone().addScaledVector(b.v, -0.025);
        tracerPos.set([b.p.x, b.p.y, b.p.z, tail.x, tail.y, tail.z], n * 6);
        n++;
      }
    }
    tracerGeo.setDrawRange(0, n * 2);
    tracerGeo.attributes.position.needsUpdate = true;
  }

  function detonate(m, i) {
    const low = m.p.y - surfaceAt(m.p.x, m.p.z) < 5; // on the ground or on a roof
    effects.explosion(m.p, 0.6, low);
    if (low) impact(m.p.clone(), 14, 60); // a missile that came down in town
    for (const d of drones.list) {
      if (d.pos.distanceTo(m.p) < m.spec.fuse * 1.6 && drones.damage(d, m.spec.damage)) m.unit.kills++;
    }
    scene.remove(m.obj);
    missiles.splice(i, 1);
  }

  function updateMissiles(dt) {
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      const s = m.spec;
      m.age += dt;
      if (m.age > m.failAt && !m.failed) { m.failed = true; m.target = null; m.unit.failures++; } // goes ballistic
      if (m.failed) {
        m.v.y -= G * dt;
        m.p.addScaledVector(m.v, dt);
        m.obj.position.copy(m.p);
        m.obj.lookAt(tmpA.copy(m.p).sub(m.v)); // Object3D.lookAt turns +z to the point; models face -z
        effects.trail(m.p, 'wreck');
        const top = surfaceAt(m.p.x, m.p.z); // a failed missile comes down on a roof as well
        if (m.p.y < top) { m.p.y = top; detonate(m, i); }
        continue;
      }
      if (!m.target || m.target.state === 'falling' || !drones.list.includes(m.target)) {
        m.target = drones.list.find((d) => d.state !== 'falling' && d.pos.distanceTo(m.p) < 2500) ?? null;
      }
      const speed = m.v.length();
      const fwd = m.v.clone().normalize();
      const acc = new THREE.Vector3();
      if (m.age < s.life * 0.6 && speed < s.maxSpeed) acc.addScaledVector(fwd, s.accel);
      if (m.target && m.age > 0.4) {
        // proportional navigation: a = N * (Omega x Vm), Omega = (r x vr) / |r|^2
        const r = m.target.pos.clone().sub(m.p);
        const vr = m.target.dir.clone().multiplyScalar(m.target.speed).sub(m.v);
        const omega = r.clone().cross(vr).divideScalar(Math.max(r.lengthSq(), 1));
        const lat = omega.cross(m.v).multiplyScalar(s.navGain);
        if (m.age < 1.5) lat.add(r.normalize().sub(fwd).multiplyScalar(speed * 3)); // clear the launcher arc
        lat.clampLength(0, s.maxG * G);
        acc.add(lat);
      }
      acc.y -= G;
      m.v.addScaledVector(acc, dt);
      // fuse on the closest approach within the step: at 1700 m/s a missile covers ~30 m a step and slipped past a 5 m fuse
      if (m.target && m.age > 0.4) {
        const rel = tmpA.copy(m.p).sub(m.target.pos);
        const rv = tmpB.copy(m.target.dir).multiplyScalar(-m.target.speed).add(m.v); // missile velocity seen from the target
        const t = THREE.MathUtils.clamp(-rel.dot(rv) / Math.max(rv.lengthSq(), 1e-6), 0, dt);
        if (rel.addScaledVector(rv, t).length() < s.fuse) { m.p.copy(m.target.pos).add(rel); detonate(m, i); continue; }
      }
      m.p.addScaledVector(m.v, dt);
      m.obj.position.copy(m.p);
      m.obj.lookAt(tmpA.copy(m.p).sub(m.v)); // Object3D.lookAt turns +z to the point; models face -z
      if (m.age < s.life * 0.6) effects.trail(m.p, 'missile');
      const gy = surfaceAt(m.p.x, m.p.z);
      if (m.age > s.life || m.p.y < gy) { m.p.y = Math.max(gy, m.p.y); detonate(m, i); }
    }
  }

  function removeFpv(f, i, boom) {
    if (boom) effects.explosion(f.p, 0.3, f.p.y < 5);
    f.sound.stop();
    scene.remove(f.obj);
    fpvs.splice(i, 1);
  }

  function updateFpvs(dt) {
    for (let i = fpvs.length - 1; i >= 0; i--) {
      const f = fpvs[i];
      const s = f.spec;
      f.age += dt;
      const home = f.unit.muzzle.getWorldPosition(tmpB);
      const linkLost = !f.unit.alive || Math.hypot(f.p.x - home.x, f.p.z - home.z) > f.unit.spec.range * 1.15;
      // one-way interceptor: when the battery runs low or the link is lost the operator blows it up in the air
      if (f.age > s.battery || linkLost) {
        const gy = surfaceAt(f.p.x, f.p.z);
        if (f.p.y - gy < 30) impact(f.p.clone().setY(gy), 6, 15);
        removeFpv(f, i, true);
        continue;
      }
      if (!f.target || f.target.state === 'falling' || !drones.list.includes(f.target)) {
        f.target = drones.list.find((d) => d.state !== 'falling' && (f.unit.spec.targets?.includes(d.spec.cls) ?? true) && d.speed <= f.spec.speed && !fpvs.some((o) => o !== f && o.target === d) && d.pos.distanceTo(f.p) < 2500) ?? null;
      }
      let goal;
      if (f.target) {
        const tv = f.target.dir.clone().multiplyScalar(f.target.speed);
        const t = interceptTime(arr(f.p), arr(f.target.pos), arr(tv), Math.max(f.speed, 30)) ?? 0;
        goal = f.target.pos.clone().addScaledVector(tv, Math.min(t, 8));
      } else {
        // nothing to hunt: it cannot land, so it loiters over the launch point waiting for a new target
        f.loiter = (f.loiter ?? Math.random() * 6) + dt * 0.35;
        goal = tmpA.set(home.x + Math.cos(f.loiter) * 250, f.unit.y + 400, home.z + Math.sin(f.loiter) * 250).clone();
      }
      steer(f.dir, goal.clone().sub(f.p).normalize(), s.turnRate * dt);
      f.speed = Math.min(s.speed, f.speed + s.accel * dt);
      f.p.addScaledVector(f.dir, f.speed * dt);
      f.obj.position.copy(f.p);
      f.obj.lookAt(tmpA.copy(f.p).sub(f.dir));
      if (!f.spec.jet) f.obj.rotateX(-0.5); // nose-down pitch of a racing quad
      f.sound.update(f.p);
      if (f.target && f.p.distanceTo(f.target.pos) < s.radius + f.target.spec.radius) {
        if (Math.random() < s.killChance && drones.damage(f.target, 999)) f.unit.kills++;
        removeFpv(f, i, true); // it rams either way
      }
    }
  }

  function update(dt) {
    tick++;
    for (const u of units) {
      if (!u.alive) continue;
      u.env = conditions(u.spec);
      u.hot = (u.hot ?? 0) - dt;
      if (u.moving > 0) { u.moving -= dt; u.status = `Передислокація, ${Math.ceil(u.moving)} с`; continue; }
      if (u.broken > 0) { // out of action while the crew fixes it
        u.broken -= dt;
        if (u.broken > 0) { u.status = `Несправність: ремонт ${Math.ceil(u.broken)} с`; continue; }
        u.broken = 0;
        notify(`${u.spec.short}: ремонт завершено`);
      }
      const k = u.spec.kind;
      if (k === 'gun') updateGun(u, dt);
      else if (k === 'missile') updateMissileUnit(u, dt);
      else if (k === 'drone') updateDroneUnit(u, dt);
      else if (k === 'ew') { u.dish.rotation.y += dt; u.status = 'Глушіння активне'; }
    }
    updateBullets(dt);
    updateMissiles(dt);
    updateFpvs(dt);
  }

  /** Units caught in an enemy blast are knocked out. */
  function blast(pos, radius) {
    for (const u of units) {
      if (u.alive && Math.hypot(u.x - pos.x, u.z - pos.z) < radius * 0.7 && pos.y - u.y < 20) destroy(u);
    }
  }

  /** The supply run between waves: loaded weapons topped up, the reserve refilled, a service that clears the wear and stoppages. */
  function resupply() {
    for (const u of units) {
      if (!u.alive) continue;
      const s = u.spec;
      Object.assign(u, { rounds: s.mag ?? 0, ammo: s.salvo ?? 0, stock: s.stock ?? 0, reserve: s.reserve ?? 0, spare: s.spare ?? 0, worn: 0, jammed: 0, reload: 0 });
    }
  }

  /** A paid quick repair: the rest of the work takes only a few seconds. */
  function fix(u) { if (u.broken > QUICK) u.broken = QUICK; }

  return { units, fpvs, place, remove, relocate, update, blast, jammedAt, resupply, fix };
}
