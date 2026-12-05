// Emergency services: after a hit in town an ambulance, police and fire engine drive there by road,
// work on the scene (fire engines put out the fire, medics take the injured) and return to base.
import { heightAt } from '../world/height.js';
import { roadHeight } from '../world/bridges.js';
import * as THREE from 'three';
import { advance, placeAgent } from '../city/traffic.js';
import { box, mat, GLASS, wheels, shadows } from '../render/models.js';

const TYPES = {
  ambulance: { name: 'Швидка', speed: 17, onScene: 30, color: '#f2f2ee', stripe: '#c8231e', len: 5.4, h: 2.4, max: 6 },
  police: { name: 'Поліція', speed: 19, onScene: 50, color: '#f4f4f0', stripe: '#1f4fb5', len: 4.6, h: 1.5, max: 6 },
  fire: { name: 'Пожежна', speed: 14, onScene: 120, color: '#b8201a', stripe: '#e8e2d0', len: 8, h: 3, max: 5 },
};
// which map-editor place each service starts from (POI type), and its fallback near the centre
const BASE_POI = { ambulance: 'hospital', police: 'police', fire: 'fire' };
const FALLBACK = { ambulance: [-450, -500], police: [-120, 80], fire: [550, -250] };

function vehicleModel(t) {
  const g = new THREE.Group();
  g.add(box(2.2, t.h, t.len, mat(t.color, { roughness: 0.5 }), 0, t.h / 2 + 0.45, 0));
  g.add(box(2.22, 0.35, t.len * 0.98, mat(t.stripe), 0, t.h * 0.45 + 0.45, 0));
  g.add(box(2, 0.6, 0.05, GLASS, 0, t.h * 0.75 + 0.45, -t.len / 2 - 0.01));
  wheels(g, t.len - 0.6, 2.2, t.len > 6 ? 3 : 2);
  const lamps = [new THREE.MeshBasicMaterial({ color: '#2f6bff' }), new THREE.MeshBasicMaterial({ color: '#ff2a2a' })];
  g.add(box(0.5, 0.22, 0.4, lamps[0], -0.5, t.h + 0.56, -t.len * 0.3), box(0.5, 0.22, 0.4, lamps[1], 0.5, t.h + 0.56, -t.len * 0.3));
  g.userData.lamps = lamps;
  return shadows(g);
}

