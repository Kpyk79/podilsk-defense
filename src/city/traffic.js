// Street life: cars and pedestrians wandering the road graph (instanced, cheap to draw).
// How many are out follows the clock (rush hours), people go to shelters during an alarm,
// and blasts kill or injure whoever is nearby.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { roadHeight } from '../world/bridges.js';
import { QUALITY } from '../quality.js';
import { carVariants, personParts, paintedMaterial } from '../render/streetModels.js';
import { streetDensity } from './density.js';
import { softDot } from '../render/textures.js';

/** Moves an agent { a, b, s, len, speed } along graph edges; pickNext(agent) → next node id or -1 to stop. */
export function advance(agent, nodes, dt, pickNext) {
  agent.s += agent.speed * dt;
  while (agent.s >= agent.len) {
    const next = pickNext(agent);
    if (next < 0) { agent.s = agent.len; return true; }
    agent.s -= agent.len;
    agent.a = agent.b;
    agent.b = next;
    agent.len = Math.max(0.01, Math.hypot(nodes[next].x - nodes[agent.a].x, nodes[next].z - nodes[agent.a].z));
  }
  return false;
}

/** World position and heading of an agent, shifted `side` metres to the right of the centre line. */
export function placeAgent(agent, nodes, side, out) {
  const A = nodes[agent.a], B = nodes[agent.b];
  const dx = (B.x - A.x) / agent.len, dz = (B.z - A.z) / agent.len;
  out.x = A.x + dx * agent.s - dz * side;
  out.z = A.z + dz * agent.s + dx * side;
  out.yaw = Math.atan2(-dx, -dz);
  return out;
}

/** Multi-source Dijkstra over an undirected graph: next[n] = the neighbour one step closer to the nearest
 * source, -1 at a source, -2 where no source can be reached. */
export function shelterHops(nodes, sources) {
  const dist = new Float64Array(nodes.length).fill(Infinity), next = new Int32Array(nodes.length).fill(-2), heap = [];
  const swap = (i, j) => { [heap[i], heap[j]] = [heap[j], heap[i]]; };
  const push = (d, n) => {
    heap.push([d, n]);
    for (let i = heap.length - 1, up; i && heap[(up = (i - 1) >> 1)][0] > d; i = up) swap(i, up);
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        swap(i, m); i = m;
      }
    }
    return top;
  };
  for (const s of sources) if (s >= 0 && dist[s] > 0) { dist[s] = 0; next[s] = -1; push(0, s); }
  while (heap.length) {
    const [d, n] = pop();
    if (d > dist[n]) continue;
    for (const { to } of nodes[n].adj) {
      const nd = d + Math.hypot(nodes[to].x - nodes[n].x, nodes[to].z - nodes[n].z);
      if (nd < dist[to]) { dist[to] = nd; next[to] = n; push(nd, to); }
    }
  }
  return next;
}

/** Random walk: any neighbour except the way back, unless it is a dead end. */
export function wander(nodes) {
  return (ag) => {
    const adj = nodes[ag.b].adj;
    if (adj.length === 1) { ag.w = adj[0].w; return adj[0].to; }
    let e;
    do e = adj[Math.floor(Math.random() * adj.length)]; while (e.to === ag.a);
    ag.w = e.w;
    return e.to;
  };
}

const CAR_COLORS = ['#d8d8d4', '#e9e9e6', '#1d1f22', '#3a3d41', '#7b8086', '#a7abaf', '#7c1f1a', '#1f3b63', '#2e4b3a', '#c9b48a', '#5a3d2b', '#9c2a20'];
const CLOTHES = ['#2f3a4c', '#5b3b30', '#3f4d3a', '#7a6a55', '#22252a', '#8c2f2f', '#56607a', '#b49a72', '#c7c2b6', '#38506b', '#6b2d4a', '#d0a23a'];
const PANTS = ['#23262b', '#2b3446', '#3b3a36', '#4b4f57', '#1b1c1f', '#5a4a3a'];
const CAR_VIEW = 2400, PED_VIEW = 900; // beyond this from the camera target they are too small to draw

