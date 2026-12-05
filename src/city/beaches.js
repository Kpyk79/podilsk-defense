// Town beaches: OSM has none here, so the two big ponds nearest the town get one on the shore that faces it.
// A sand strip along ~80 m of shoreline running a little into the water, a lifeguard tower and changing cabins
// (there all year), and rows of parasols with sunbeds facing the water (May to September, furniture.js).
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { pointInPolygon, polygonArea } from '../lib/geo.js';
import * as T from '../render/textures.js';
import { GEO, instanced } from './furniture.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BEACHES = 2, MIN_AREA = 90000, MAX_DIST = 6500, HALF = 40, DEPTH = 22; // m², from the town centre, shoreline half-length, sand depth
const PARASOLS = ['#e8402f', '#f4f1ea', '#2b7bc0', '#f2c230', '#2f9a5a'];

/** Shore points: walk the polygon from vertex i both ways for `half` metres, resampled every 3 m. */
function shoreline(flat, i, half) {
  const n = flat.length / 2, P = (k) => [flat[((k % n) + n) % n * 2], flat[((k % n) + n) % n * 2 + 1]];
  const walk = (dir) => {
    const out = [P(i)];
    let len = 0;
    for (let k = i; len < half && Math.abs(k - i) < n; k += dir) {
      const [ax, az] = P(k), [bx, bz] = P(k + dir), l = Math.hypot(bx - ax, bz - az);
      for (let t = 3; t <= l && len + t <= half; t += 3) out.push([ax + ((bx - ax) * t) / l, az + ((bz - az) * t) / l]);
      len += l;
    }
    return out;
  };
  return [...walk(-1).reverse(), ...walk(1).slice(1)];
}

export function buildBeaches(scene, water) {
  const near = (f) => Math.min(...f.filter((_, i) => i % 2 === 0).map((x, i) => Math.hypot(x, f[i * 2 + 1])));
  const ponds = water.filter((f) => polygonArea(f) > MIN_AREA).sort((a, b) => near(a) - near(b)).slice(0, BEACHES);
  const sandMat = new THREE.MeshStandardMaterial({ map: T.sand(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
  const cabins = [], towers = [], poles = [], tops = [], beds = [];
  let made = 0;
  for (const f of ponds) {
    // the vertex nearest the town centre (the origin)
    let best = -1, bd = Infinity;
    for (let i = 0; i < f.length; i += 2) { const d = Math.hypot(f[i], f[i + 1]); if (d < bd) { bd = d; best = i / 2; } }
    if (bd > MAX_DIST) continue;
    const pts = shoreline(f, best, HALF);
    if (pts.length < 6) continue;
    // per point: normal pointing away from the water, smoothed over neighbours
    const nrm = pts.map((_, k) => {
      const [ax, az] = pts[Math.max(0, k - 2)], [bx, bz] = pts[Math.min(pts.length - 1, k + 2)];
      let nx = bz - az, nz = -(bx - ax);
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      if (pointInPolygon(pts[k][0] + nx * 3, pts[k][1] + nz * 3, f)) { nx = -nx; nz = -nz; }
      return [nx, nz];
    });
    // sand: a ribbon from 4 m into the water to DEPTH m up the shore
    const pos = [], uv = [], idx = [];
    pts.forEach(([x, z], k) => {
      const [nx, nz] = nrm[k], taper = Math.min(1, Math.min(k, pts.length - 1 - k) / 4) * 0.6 + 0.4;
      for (const off of [-4, DEPTH * taper]) {
        const px = x + nx * off, pz = z + nz * off;
        pos.push(px, heightAt(px, pz) + (off < 0 ? 0.12 : 0.25), pz);
        uv.push(px / 8, pz / 8);
      }
      if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.attributes.normal.array[1] < 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); }
    const sand = new THREE.Mesh(g, sandMat);
    sand.name = 'beach';
    sand.receiveShadow = true;
    scene.add(sand);

    const at = (k, off) => { const [x, z] = pts[k], [nx, nz] = nrm[k]; const px = x + nx * off, pz = z + nz * off; return { x: px, z: pz, y: heightAt(px, pz) + 0.25, yaw: Math.atan2(-nx, -nz) }; };
    const mid = Math.floor(pts.length / 2);
    towers.push(at(mid, 9));
    for (const k of [2, 4, 6]) cabins.push({ ...at(k, DEPTH - 5), color: PARASOLS[k % PARASOLS.length] });
    // two rows of parasols, each with a pair of sunbeds facing the water
    for (let k = 3; k < pts.length - 3; k += 2) {
      if (Math.abs(k - mid) < 2) continue;
      for (const [row, off] of [[0, 5], [1, 11]]) {
        const p = at(k + row, off);
        poles.push(p); tops.push({ ...p, color: PARASOLS[(k + row) % PARASOLS.length] });
        const [nx, nz] = nrm[k], ex = -nz, ez = nx;
        for (const s of [-0.5, 0.5]) beds.push({ x: p.x + ex * s, y: p.y, z: p.z + ez * s, yaw: p.yaw }); // feet to the water
      }
    }
    made++;
  }
  if (!made) return 0;
  const white = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.7 });
  instanced(scene, GEO.parasolPole(), new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 0.5 }), poles);
  instanced(scene, GEO.parasolTop(1.4), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide }), tops);
  instanced(scene, GEO.sunbed(), white, beds);
  // all year: changing cabins and a lifeguard tower (legs, deck, hut, roof)
  instanced(scene, new THREE.BoxGeometry(1.3, 2.2, 1.3).translate(0, 1.1, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }), cabins, { summer: false });
  const leg = (x, z) => new THREE.BoxGeometry(0.12, 2.6, 0.12).translate(x, 1.3, z);
  const towerGeo = [leg(-0.9, -0.9), leg(0.9, -0.9), leg(-0.9, 0.9), leg(0.9, 0.9), new THREE.BoxGeometry(2.2, 0.12, 2.2).translate(0, 2.6, 0)];
  instanced(scene, mergeGeometries(towerGeo), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.8 }), towers, { summer: false });
  instanced(scene, new THREE.BoxGeometry(1.8, 1.4, 1.8).translate(0, 3.36, 0), new THREE.MeshStandardMaterial({ color: '#c8242b', roughness: 0.7 }), towers, { summer: false });
  instanced(scene, new THREE.ConeGeometry(1.7, 0.7, 4).rotateY(Math.PI / 4).translate(0, 4.4, 0), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.7 }), towers, { summer: false });
  return made;
}