export function createEmergency({ scene, graph, effects, audio, onEvent = () => {} }) {
  let bases = {};
  /** pois: [{ type, x, z }] from the map editor. Every service gets all its stations as bases. */
  function setBases(pois) {
    bases = Object.fromEntries(Object.entries(BASE_POI).map(([svc, poi]) => {
      const own = pois.filter((p) => p.type === poi).map((p) => graph.nearest(p.x, p.z));
      return [svc, own.length ? own : [graph.nearest(...FALLBACK[svc])]];
    }));
  }
  setBases([]);
  const nearestBase = (type, node) => {
    const n = graph.nodes[node];
    return bases[type].reduce((best, b) => (Math.hypot(graph.nodes[b].x - n.x, graph.nodes[b].z - n.z) < Math.hypot(graph.nodes[best].x - n.x, graph.nodes[best].z - n.z) ? b : best));
  };
  const vehicles = [];
  const incidents = [];
  let nextId = 1;
  const P = { x: 0, z: 0, yaw: 0 };
  let blink = 0;

  function drive(v, from, to) {
    const route = graph.path(from, to);
    if (!route || route.length < 2) return false;
    v.route = route;
    v.k = 2;
    const n = graph.nodes;
    Object.assign(v, { a: route[0], b: route[1], s: 0, len: Math.max(0.01, Math.hypot(n[route[1]].x - n[route[0]].x, n[route[1]].z - n[route[0]].z)) });
    return true;
  }

  function send(type, inc) {
    const t = TYPES[type];
    if (vehicles.filter((v) => v.type === type).length >= t.max) return false;
    const obj = vehicleModel(t);
    const v = { id: nextId++, type, spec: t, obj, inc, state: 'toScene', speed: t.speed, timer: t.onScene, w: 6 };
    if (!drive(v, nearestBase(type, inc.node), inc.node)) return false;
    scene.add(obj);
    const start = graph.nodes[v.a];
    v.siren = audio?.vehicleSiren(type, { x: start.x, y: heightAt(start.x, start.z) + 2, z: start.z }) ?? { update() {}, stop() {} };
    vehicles.push(v);
    inc.units.add(v);
    return true;
  }

  /** A hit in town. Calls the services it needs; nearby hits join one incident. */
  function report({ x, z, injured = 0, killed = 0, building = null }) {
    let inc = incidents.find((i) => Math.hypot(i.x - x, i.z - z) < 120);
    if (!inc) {
      inc = { id: nextId++, x, z, node: graph.nearest(x, z), injured: 0, killed: 0, buildings: new Set(), units: new Set(), needs: new Set(['police']), age: 0 };
      incidents.push(inc);
    }
    inc.injured += injured;
    inc.killed += killed;
    if (building) inc.buildings.add(building);
    if (injured + killed > 0) inc.needs.add('ambulance');
    if (building?.fire || building?.damage > 0.2) inc.needs.add('fire');
    dispatch(inc);
  }

  function dispatch(inc) {
    for (const type of inc.needs) {
      if ([...inc.units].some((v) => v.type === type && v.state !== 'back')) continue;
      if (send(type, inc)) onEvent(`${TYPES[type].name} виїхала на виклик`);
    }
  }

  function remove(v, i) {
    v.siren.stop();
    scene.remove(v.obj);
    vehicles.splice(i, 1);
    v.inc.units.delete(v);
  }

  function workOnScene(v, dt) {
    const inc = v.inc;
    v.timer -= dt;
    if (v.type === 'fire') {
      let burning = false;
      for (const b of inc.buildings) {
        if (!b.fire) continue;
        b.fire.intensity -= dt * 0.04;
        if (b.fire.intensity <= 0.05) { effects.removeFire(b.fire); b.fire = null; onEvent('Пожежу ліквідовано'); } else burning = true;
      }
      if (!burning && v.timer < v.spec.onScene - 20) v.timer = Math.min(v.timer, 0);
    }
    if (v.type === 'ambulance' && v.timer <= 0 && inc.injured > 0) {
      onEvent(`Швидка госпіталізувала ${inc.injured} постраждал${inc.injured === 1 ? 'ого' : 'их'}`);
      inc.injured = 0;
    }
    if (v.timer <= 0) {
      v.state = 'back';
      inc.needs.delete(v.type);
      drive(v, inc.node, nearestBase(v.type, inc.node)); // medics take the injured to the nearest hospital
    }
  }

  function update(dt) {
    blink += dt;
    const on = Math.floor(blink * 4) % 2 === 0;
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      if (v.state === 'onScene') workOnScene(v, dt);
      else {
        const arrived = advance(v, graph.nodes, dt, (ag) => (ag.k < ag.route.length ? ag.route[ag.k++] : -1));
        if (arrived && v.state === 'toScene') { v.state = 'onScene'; v.siren.stop(); } // lights only on the scene
        else if (arrived && v.state === 'back') { remove(v, i); continue; }
      }
      placeAgent(v, graph.nodes, v.state === 'onScene' ? 4 : 1.8, P);
      v.obj.position.set(P.x, roadHeight(P.x, P.z, -Math.sin(P.yaw), -Math.cos(P.yaw)) + 0.3, P.z);
      if (v.state === 'toScene') v.siren.update(v.obj.position);
      v.obj.rotation.y = P.yaw;
      const [l0, l1] = v.obj.userData.lamps;
      const flashing = v.state !== 'back';
      l0.color.set(flashing && on ? '#4f8bff' : '#16203a');
      l1.color.set(flashing && !on ? '#ff3b3b' : '#3a1616');
    }
    for (let i = incidents.length - 1; i >= 0; i--) {
      const inc = incidents[i];
      inc.age += dt;
      if (inc.age > 5 && inc.units.size === 0 && inc.needs.size === 0) incidents.splice(i, 1);
      else if (Math.floor(inc.age) % 3 === 0) dispatch(inc); // retry calls that found no free crew
    }
  }

  return { report, update, setBases, vehicles, incidents, TYPES };
}
