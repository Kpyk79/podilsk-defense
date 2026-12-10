// A destroyed building breaks into pieces of itself: the walls split along floors into panels (blocks of flats)
// or brickwork blocks (houses), the roof into slabs, each piece keeping its bit of facade texture and colour.
// Pieces fall under gravity, spin, bounce and settle flat on the ground or on the rubble already there,
// so the heap grows where the building stood. A weak warhead brings down only the top: the rest stands.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';

const G = 9.8, PILE = 1; // m per rubble-heap cell
const MAX_PIECES = 420; // per building; big blocks get bigger pieces
const UP = new THREE.Vector3(0, 1, 0);

/** Collects triangles per material key, each flipped to face `ref`. */
class Pieces {
  constructor() { this.keys = new Map(); this.list = []; }
  arr(key) { if (!this.keys.has(key)) this.keys.set(key, { pos: [], nrm: [], uv: [], col: [] }); return this.keys.get(key); }
  tri(key, a, b, c, ta, tb, tc, col, ref) {
    const A = this.arr(key);
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.dot(ref) < 0) { [b, c] = [c, b]; [tb, tc] = [tc, tb]; n.negate(); }
    n.normalize();
    for (const [p, t] of [[a, ta], [b, tb], [c, tc]]) { A.pos.push(p.x, p.y, p.z); A.nrm.push(n.x, n.y, n.z); A.uv.push(t[0], t[1]); A.col.push(col.r, col.g, col.b); }
  }
  quad(key, p, t, col, ref) { this.tri(key, p[0], p[1], p[2], t[0], t[1], t[2], col, ref); this.tri(key, p[0], p[2], p[3], t[0], t[2], t[3], col, ref); }
  /** Starts a piece: everything added until end() belongs to it. */
  begin(key) { this.cur = { key, start: this.arr(key).pos.length / 3 }; }
  end(centre, thin, size, yFrac, out, T) {
    const c = this.cur;
    c.count = this.arr(c.key).pos.length / 3 - c.start;
    Object.assign(c, { centre, thin, size, yFrac, out, T });
    this.list.push(c);
  }
}

/** A thin slab with face quad f (4 points, outward normal n), thickness T behind it; uv on both faces. */
function slab(P, key, f, n, T, uv, col, side) {
  const back = f.map((p) => p.clone().addScaledVector(n, -T));
  P.quad(key, f, uv, col, n);
  P.quad(key, back, uv, side, n.clone().negate());
  const c = f.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(0.25).addScaledVector(n, -T / 2);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, q = [f[i], f[j], back[j], back[i]];
    const mid = q[0].clone().add(q[1]).multiplyScalar(0.5).sub(c);
    P.quad(key, q, [uv[i], uv[j], uv[j], uv[i]], side, mid);
  }
  return c;
}

/** A thin prism from triangle (a, b, c) with attributes, thickness T below its normal. */
function shard(P, key, v, n, T, col, side) {
  const [a, b, c] = v.map((x) => x.p), back = [a, b, c].map((p) => p.clone().addScaledVector(n, -T));
  P.tri(key, a, b, c, v[0].uv, v[1].uv, v[2].uv, col, n);
  P.tri(key, back[0], back[1], back[2], v[0].uv, v[1].uv, v[2].uv, side, n.clone().negate());
  const m = a.clone().add(b).add(c).multiplyScalar(1 / 3).addScaledVector(n, -T / 2);
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, q = [[a, b, c][i], [a, b, c][j], back[j], back[i]];
    P.quad(key, q, [v[i].uv, v[j].uv, v[j].uv, v[i].uv], side, q[0].clone().add(q[1]).multiplyScalar(0.5).sub(m));
  }
  return m;
}

/** Splits a triangle (vertices { p, uv }) on its longest edge until every edge is under S. */
function split(v, S, out) {
  const d = [0, 1, 2].map((i) => v[i].p.distanceTo(v[(i + 1) % 3].p));
  const i = d.indexOf(Math.max(...d));
  if (d[i] <= S || out.length > MAX_PIECES * 2) { out.push(v); return out; }
  const a = v[i], b = v[(i + 1) % 3], c = v[(i + 2) % 3];
  const m = { p: a.p.clone().lerp(b.p, 0.5), uv: [(a.uv[0] + b.uv[0]) / 2, (a.uv[1] + b.uv[1]) / 2] };
  split([a, m, c], S, out);
  return split([m, b, c], S, out);
}