function lampGeometry() {
  // front lamps, rear lamps and a soft pool of headlight on the road, for a 4.5 m car (scaled per variant)
  const g = new THREE.BufferGeometry();
  const quads = [], cols = [];
  const quad = (x, y, z, w, h, c, flat = false) => {
    const v = flat
      ? [[x - w, y, z - h], [x + w, y, z - h], [x + w, y, z + h], [x - w, y, z + h]]
      : [[x - w, y - h, z], [x + w, y - h, z], [x + w, y + h, z], [x - w, y + h, z]];
    quads.push(v[0], v[1], v[2], v[0], v[2], v[3]);
    for (let i = 0; i < 6; i++) cols.push(c);
  };
  for (const s of [-1, 1]) {
    quad(s * 0.6, 0.8, -2.29, 0.22, 0.08, [1, 0.95, 0.8]);
    quad(s * 0.62, 0.82, 2.29, 0.2, 0.07, [1, 0.12, 0.08]);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(quads.flat(), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols.flat(), 3));
  return g;
}

// how long people stay at each kind of place, seconds [min, max]; station and stop: they leave by train or bus
const STAY = {
  shop: [25, 120], food: [60, 300], pharmacy: [20, 60], bank: [40, 180], post: [30, 120], fuel: [20, 60],
  health: [120, 600], office: [120, 600], school: [200, 900], kindergarten: [30, 90], hotel: [300, 900],
  station: [60, 240], stop: [30, 150], hospital: [120, 600], police: [60, 300],
};
const ROAD_LIFT = 0.36; // matches the road ribbons in terrain.js

