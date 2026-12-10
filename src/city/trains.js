// Trains on the railway: passenger, commuter and freight. Each train is a locomotive and a string of cars
// that follow the head along its route through the track graph; at a dead end the train is moved elsewhere.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { QUALITY } from '../quality.js';
import { buildRoadGraph } from './roads.js';
import { trainTexture, PLAIN, DARK } from '../render/trainTextures.js';

const LIFT = 0.45, GAP = 1.2;
// car kinds: length, width, height, colours
const CARS = {
  loco: { len: 18, w: 3.1, h: 4.4, colors: ['#2d6fb8', '#c8402e', '#3c7a4a'] },
  coach: { len: 24, w: 3.1, h: 4.1, colors: ['#2d5fa8', '#3a6fb8', '#24508f'] },
  emu: { len: 21, w: 3.1, h: 4.0, colors: ['#3f8a52', '#d8d4c8'] },
  tank: { len: 13, w: 3.0, h: 3.6, colors: ['#1d1f22', '#2a2d30', '#3a3d40'] },
  box: { len: 15, w: 3.1, h: 3.9, colors: ['#7a3a28', '#6b4a32', '#5a5f48'] },
  hopper: { len: 14, w: 3.1, h: 3.5, colors: ['#8a8f8c', '#9a6a3a', '#5d6266'] },
};
// what each kind of train is made of, and its speed (m/s)
const TRAINS = [
  { name: 'Пасажирський', speed: 22, make: () => ['loco', ...Array(6 + rnd(4)).fill('coach')] },
  { name: 'Електричка', speed: 18, make: () => Array(4 + rnd(3)).fill('emu') },
  { name: 'Вантажний', speed: 13, make: () => ['loco', 'loco', ...Array.from({ length: 12 + rnd(10) }, () => ['tank', 'box', 'hopper'][rnd(3)])] },
];
const rnd = (n) => Math.floor(Math.random() * n);
const WRECK = '#2b2622'; // a burnt-out car

function carGeometry(k) {
  const { len, w, h } = CARS[k];
  // [geometry, how it samples the texture]: 'side' = painted sides, plain roof and ends; 'all' = own UVs
  const parts = [[new THREE.BoxGeometry(w, h - 1.1, len - 0.6).translate(0, 1.1 + (h - 1.1) / 2, 0), 'side']];
  if (k === 'tank') { // round tank on a flat frame
    parts[0] = [new THREE.BoxGeometry(w, 0.4, len - 0.6).translate(0, 1.3, 0), DARK];
    parts.push([new THREE.CylinderGeometry(1.4, 1.4, len - 1.4, 14).rotateX(Math.PI / 2).translate(0, 2.9, 0), 'all']);
  }
  if (k === 'hopper') parts.push([new THREE.BoxGeometry(w * 0.6, 0.8, len - 2).translate(0, 0.9, 0), DARK]);
  if (k === 'loco' || k === 'emu') parts.push([new THREE.BoxGeometry(w * 0.9, 0.5, len * 0.4).translate(0, h + 0.2, 0), PLAIN]); // roof gear
  for (const z of [-len * 0.32, len * 0.32]) parts.push([new THREE.BoxGeometry(w * 0.8, 0.9, 2.6).translate(0, 0.55, z), DARK]); // bogies
  return mergeParts(parts);
}