/**
 * Builds the pieces of building b. src: { walls: { key, uScale, vFn } | null, low, tris: [{ key, pos, uv, col, nrm }] }
 * (tris: everything but the plain walls, in world coordinates). Returns Pieces.
 */
function cut(b, src, rnd) {
  const P = new Pieces();
  const n = b.flat.length / 2;
  let perim = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; perim += Math.hypot(b.flat[j * 2] - b.flat[i * 2], b.flat[j * 2 + 1] - b.flat[i * 2 + 1]); }
  const apt = src.walls?.key === 'apt';
  const wallH = src.walls ? b.wallH : 0;
  const cell = Math.max(apt ? 9 : 2.4, (perim * wallH) / (MAX_PIECES * 0.75)); // m² per wall piece
  const soot = () => 0.6 + rnd() * 0.4;
  const inside = apt ? new THREE.Color('#8f8a82') : new THREE.Color('#a8664e'); // broken concrete / brick
  if (src.walls) {
    const { key, uScale, vFn } = src.walls;
    const rowH = Math.max(1.2, Math.sqrt(cell * (apt ? 0.9 : 0.8)));
    const rows = Math.max(1, Math.round(wallH / rowH));
    let run = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x0 = b.flat[i * 2], z0 = b.flat[i * 2 + 1], x1 = b.flat[j * 2], z1 = b.flat[j * 2 + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.05) continue;
      const ex = (x1 - x0) / len, ez = (z1 - z0) / len, out = new THREE.Vector3(ez, 0, -ex);
      // which side is outside: away from the centre
      if (out.x * ((x0 + x1) / 2 - b.cx) + out.z * ((z0 + z1) / 2 - b.cz) < 0) out.negate();
      const cols = Math.max(1, Math.round(len / (cell / rowH)));
      for (let c = 0; c < cols; c++) {
        // bricks: every other row shifted half a block, like a bond
        for (let r = 0; r < rows; r++) {
          const shift = !apt && r % 2 && cols > 1 ? 0.5 : 0;
          const t0 = Math.max(0, (c - shift) / cols) * len, t1 = Math.min(1, (c + 1 - shift) / cols) * len;
          if (t1 - t0 < 0.1) continue;
          const y0 = r === 0 ? 0 : (r / rows) * wallH, y1 = ((r + 1) / rows) * wallH;
          const Y = (y) => (y === 0 ? src.low : b.base + y);
          const f = [[t0, y0], [t1, y0], [t1, y1], [t0, y1]].map(([t, y]) => new THREE.Vector3(x0 + ex * t, Y(y), z0 + ez * t));
          const uv = [[t0, y0], [t1, y0], [t1, y1], [t0, y1]].map(([t, y]) => [(run + t) / uScale, vFn(y)]);
          P.begin(key);
          const k = soot();
          const T = apt ? 0.3 : 0.38;
          const centre = slab(P, key, f, out, T, uv, b.wall.clone().multiplyScalar(k), inside);
          P.end(centre, out.clone(), [t1 - t0, y1 - y0], (y0 + y1) / 2 / wallH, out, T);
        }
      }
      run += len;
    }
  }
  const S = Math.sqrt(cell) * 1.3;
  for (const t of src.tris) {
    const flatTop = t.nrm[1] > 0.95;
    for (let i = 0; i < t.pos.length; i += 9) {
      const v = [0, 1, 2].map((k) => ({ p: new THREE.Vector3(t.pos[i + k * 3], t.pos[i + k * 3 + 1], t.pos[i + k * 3 + 2]), uv: [t.uv[(i / 3 + k) * 2], t.uv[(i / 3 + k) * 2 + 1]] }));
      const nn = new THREE.Vector3(t.nrm[i], t.nrm[i + 1], t.nrm[i + 2]);
      const col = new THREE.Color(t.col[i], t.col[i + 1], t.col[i + 2]);
      for (const s of split(v, S, [])) {
        P.begin(t.key);
        const T = flatTop ? 0.3 : 0.12;
        const centre = shard(P, t.key, s, nn, T, col.clone().multiplyScalar(soot()), inside);
        const size = Math.max(s[0].p.distanceTo(s[1].p), s[1].p.distanceTo(s[2].p));
        const outward = centre.clone().sub(new THREE.Vector3(b.cx, centre.y, b.cz)).setY(0).normalize();
        P.end(centre, nn.clone(), [size, size * 0.5], Math.min(1, (centre.y - b.base) / Math.max(1, b.h)), outward, T);
      }
    }
  }
  return P;
}