export function createTraffic({ scene, carGraph, walkGraph, buses = null }) {
  const nCars = QUALITY.cars;
  const nPeds = QUALITY.peds;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const P = { x: 0, z: 0, yaw: 0 };
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  // cars: one instanced mesh per model variant
  const carMat = paintedMaterial({ roughness: 0.35, metalness: 0.55 });
  const variants = carVariants().map((v) => {
    const cap = Math.ceil(nCars * v.share) + 1;
    const mesh = new THREE.InstancedMesh(v.geo, carMat, cap);
    mesh.castShadow = true;
    return { ...v, mesh, used: 0 };
  });
  const lampMesh = new THREE.InstancedMesh(lampGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), nCars);
  const beamMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(5, 14).rotateX(-Math.PI / 2).translate(0, 0.25, -9.5),
    new THREE.MeshBasicMaterial({ map: softDot(), color: '#ffe2a8', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), nCars);

  // people: body + two swinging legs
  const person = personParts();
  const pedMat = paintedMaterial({ roughness: 0.9 });
  const bodyMesh = new THREE.InstancedMesh(person.body, pedMat, nPeds);
  const legL = new THREE.InstancedMesh(person.leg, pedMat, nPeds);
  const legR = new THREE.InstancedMesh(person.leg, pedMat, nPeds);
  bodyMesh.castShadow = true;

  const all = [...variants.map((v) => v.mesh), lampMesh, beamMesh, bodyMesh, legL, legR];
  for (const m of all) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
  }
  // level of detail: people vanish past ~900 m of zoom, cars past ~2.6 km (render/streaming.js toggles the groups)
  const peopleGroup = new THREE.Group(), carGroup = new THREE.Group();
  peopleGroup.userData.lod = 900;
  carGroup.userData.lod = 2600;
  peopleGroup.add(bodyMesh, legL, legR);
  carGroup.add(...variants.map((v) => v.mesh), lampMesh, beamMesh);
  scene.add(peopleGroup, carGroup);

  /** Random start on the network; busier (wider) streets get more cars. */
  let hot = []; // walk-graph nodes by shops and transit stops (map editor)
  function spawn(graph, speed, preferWide) {
    let a, e;
    for (let k = 0; k < 6; k++) {
      a = graph === walkGraph && hot.length && Math.random() < 0.35
        ? hot[Math.floor(Math.random() * hot.length)]
        : graph.main[Math.floor(Math.random() * graph.main.length)];
      e = graph.nodes[a].adj[Math.floor(Math.random() * graph.nodes[a].adj.length)];
      if (!preferWide || Math.random() < e.w / 12) break;
    }
    const len = Math.max(0.01, Math.hypot(graph.nodes[e.to].x - graph.nodes[a].x, graph.nodes[e.to].z - graph.nodes[a].z));
    return { a, b: e.to, s: Math.random() * len, len, w: e.w, speed, base: speed, wreck: 0, dead: 0 };
  }

  const pickVariant = (r) => { let acc = 0; for (const v of variants) { acc += v.share; if (r < acc) return v; } return variants[0]; };
  const cars = Array.from({ length: nCars }, (_, i) => {
    let v = pickVariant(Math.random());
    if (v.used >= v.mesh.count) v = variants.find((x) => x.used < x.mesh.count);
    const slot = v.used++;
    v.mesh.setColorAt(slot, color.set(CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)]));
    const c = spawn(carGraph, (v.name === 'truck' || v.name === 'van' ? 9 : 11) + Math.random() * 6, true);
    return Object.assign(c, { v, slot, idx: i, parkChance: Math.random(), color: color.getHex() });
  });
  for (const v of variants) { for (let i = v.used; i < v.mesh.count; i++) v.mesh.setMatrixAt(i, hidden); v.mesh.count = v.used; }

  const peds = Array.from({ length: nPeds }, (_, i) => {
    bodyMesh.setColorAt(i, color.set(CLOTHES[Math.floor(Math.random() * CLOTHES.length)]));
    const pants = color.set(PANTS[Math.floor(Math.random() * PANTS.length)]);
    legL.setColorAt(i, pants);
    legR.setColorAt(i, pants);
    const p = spawn(walkGraph, 1.1 + Math.random() * 0.6, false);
    return Object.assign(p, {
      side: Math.random() < 0.5 ? -1 : 1, shelterChance: Math.random(), phase: Math.random() * 6,
      size: 0.88 + Math.random() * 0.2, order: Math.random(),
    });
  });
  const carNext = wander(carGraph.nodes), roam = wander(walkGraph.nodes);
  // errands: a walker heads along a route to a venue, then stays inside out of sight
  let shelterNodes = [], hops = null; // basements of apartment blocks and schools, routed to on the siren
  const pedNext = (p) => {
    if (p.shelter) {
      const next = hops[p.b];
      if (next < 0) { p.safe = true; return -1; } // in the shelter (or none reachable: hides where it is)
      p.w = walkGraph.nodes[p.b].adj.find((e) => e.to === next)?.w ?? p.w;
      return next;
    }
    if (p.route?.length) {
      const next = p.route.shift();
      p.w = walkGraph.nodes[p.b].adj.find((e) => e.to === next)?.w ?? p.w;
      return next;
    }
    if (p.goal) { // arrived
      const [lo, hi] = STAY[p.goal.kind] ?? STAY.shop;
      p.inside = lo + Math.random() * (hi - lo);
      p.travel = p.goal.kind === 'station' || p.goal.kind === 'stop';
      p.goal = null;
      return -1;
    }
    return roam(p);
  };
  let venues = [], baseVenues = [];
  const toVenues = (list) => list.map(({ x, z, kind }) => ({ node: walkGraph.nearest(x, z), x, z, kind }))
    .filter((v) => v.node >= 0 && walkGraph.nodes[v.node].adj.length && Math.hypot(walkGraph.nodes[v.node].x - v.x, walkGraph.nodes[v.node].z - v.z) < 60);
  function startErrand(p) {
    let best = null, bd = 700;
    for (let k = 0; k < 6; k++) {
      const v = venues[Math.floor(Math.random() * venues.length)];
      const d = Math.hypot(v.x - walkGraph.nodes[p.b].x, v.z - walkGraph.nodes[p.b].z);
      if (d < bd) { bd = d; best = v; }
    }
    const route = best && walkGraph.path(p.b, best.node);
    if (route) { p.route = route.slice(1); p.goal = best; }
  }

  let alarm = false, density = 0.5;
  const wreckColor = new THREE.Color('#1a1714');
  const carSide = (c) => (c.w ?? 6) * 0.25;
  const pedSide = (p) => p.side * ((p.w ?? 6) / 2 + 1.2);

  // on the siren, those heading for a shelter run to the nearest one; too far (the private-house sector) and after RUSH s
  // they duck into the nearest cellar instead
  const RUSH = 30;
  const sheltered = (p) => alarm && p.shelterChance < 0.75 && (p.safe || !(p.rush > 0));
  function sirenChanged(on) {
    if (on && !hops) hops = shelterHops(walkGraph.nodes, shelterNodes);
    for (const p of peds) {
      const go = on && p.shelterChance < 0.75 && !(p.inside > 0);
      Object.assign(p, { rush: go ? RUSH : 0, shelter: go, safe: false });
      if (!go) continue;
      p.route = null; p.goal = null;
      if (hops[p.b] === p.a) { [p.a, p.b] = [p.b, p.a]; p.s = p.len - p.s; } // turn round if the shelter is behind
    }
  }
  function update(dt, { daylight, alarmOn, hour = 12, view = { x: 0, z: 0 } }) {
    if (alarmOn !== alarm) sirenChanged(alarmOn);
    alarm = alarmOn;
    lastHour = hour;
    density = streetDensity(hour);
    const night = daylight < 0.45;
    lampMesh.visible = beamMesh.visible = night;
    const activeCars = Math.round(nCars * density);

    for (const c of cars) {
      const out = c.idx >= activeCars || (alarm && c.parkChance < 0.35); // parked / at home
      if (c.wreck > 0) {
        c.wreck -= dt;
        if (c.wreck <= 0) {
          Object.assign(c, spawn(carGraph, c.base, true));
          c.v.mesh.setColorAt(c.slot, color.setHex(c.color));
          c.v.mesh.instanceColor.needsUpdate = true;
        }
      } else if (!out) {
        c.speed = c.base * (alarm ? 1.2 : 1); // people hurry out of the streets
        advance(c, carGraph.nodes, dt, carNext);
      }
      placeAgent(c, carGraph.nodes, carSide(c), P);
      const far = Math.abs(P.x - view.x) > CAR_VIEW || Math.abs(P.z - view.z) > CAR_VIEW;
      if ((out && c.wreck <= 0) || far) {
        c.v.mesh.setMatrixAt(c.slot, hidden);
        lampMesh.setMatrixAt(c.idx, hidden);
        beamMesh.setMatrixAt(c.idx, hidden);
        continue;
      }
      // sit on the asphalt (roads are draped ~0.3 m above the relief) and pitch with the slope
      const fx = -Math.sin(P.yaw) * c.v.len * 0.5, fz = -Math.cos(P.yaw) * c.v.len * 0.5;
      const hF = roadHeight(P.x + fx, P.z + fz, fx, fz), hB = roadHeight(P.x - fx, P.z - fz, fx, fz);
      dummy.position.set(P.x, (hF + hB) / 2 + ROAD_LIFT, P.z);
      dummy.rotation.set(Math.atan2(hF - hB, c.v.len), P.yaw, 0, 'YXZ');
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      c.v.mesh.setMatrixAt(c.slot, dummy.matrix);
      if (night && c.wreck <= 0) {
        dummy.scale.set(c.v.name === 'truck' ? 1.25 : 1, c.v.name === 'truck' || c.v.name === 'van' ? 1.2 : 1, c.v.len / 4.5);
        dummy.updateMatrix();
        lampMesh.setMatrixAt(c.idx, dummy.matrix);
        beamMesh.setMatrixAt(c.idx, dummy.matrix);
      } else {
        lampMesh.setMatrixAt(c.idx, hidden);
        beamMesh.setMatrixAt(c.idx, hidden);
      }
    }

    const activePeds = nPeds * density;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) Object.assign(p, spawn(walkGraph, p.base, false)); }
      if (p.inside > 0) { // in a shop, an office, or gone by train or bus (then someone else arrives elsewhere)
        p.inside -= dt;
        if (p.inside <= 0 && p.travel) Object.assign(p, spawn(walkGraph, p.base, false), { travel: false });
      } else if (!p.goal && venues.length && Math.random() < dt / 90) startErrand(p);
      const away = p.dead > 0 || p.inside > 0 || i >= activePeds || sheltered(p);
      if (p.rush > 0) p.rush -= dt;
      p.speed = p.rush > 0 && !p.safe ? p.base * 3 : p.base;
      if (!away) advance(p, walkGraph.nodes, dt, pedNext);
      placeAgent(p, walkGraph.nodes, pedSide(p), P);
      if (away || Math.abs(P.x - view.x) > PED_VIEW || Math.abs(P.z - view.z) > PED_VIEW) {
        bodyMesh.setMatrixAt(i, hidden); legL.setMatrixAt(i, hidden); legR.setMatrixAt(i, hidden);
        continue;
      }
      const y = roadHeight(P.x, P.z, -Math.sin(P.yaw), -Math.cos(P.yaw)) + ROAD_LIFT;
      p.phase += dt * p.speed * 4.2;
      const swing = Math.sin(p.phase) * (p.rush > 0 ? 0.8 : 0.45); // a run: longer strides
      dummy.position.set(P.x, y, P.z);
      dummy.rotation.set(0, P.yaw, 0);
      dummy.scale.setScalar(p.size);
      dummy.updateMatrix();
      bodyMesh.setMatrixAt(i, dummy.matrix);
      const cs = Math.cos(P.yaw), sn = Math.sin(P.yaw);
      for (const [mesh, side, sw] of [[legL, -1, swing], [legR, 1, -swing]]) {
        const ox = side * 0.09 * p.size;
        dummy.position.set(P.x + ox * cs, y + 0.86 * p.size, P.z - ox * sn);
        dummy.rotation.set(sw, P.yaw, 0, 'YXZ');
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
    }
    for (const m of all) m.instanceMatrix.needsUpdate = true;
    buses?.update(dt, { hour, alarmOn, view });
  }

  /** A blast at pos: returns { killed, injured } among people on the street and in cars. */
  let lastHour = 12;
  function blast(pos, radius) {
    let { killed, injured } = buses?.blast(pos, radius, lastHour) ?? { killed: 0, injured: 0 };
    const activePeds = nPeds * density;
    peds.forEach((p, i) => {
      if (p.dead > 0 || p.inside > 0 || i >= activePeds || sheltered(p)) return;
      placeAgent(p, walkGraph.nodes, pedSide(p), P);
      const d = Math.hypot(P.x - pos.x, P.z - pos.z);
      if (d < radius * 0.5) { killed++; p.dead = 90; } else if (d < radius * 1.2) { injured++; p.dead = 90; }
    });
    const activeCars = Math.round(nCars * density);
    for (const c of cars) {
      if (c.wreck > 0 || c.idx >= activeCars || (alarm && c.parkChance < 0.35)) continue;
      placeAgent(c, carGraph.nodes, carSide(c), P);
      const d = Math.hypot(P.x - pos.x, P.z - pos.z);
      if (d < radius * 0.8) {
        c.wreck = 120;
        c.v.mesh.setColorAt(c.slot, wreckColor);
        c.v.mesh.instanceColor.needsUpdate = true;
        if (d < radius * 0.35) killed++; else injured++;
      }
    }
    return { killed, injured };
  }

  /** Shops and stops draw people: part of the pedestrians start near them. */
  function setHotspots(points) {
    buses?.setStops(points.filter((p) => p.type === 'stop'));
    venues = [...baseVenues, ...toVenues(points.map((p) => ({ x: p.x, z: p.z, kind: p.type })))];
    hot = points.map((p) => walkGraph.nearest(p.x, p.z)).filter((n) => walkGraph.nodes[n]?.adj.length);
    peds.forEach((p, i) => { if (i % 3 === 0 && p.dead <= 0) Object.assign(p, spawn(walkGraph, p.base, false)); });
  }

  /** Places people go to: shops, cafés, banks, offices, schools, the railway station ([kind, name, x, z]). */
  function setVenues(places) {
    baseVenues = toVenues(places.filter(([k]) => STAY[k]).map(([kind, , x, z]) => ({ x, z, kind })));
    venues = [...baseVenues];
  }

  /** Shelters [{ x, z }]: the walk-graph node at each, if one is within 60 m. */
  function setShelters(points) {
    shelterNodes = points.map((p) => walkGraph.nearest(p.x, p.z))
      .filter((n, k) => n >= 0 && Math.hypot(walkGraph.nodes[n].x - points[k].x, walkGraph.nodes[n].z - points[k].z) < 60);
    hops = null;
  }

  /** A random car ('car') or person on the street ('ped') for a hunting drone: { label, alive(), at(v) → v at its position }, or null. */
  function prey(kind) {
    const Q = { x: 0, z: 0, yaw: 0 };
    if (kind === 'car') {
      const active = Math.round(nCars * density);
      const pool = cars.filter((c) => c.wreck <= 0 && c.idx < active && !(alarm && c.parkChance < 0.35));
      const c = pool[Math.floor(Math.random() * pool.length)];
      return c ? { label: 'Автомобіль', alive: () => c.wreck <= 0, at: (v) => { placeAgent(c, carGraph.nodes, carSide(c), Q); return v.set(Q.x, heightAt(Q.x, Q.z) + 1, Q.z); } } : null;
    }
    const active = nPeds * density, free = (p, i) => p.dead <= 0 && !(p.inside > 0) && i < active && !sheltered(p);
    const pool = peds.map((p, i) => i).filter((i) => free(peds[i], i));
    const i = pool[Math.floor(Math.random() * pool.length)], p = peds[i];
    return p ? { label: 'Люди на вулиці', alive: () => free(p, i), at: (v) => { placeAgent(p, walkGraph.nodes, pedSide(p), Q); return v.set(Q.x, heightAt(Q.x, Q.z) + 1, Q.z); } } : null;
  }

  return { update, blast, prey, setHotspots, setVenues, setShelters, cars, peds, get density() { return density; } };
}
