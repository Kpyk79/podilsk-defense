// City buses: keep to the main streets, stop at transit stops (map editor) or every few hundred metres,
// run from early morning to late evening.
import * as THREE from 'three';
import { roadHeight } from '../world/bridges.js';
import { QUALITY } from '../quality.js';
import { busGeometry, paintedMaterial } from '../render/streetModels.js';
import { advance, placeAgent } from './traffic.js';
import { busNext, WIDE } from './busRoute.js';

const LEN = 12, LIFT = 0.36;
const LIVERY = ['#f2c230', '#2d6fb8', '#d8d8d2', '#c8402e', '#3c8f4f'];
const STOP_TIME = 14, STOP_EVERY = 450, STOP_NEAR = 25;
const VIEW = 2400;

export function createBuses({ scene, graph }) {
  const n = QUALITY.buses;
  const mesh = new THREE.InstancedMesh(busGeometry(), paintedMaterial({ roughness: 0.4, metalness: 0.4 }), n);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const busGroup = new THREE.Group();
  busGroup.userData.lod = 2600; // render/streaming.js hides them when zoomed far out
  busGroup.add(mesh);
  scene.add(busGroup);
  const dummy = new THREE.Object3D(), color = new THREE.Color(), P = { x: 0, z: 0, yaw: 0 };
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const wreckColor = new THREE.Color('#1a1714');
  const wideStarts = graph.main.filter((id) => graph.nodes[id].adj.some((e) => e.w >= WIDE));
  let stops = new Set();

  function spawn() {
    const list = wideStarts.length ? wideStarts : graph.main;
    const a = list[Math.floor(Math.random() * list.length)];
    const adj = graph.nodes[a].adj;
    const e = adj.find((x) => x.w >= WIDE) ?? adj[0];
    const len = Math.max(0.01, Math.hypot(graph.nodes[e.to].x - graph.nodes[a].x, graph.nodes[e.to].z - graph.nodes[a].z));
    return { a, b: e.to, w: e.w, s: Math.random() * len, len, speed: 9 + Math.random() * 3, dwell: 0, sinceStop: Math.random() * STOP_EVERY, lastStop: -1, wreck: 0 };
  }
  const buses = Array.from({ length: n }, (_, i) => {
    mesh.setColorAt(i, color.set(LIVERY[i % LIVERY.length]));
    return { ...spawn(), livery: LIVERY[i % LIVERY.length] };
  });

  const pickNext = (bus) => {
    if (bus.dwell > 0) return -1;
    const atStop = stops.size ? stops.has(bus.b) && bus.lastStop !== bus.b : bus.sinceStop > STOP_EVERY;
    if (atStop && !bus.express) { bus.dwell = STOP_TIME; bus.lastStop = bus.b; bus.sinceStop = 0; return -1; }
    const e = busNext(graph.nodes, bus);
    bus.w = e.w;
    bus.sinceStop += bus.len;
    return e.to;
  };

  function update(dt, { hour, alarmOn, view }) {
    const service = hour >= 5.5 && hour < 23;
    buses.forEach((bus, i) => {
      if (bus.wreck > 0) {
        bus.wreck -= dt;
        if (bus.wreck <= 0) { Object.assign(bus, spawn()); mesh.setColorAt(i, color.set(bus.livery)); mesh.instanceColor.needsUpdate = true; }
      } else if (service) {
        bus.express = alarmOn; // during an alarm they drive on without stopping
        if (bus.dwell > 0) bus.dwell -= dt;
        advance(bus, graph.nodes, dt, pickNext);
      }
      placeAgent(bus, graph.nodes, (bus.w ?? 7) * 0.25, P);
      if ((!service && bus.wreck <= 0) || Math.abs(P.x - view.x) > VIEW || Math.abs(P.z - view.z) > VIEW) {
        mesh.setMatrixAt(i, hidden);
        return;
      }
      const fx = -Math.sin(P.yaw) * LEN * 0.5, fz = -Math.cos(P.yaw) * LEN * 0.5;
      const hF = roadHeight(P.x + fx, P.z + fz, fx, fz), hB = roadHeight(P.x - fx, P.z - fz, fx, fz);
      dummy.position.set(P.x, (hF + hB) / 2 + LIFT, P.z);
      dummy.rotation.set(Math.atan2(hF - hB, LEN), P.yaw, 0, 'YXZ');
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** A blast: buses close by burn out; returns casualties among passengers. */
  function blast(pos, radius, hour) {
    let killed = 0, injured = 0;
    if (hour < 5.5 || hour >= 23) return { killed, injured };
    buses.forEach((bus, i) => {
      if (bus.wreck > 0) return;
      placeAgent(bus, graph.nodes, (bus.w ?? 7) * 0.25, P);
      const d = Math.hypot(P.x - pos.x, P.z - pos.z);
      if (d >= radius) return;
      bus.wreck = 150;
      mesh.setColorAt(i, wreckColor);
      mesh.instanceColor.needsUpdate = true;
      const people = 5 + Math.floor(Math.random() * 20);
      const k = d < radius * 0.4 ? Math.round(people * 0.3) : 0;
      killed += k;
      injured += Math.round((people - k) * 0.6);
    });
    return { killed, injured };
  }

  /** Transit stops from the map editor: buses stop at the road nodes nearest to them. */
  function setStops(points) {
    stops = new Set(points.map((p) => graph.nearest(p.x, p.z)).filter((id, k) => Math.hypot(graph.nodes[id].x - points[k].x, graph.nodes[id].z - points[k].z) < STOP_NEAR));
  }

  return { update, blast, setStops, buses };
}