/** Joins non-indexed copies of simple geometries into one (positions, normals, UVs per part role). */
function mergeParts(parts) {
  const pos = [], nor = [], uv = [];
  for (const [g, role] of parts) {
    const ng = g.toNonIndexed();
    pos.push(...ng.attributes.position.array);
    nor.push(...ng.attributes.normal.array);
    const src = ng.attributes.uv.array;
    for (let v = 0; v < src.length / 2; v++) {
      // BoxGeometry faces in order +x, -x, +y, -y, +z, -z, six vertices each: the first twelve are the long sides
      const own = role === 'all' || (role === 'side' && v < 12);
      uv.push(...(own ? [src[v * 2], src[v * 2 + 1]] : role === 'side' ? PLAIN : role));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}

export function createTrains({ scene, rails }) {
  const graph = buildRoadGraph(rails.map((f) => ['rail', 3, f]), new Set(['rail']));
  const count = graph.main.length > 20 ? { high: 4, medium: 3, low: 2 }[QUALITY.name] ?? 2 : 0;
  const maxCars = 26;
  const meshes = {};
  const group = new THREE.Group();
  group.userData.lod = 3500; // render/streaming.js hides them when zoomed far out
  for (const k of Object.keys(CARS)) {
    const m = new THREE.InstancedMesh(carGeometry(k), new THREE.MeshStandardMaterial({ map: trainTexture(k), roughness: 0.6, metalness: 0.25 }), count * maxCars);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    meshes[k] = m;
  }
  scene.add(group);

  const nodes = graph.nodes;
  const dist = (a, b) => Math.hypot(nodes[b].x - nodes[a].x, nodes[b].z - nodes[a].z);

  /** Next node going on from a→b: the straightest continuation (switches are taken rarely), or -1 at a dead end. */
  function straightest(a, b) {
    const dx = nodes[b].x - nodes[a].x, dz = nodes[b].z - nodes[a].z, l = Math.hypot(dx, dz) || 1;
    let best = -1, bestCos = 0.7; // sharper than ~45° is not a way a train can go
    for (const { to } of nodes[b].adj) {
      if (to === a) continue;
      const ex = nodes[to].x - nodes[b].x, ez = nodes[to].z - nodes[b].z, el = Math.hypot(ex, ez) || 1;
      const c = (dx * ex + dz * ez) / (l * el) + Math.random() * 0.05;
      if (c > bestCos) { bestCos = c; best = to; }
    }
    return best;
  }

  /** Route: node ids with the distance along it at each node; extended ahead as the train moves. */
  function spawn(train) {
    for (let tries = 0; tries < 30; tries++) if (place(train)) return true;
    train.route = null; // nowhere long enough: the train is not shown
    return false;
  }
  function place(train) {
    const a = graph.main[rnd(graph.main.length)];
    const adj = nodes[a].adj;
    if (!adj.length) return false;
    train.route = [a, adj[rnd(adj.length)].to];
    train.at = [0, dist(train.route[0], train.route[1])];
    const length = train.cars.reduce((s, k) => s + CARS[k].len + GAP, 0);
    train.head = 0;
    // lay enough track ahead, then put the head far enough along that the whole train sits on it
    while (train.at.at(-1) < length + 400) if (!extend(train)) break;
    if (train.at.at(-1) < length + 5) return false;
    train.head = length + 5;
    return true;
  }
  function extend(train) {
    const r = train.route, next = straightest(r.at(-2), r.at(-1));
    if (next < 0) return false;
    train.at.push(train.at.at(-1) + dist(r.at(-1), next));
    r.push(next);
    return true;
  }
  /** Point at distance s along the route. */
  function pointAt(train, s, out) {
    const at = train.at;
    let i = 1;
    while (i < at.length - 1 && at[i] < s) i++;
    const a = nodes[train.route[i - 1]], b = nodes[train.route[i]];
    const t = (s - at[i - 1]) / Math.max(0.01, at[i] - at[i - 1]);
    out.x = a.x + (b.x - a.x) * t;
    out.z = a.z + (b.z - a.z) * t;
    return out;
  }

  const trains = Array.from({ length: count }, (_, i) => {
    const type = TRAINS[i % TRAINS.length];
    const cars = type.make().slice(0, maxCars);
    const train = { type, cars, speed: type.speed, colors: cars.map((k) => CARS[k].colors[rnd(CARS[k].colors.length)]) };
    spawn(train);
    return train;
  });

  const dummy = new THREE.Object3D(), color = new THREE.Color(), F = { x: 0, z: 0 }, B = { x: 0, z: 0 };
  function update(dt) {
    for (const m of Object.values(meshes)) m.count = 0;
    for (const t of trains) {
      if (!t.route) continue;
      if (t.wreck > 0) { // a hit train stands burnt out on the line, then is cleared away and runs again elsewhere
        t.wreck -= dt;
        if (t.wreck <= 0) {
          (t.fires ?? []).forEach((f) => t.fx.removeFire(f));
          t.fires = [];
          t.sound?.stop();
          t.sound = null;
          t.colors = t.cars.map((k) => CARS[k].colors[rnd(CARS[k].colors.length)]);
          spawn(t);
        }
      }
      t.head += (t.wreck > 0 ? 0 : t.speed) * dt;
      while (t.at.at(-1) - t.head < 300) {
        if (!extend(t)) { // dead end ahead: stop at the buffer, then the train is moved elsewhere
          t.head = Math.min(t.head, t.at.at(-1) - 2);
          t.wait = (t.wait ?? 0) + dt;
          if (t.wait > 20) { t.wait = 0; spawn(t); }
          break;
        }
      }
      // drop route behind the last car
      const length = t.cars.reduce((s, k) => s + CARS[k].len + GAP, 0);
      while (t.at.length > 3 && t.at[1] < t.head - length - 50) { t.at.shift(); t.route.shift(); }
      let s = t.head;
      t.cars.forEach((k, i) => {
        const c = CARS[k], m = meshes[k];
        pointAt(t, s, F);
        pointAt(t, Math.max(t.at[0], s - c.len), B);
        const x = (F.x + B.x) / 2, z = (F.z + B.z) / 2;
        const hF = heightAt(F.x, F.z), hB = heightAt(B.x, B.z);
        dummy.position.set(x, (hF + hB) / 2 + LIFT, z);
        dummy.rotation.set(Math.atan2(hF - hB, c.len), Math.atan2(F.x - B.x, F.z - B.z), 0, 'YXZ');
        dummy.updateMatrix();
        m.setMatrixAt(m.count, dummy.matrix);
        m.setColorAt(m.count, color.set(t.colors[i]));
        m.count++;
        s -= c.len + GAP;
      });
    }
    for (const m of Object.values(meshes)) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  /**
   * A blast at pos: cars within reach are burnt out and the train stops. Passenger cars count casualties,
   * freight only its crew. Returns { killed, injured }.
   */
  function blast(pos, radius, effects = null, audio = null) {
    let killed = 0, injured = 0;
    const C = { x: 0, z: 0 };
    for (const t of trains) {
      if (!t.route) continue;
      let s = t.head, hit = false;
      t.cars.forEach((k, i) => {
        const c = CARS[k];
        pointAt(t, Math.max(t.at[0], s - c.len / 2), C);
        s -= c.len + GAP;
        const d = Math.hypot(C.x - pos.x, C.z - pos.z) - c.len / 2;
        if (d > radius) return;
        hit = true;
        if (t.colors[i] !== WRECK && effects && (t.fires?.length ?? 0) < 3) { // smoke and fire over the burning cars
          t.fx = effects;
          t.fires = [...(t.fires ?? []), effects.addFire(C.x, heightAt(C.x, C.z) + 4.5, C.z, 0.6, 5)];
          t.sound ??= audio?.engine('fire', { x: C.x, y: heightAt(C.x, C.z) + 3, z: C.z }); // the blaze crackles until the train is cleared away
        }
        t.colors[i] = WRECK;
        const people = k === 'coach' || k === 'emu' ? 1 : 0.15;
        killed += Math.round(people * Math.random() * (d < radius * 0.4 ? 3 : 1));
        injured += Math.round(people * (1 + Math.random() * 5));
      });
      if (hit) t.wreck = 90;
    }
    return { killed, injured };
  }

  /** A train for a Shahed to hunt: { label, alive(), at(v) } following its locomotive, or null. */
  function prey() {
    const live = trains.filter((t) => t.route && !(t.wreck > 0));
    const t = live[rnd(live.length)];
    const P = { x: 0, z: 0 };
    return t ? { label: 'Поїзд', alive: () => !!t.route && !(t.wreck > 0), at: (v) => { pointAt(t, t.head, P); return v.set(P.x, heightAt(P.x, P.z) + 3, P.z); } } : null;
  }

  return { update, trains, prey, blast };
}
