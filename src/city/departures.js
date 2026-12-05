// Cars pulling out of the yard parking lots (yardModels.js): one backs or drives out of its stall, rolls along
// the lot to the driveway, out onto the street and away along the road graph, then vanishes. Its stall is
// filled again a few minutes later. The car is the parked instance itself, moved frame by frame.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { roadHeight } from '../world/bridges.js';
import { advance, placeAgent, wander } from './traffic.js';
import { exitPath } from './yards.js';

const MAX_ACTIVE = 6, NEAR = 500; // at once; only lots this close to the view
const ROAD_LIFT = 0.36;

const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** parked: [{ mesh, j, x, z, yaw, lot, drive, s, matrix }] */
export function createDepartures({ parked, carGraph }) {
  const active = [];
  const next = wander(carGraph.nodes);
  const dummy = new THREE.Object3D(), hidden = new THREE.Matrix4().makeScale(0, 0, 0), P = { x: 0, z: 0, yaw: 0 };
  for (const m of new Set(parked.map((c) => c.mesh))) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; // cars drive off beyond the parked bounds
  }
  const put = (c, x, y, z, yaw) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    c.mesh.setMatrixAt(c.j, dummy.matrix);
    c.mesh.instanceMatrix.needsUpdate = true;
  };

  function start(c) {
    const path = exitPath(c);
    const [x0, z0] = path[0], [x1, z1] = path[1];
    const fwd = [-Math.sin(c.yaw), -Math.cos(c.yaw)]; // the car's nose
    const reverse = fwd[0] * (x1 - x0) + fwd[1] * (z1 - z0) < 0;
    active.push({ c, path, i: 0, t: 0, yaw: c.yaw, reverse, graph: null, left: 4 + Math.floor(Math.random() * 5) });
    c.busy = true;
  }

  function step(d, dt) {
    const { c } = d;
    if (!d.graph) {
      const [ax, az] = d.path[d.i], [bx, bz] = d.path[d.i + 1];
      const len = Math.max(0.01, Math.hypot(bx - ax, bz - az));
      d.t += ((d.i === 0 ? 1.6 : 4.5) * dt) / len;
      if (d.t >= 1) {
        d.i++; d.t = 0; d.reverse = false;
        if (d.i >= d.path.length - 1) { // on the street: join the road graph
          const n = carGraph.nearest(bx, bz), adj = n >= 0 ? carGraph.nodes[n].adj : [];
          if (!adj.length) return false;
          const e = adj[Math.floor(Math.random() * adj.length)];
          const A = carGraph.nodes[n], B = carGraph.nodes[e.to];
          d.graph = { a: n, b: e.to, s: 0, len: Math.max(0.01, Math.hypot(B.x - A.x, B.z - A.z)), w: e.w, speed: 6 };
        }
        return true;
      }
      const x = ax + (bx - ax) * d.t, z = az + (bz - az) * d.t;
      const heading = Math.atan2(-(bx - ax), -(bz - az)) + (d.reverse ? Math.PI : 0);
      d.yaw = lerpAngle(d.yaw, heading, Math.min(1, dt * 3));
      put(c, x, heightAt(x, z) + 0.08, z, d.yaw);
      return true;
    }
    const g = d.graph;
    g.speed = Math.min(12, g.speed + dt * 2.5);
    if (advance(g, carGraph.nodes, dt, (ag) => (--d.left > 0 ? next(ag) : -1))) return false;
    placeAgent(g, carGraph.nodes, (g.w ?? 6) * 0.25, P);
    d.yaw = lerpAngle(d.yaw, P.yaw, Math.min(1, dt * 4));
    put(c, P.x, roadHeight(P.x, P.z, -Math.sin(P.yaw), -Math.cos(P.yaw)) + ROAD_LIFT, P.z, d.yaw);
    return true;
  }

  /** view: camera target; density 0..1 of street life now (rush hours busier). */
  function update(dt, { view, density = 0.5 }) {
    for (let i = active.length - 1; i >= 0; i--) {
      const d = active[i];
      if (step(d, dt)) continue;
      d.c.mesh.setMatrixAt(d.c.j, hidden);
      d.c.mesh.instanceMatrix.needsUpdate = true;
      d.c.back = 240 + Math.random() * 360; // stall stays empty for a while
      active.splice(i, 1);
    }
    for (const c of parked) {
      if (c.back > 0 && (c.back -= dt) <= 0) {
        c.mesh.setMatrixAt(c.j, c.matrix);
        c.mesh.instanceMatrix.needsUpdate = true;
        c.busy = false;
      }
    }
    if (active.length >= MAX_ACTIVE || Math.random() > dt * density * 0.6) return;
    const near = parked.filter((c) => !c.busy && Math.abs(c.x - view.x) < NEAR && Math.abs(c.z - view.z) < NEAR);
    if (near.length) start(near[Math.floor(Math.random() * near.length)]);
  }
  return { update, get active() { return active.length; } };
}