// push(...big) overflows the call stack on a large block's pieces, so copy in a loop
const append = (dst, src) => { for (let i = 0; i < src.length; i++) dst.push(src[i]); };

/** mats: material key → material for pieces. */
export function createFracture(scene, mats) {
  const active = [], pending = new Set(); // pending: ruins whose pieces moved since the last draw
  const dq = new THREE.Quaternion(), ax = new THREE.Vector3(), tmp = new THREE.Vector3(), tn = new THREE.Vector3();

  /**
   * b breaks up. src: as for cut(); blast { x, z } or null; power 0..1 (how much falls and how far);
   * delay s before it goes. settle: lay everything down at once (a ruin restored from a save).
   */
  function shatter(b, src, blast, power, delay = 0, settle = false) {
    let seed = b.id * 9301 + 49297;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const P = cut(b, src, rnd);
    if (!P.list.length) return null;
    // one geometry for the whole building, a group per material
    const pos = [], nrm = [], uv = [], col = [], groups = [], matList = [];
    const offset = new Map();
    for (const [key, A] of P.keys) {
      offset.set(key, pos.length / 3);
      groups.push([pos.length / 3, A.pos.length / 3, matList.length]);
      matList.push(mats[key] ?? mats.flat);
      append(pos, A.pos); append(nrm, A.nrm); append(uv, A.uv); append(col, A.col);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    for (const [s, c, m] of groups) geo.addGroup(s, c, m);
    geo.computeBoundingSphere();
    geo.boundingSphere.radius += 40; // pieces fly off the footprint
    const mesh = new THREE.Mesh(geo, matList);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);

    // what stays standing: a weak blast takes only the upper part, unevenly
    const keep = (1 - power) * 0.7;
    const bx = blast ? b.cx - blast.x : 0, bz = blast ? b.cz - blast.z : 0, bl = Math.hypot(bx, bz) || 1;
    const pieces = P.list.map((p) => {
      const start = offset.get(p.key) + p.start;
      const local = new Float32Array(p.count * 3), lnrm = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count * 3; i += 3) {
        local[i] = pos[start * 3 + i] - p.centre.x; local[i + 1] = pos[start * 3 + i + 1] - p.centre.y; local[i + 2] = pos[start * 3 + i + 2] - p.centre.z;
        lnrm[i] = nrm[start * 3 + i]; lnrm[i + 1] = nrm[start * 3 + i + 1]; lnrm[i + 2] = nrm[start * 3 + i + 2];
      }
      const falls = p.yFrac > keep + (rnd() - 0.5) * 0.25;
      const near = blast ? Math.max(0, 1 - Math.hypot(p.centre.x - blast.x, p.centre.z - blast.z) / (b.radius * 2 + 10)) : 0;
      const push = (0.5 + 4 * power) * near * rnd(); // only the side facing the blast is thrown
      return {
        start, count: p.count, local, lnrm, thin: p.thin, half: p.T / 2, span: Math.min(p.size[0], p.size[1]) / 2, area: p.size[0] * p.size[1],
        pos: p.centre.clone(), q: new THREE.Quaternion(),
        v: new THREE.Vector3((bx / bl) * push + p.out.x * rnd() * 1.5, 0, (bz / bl) * push + p.out.z * rnd() * 1.5),
        w: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1 + 2.5 * power),
        // progressive collapse: the top goes first, each floor gives way when the falling mass reaches it
        tr: delay + Math.sqrt((2 * (1 - p.yFrac) * b.h) / (G * 0.8)) + rnd() * 0.12 - near * 0.15,
        state: falls ? 0 : 2,
      };
    });
    const s = { b, mesh, geo, pieces, t: 0, pile: new Map() };
    if (settle) {
      for (const p of pieces) p.tr = 0;
      for (let i = 0; i < 300 && step(s, 1 / 20); i++);
      write(s);
    } else active.push(s);
    return s;
  }

  function floorAt(s, x, z) {
    const k = `${Math.floor(x / PILE)},${Math.floor(z / PILE)}`;
    let h = s.pile.get(k);
    if (h === undefined) s.pile.set(k, (h = heightAt(x, z)));
    return h;
  }
  /** A piece came to rest: the heap rises under it. */
  function addPile(s, p) {
    const r = Math.max(0, Math.round(p.span / PILE));
    const add = Math.min(0.9, (p.half * 2 * p.area * 3.5) / ((2 * r + 1) * (2 * r + 1) * PILE * PILE)); // rubble is bulky: voids
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const x = p.pos.x + i * PILE, z = p.pos.z + j * PILE;
      s.pile.set(`${Math.floor(x / PILE)},${Math.floor(z / PILE)}`, floorAt(s, x, z) + add);
    }
  }

  /** Advances one shattered building; false once every piece is at rest. */
  function step(s, dt) {
    s.t += dt;
    let busy = false;
    for (const p of s.pieces) {
      if (p.state === 2) continue;
      busy = true;
      if (p.state === 0) { if (s.t < p.tr) continue; p.state = 1; }
      if (p.state === 1) {
        p.v.y -= G * dt;
        p.pos.addScaledVector(p.v, dt);
        const wl = p.w.length();
        if (wl > 0.01) p.q.premultiply(dq.setFromAxisAngle(ax.copy(p.w).divideScalar(wl), wl * dt));
        const floor = floorAt(s, p.pos.x, p.pos.z) + p.half;
        if (p.pos.y <= floor) {
          p.pos.y = floor;
          if (p.v.y < -4) { // bounce, losing most of the energy
            p.v.y *= -0.2; p.v.x *= 0.4; p.v.z *= 0.4; p.w.multiplyScalar(0.4);
          } else {
            p.state = 3; p.v.set(0, 0, 0);
            // lie flat on its broad face, keeping the heading it landed with
            tn.copy(p.thin).applyQuaternion(p.q);
            p.tq = new THREE.Quaternion().setFromUnitVectors(tn, tn.y >= 0 ? UP : tmp.copy(UP).negate()).multiply(p.q);
            // propped on the rubble at an angle, not laid out like tiles
            p.tq.premultiply(dq.setFromAxisAngle(ax.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), 0.15 + Math.random() * 0.45));
            p.pos.y += p.span * 0.25;
            addPile(s, p);
          }
        }
      } else if (p.state === 3) {
        p.q.slerp(p.tq, Math.min(1, dt * 6));
        if (p.q.angleTo(p.tq) < 0.02) { p.q.copy(p.tq); p.state = 2; }
      }
      p.dirty = true;
      s.dirty = true;
    }
    return busy;
  }

  /** Moves the vertices of the pieces that moved to where they are now; uploads only that span. */
  function write(s) {
    const pa = s.geo.attributes.position, na = s.geo.attributes.normal, P = pa.array, N = na.array;
    let lo = Infinity, hi = -1;
    for (const p of s.pieces) {
      if (!p.dirty) continue;
      p.dirty = false;
      const { x, y, z, w } = p.q, px = p.pos.x, py = p.pos.y, pz = p.pos.z;
      // the rotation as a matrix, once per piece rather than once per vertex
      const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w);
      const d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - x * w);
      const g = 2 * (x * z - y * w), h = 2 * (y * z + x * w), k = 1 - 2 * (x * x + y * y);
      const L = p.local, R = p.lnrm, o0 = p.start * 3;
      for (let i = 0; i < p.count * 3; i += 3) {
        const o = o0 + i, lx = L[i], ly = L[i + 1], lz = L[i + 2], nx = R[i], ny = R[i + 1], nz = R[i + 2];
        P[o] = a * lx + b * ly + c * lz + px; P[o + 1] = d * lx + e * ly + f * lz + py; P[o + 2] = g * lx + h * ly + k * lz + pz;
        N[o] = a * nx + b * ny + c * nz; N[o + 1] = d * nx + e * ny + f * nz; N[o + 2] = g * nx + h * ny + k * nz;
      }
      lo = Math.min(lo, o0); hi = Math.max(hi, o0 + p.count * 3);
    }
    s.dirty = false;
    if (hi < 0) return;
    for (const at of [pa, na]) { at.addUpdateRange(lo, hi - lo); at.needsUpdate = true; }
  }

  function update(dt) {
    for (let i = active.length - 1; i >= 0; i--) {
      const s = active[i];
      if (!step(s, Math.min(dt, 1 / 30))) active.splice(i, 1);
      if (s.dirty) pending.add(s);
    }
  }
  /** Once a frame, before rendering: the pieces' vertices follow their physics. */
  function draw() {
    for (const s of pending) write(s);
    pending.clear();
  }
  return { shatter, update, draw };
}
