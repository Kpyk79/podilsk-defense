// Builds all buildings into merged meshes per tile (apartment walls, house walls, tiled roofs, flat roofs, market)
// while remembering each building's vertex ranges so damage/collapse can be drawn per building.
import * as THREE from 'three';
import { polygonArea, bbox, centroid, mulberry32, pointInPolygon } from '../lib/geo.js';
import * as T from '../render/textures.js';
import { heightAt } from '../world/height.js';
import { tileKey } from '../render/streaming.js';
import { kiosks, hangarBox, barrelHangar } from './kiosks.js';
import { createFracture } from './fracture.js';
import { raiseSlabs } from './slabs.js';

const APT_TYPES = new Set(['apartments', 'commercial', 'retail', 'school', 'hospital', 'office', 'public', 'kindergarten', 'train_station']);
const HOUSE_WALLS = ['#f3efe6', '#efe2c4', '#e8d9b5', '#dfe6ea', '#f0d8c4', '#dfe6cf', '#ece6f0', '#e9e2d6'];
const APT_WALLS = ['#f0ede6', '#dcd8d0', '#e6dccb', '#d2d6d8', '#e9e1d3'];
// market kiosks: painted walls, mostly grey/white sheet-metal roofs, a few painted blue, red, green
const KIOSK_WALLS = ['#e8e4da', '#f0f0ea', '#d9d2c0', '#3f7cc0', '#2f8f5b', '#d9a12b', '#c0392b', '#e07b2e', '#7a8a99', '#8a5ab0'];
const MARKET_ROOFS = ['#c9cdd0', '#d8d8d4', '#b8bcbf', '#9aa0a5', '#c8c0b0', '#d0ccc4', '#4a73b8', '#a8473a', '#5f7d5a'];
// private houses of Podillia: asbestos slate (шифер) on the older ones, metal tile and profiled sheet on the newer
const SLATE_ROOFS = ['#a9a79f', '#9b9a94', '#b4b0a5', '#8f8f8a', '#a39d90'];
const TILE_ROOFS = ['#6b2a22', '#7d3326', '#4a3328', '#5a3a2c', '#2f4a3a', '#344a66', '#5b5f63', '#8e3b2c'];
const SHEET_ROOFS = ['#8a8f93', '#7a2e26', '#3d5a45', '#c9cdd0', '#3a4f6e', '#5a4636'];
const CHAR = new THREE.Color('#1d1814');

class Bucket {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; }
  get count() { return this.pos.length / 3; }
  /** Adds triangle a,b,c (THREE.Vector3) flipped if needed so its normal points along `ref`. */
  tri(a, b, c, uvA, uvB, uvC, color, ref) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.dot(ref) < 0) { [b, c] = [c, b]; [uvB, uvC] = [uvC, uvB]; n.negate(); }
    n.normalize();
    for (const [p, t] of [[a, uvA], [b, uvB], [c, uvC]]) {
      this.pos.push(p.x, p.y, p.z);
      this.nrm.push(n.x, n.y, n.z);
      this.uv.push(t[0], t[1]);
      this.col.push(color.r, color.g, color.b);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

function walls(bucket, flat, h, color, uScale, vFn) {
  let run = 0;
  const n = flat.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = flat[i * 2], z0 = flat[i * 2 + 1], x1 = flat[j * 2], z1 = flat[j * 2 + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const out = v3(z1 - z0, 0, -(x1 - x0));
    const u0 = run / uScale, u1 = (run + len) / uScale;
    const A = v3(x0, 0, z0), B = v3(x1, 0, z1), C = v3(x1, h, z1), D = v3(x0, h, z0);
    bucket.tri(A, C, B, [u0, vFn(0)], [u1, vFn(h)], [u1, vFn(0)], color, out);
    bucket.tri(A, D, C, [u0, vFn(0)], [u0, vFn(h)], [u1, vFn(h)], color, out);
    run += len;
  }
}

function flatRoof(bucket, flat, h, color) {
  const contour = [];
  for (let i = 0; i < flat.length; i += 2) contour.push(new THREE.Vector2(flat[i], flat[i + 1]));
  const up = v3(0, 1, 0);
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    const P = [a, b, c].map((k) => v3(contour[k].x, h, contour[k].y));
    bucket.tri(P[0], P[1], P[2], [P[0].x / 12, P[0].z / 12], [P[1].x / 12, P[1].z / 12], [P[2].x / 12, P[2].z / 12], color, up);
  }
}

const mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);
const EAVE = 0.5; // roofs overhang the walls

/** UV for a roof face with eave a→b: u along the eave, v up the slope (4 m per texture). */
function slopeUV(a, b) {
  const e = b.clone().sub(a).setY(0).normalize();
  return (v) => {
    const d = v.clone().sub(a), along = d.x * e.x + d.z * e.z;
    return [along / 4, (Math.hypot(d.x - e.x * along, d.z - e.z * along) + d.y) / 4];
  };
}

/** Pitched roof over a 4-corner footprint: gable (hip = false; the gable walls go to the house bucket) or hip. */
function pitchedRoof(roofB, wallB, flat, h, hip, roofColor, wallColor, wallUV) {
  const p = [0, 1, 2, 3].map((i) => v3(flat[i * 2], h, flat[i * 2 + 1]));
  const q0 = p[0].distanceTo(p[1]) >= p[1].distanceTo(p[2]) ? p : [p[1], p[2], p[3], p[0]]; // q0-q1 a long side
  const center = mid(q0[0], q0[2]);
  const width = q0[1].distanceTo(q0[2]), len = q0[0].distanceTo(q0[1]);
  const rise = THREE.MathUtils.clamp(width * 0.4, 1.2, 3.8);
  const M1 = mid(q0[3], q0[0]).setY(h + rise), M2 = mid(q0[1], q0[2]).setY(h + rise); // ridge ends over the gables
  const ridge = M2.clone().sub(M1).setY(0).normalize();
  const along = (v, d) => v.clone().addScaledVector(ridge, d);
  const inset = hip ? Math.min(width * 0.5, len * 0.5 - 0.3) : -EAVE;
  const R1 = along(M1, inset), R2 = along(M2, -inset);
  // eaves: corners pushed out past the walls and a little down
  const side = (v) => { const d = v.clone().sub(center).setY(0), a = d.dot(ridge); return d.addScaledVector(ridge, -a).normalize(); };
  const q = q0.map((v) => v.clone().addScaledVector(side(v), EAVE).addScaledVector(ridge, Math.sign(v.clone().sub(center).dot(ridge)) * EAVE).setY(h - 0.2));
  const up = v3(0, 1, 0);
  const face = (pts, out) => {
    const uv = slopeUV(pts[0], pts[1]), ref = out.clone().setY(0).normalize().add(up);
    for (let i = 1; i < pts.length - 1; i++) roofB.tri(pts[0], pts[i], pts[i + 1], uv(pts[0]), uv(pts[i]), uv(pts[i + 1]), roofColor, ref);
  };
  face([q[0], q[1], R2, R1], side(q[0]));
  face([q[2], q[3], R1, R2], side(q[2]));
  if (hip) {
    face([q[1], q[2], R2], ridge);
    face([q[3], q[0], R1], ridge.clone().negate());
  } else {
    for (const [a, b, R, out] of [[q0[1], q0[2], M2, ridge], [q0[3], q0[0], M1, ridge.clone().negate()]]) {
      wallB.tri(a, b, R, [0, wallUV(h)], [width / 8, wallUV(h)], [width / 16, wallUV(h + rise)], wallColor, out);
    }
  }
  return rise;
}

/** Tent roof (all slopes meet at one peak) over a small house of any shape. */
function tentRoof(roofB, flat, h, cx, cz, area, color) {
  const rise = THREE.MathUtils.clamp(Math.sqrt(area) * 0.3, 1.2, 3.5);
  const P = v3(cx, h + rise, cz), n = flat.length / 2, up = v3(0, 1, 0);
  const eave = (i) => { const x = flat[i * 2], z = flat[i * 2 + 1], l = Math.hypot(x - cx, z - cz) || 1; return v3(x + ((x - cx) / l) * EAVE, h - 0.2, z + ((z - cz) / l) * EAVE); };
  for (let i = 0; i < n; i++) {
    const a = eave(i), b = eave((i + 1) % n), uv = slopeUV(a, b);
    roofB.tri(a, b, P, uv(a), uv(b), uv(P), color, mid(a, b).sub(P).setY(0).normalize().add(up));
  }
  return rise;
}

/** modelled(building): true for buildings drawn by their own model; they stay in the game but get no box here. */
export function buildBuildings(data, scene, { modelled = () => false } = {}) {
  const rnd = mulberry32(99);
  const tiles = new Map(); // tile key → buckets, so each streaming tile gets its own meshes
  const bucketsAt = (key) => {
    if (!tiles.has(key)) tiles.set(key, { apt: new Bucket(), house: new Bucket(), tile: new Bucket(), slate: new Bucket(), flat: new Bucket(), kiosk: new Bucket(), metal: new Bucket() });
    return tiles.get(key);
  };
  const buildings = [];

  const markets = (data.greens ?? []).filter(([kind]) => kind === 'market').map(([, flat]) => flat);
  const zones = (data.greens ?? []).filter(([kind]) => kind === 'farm' || kind === 'industrial').map(([, flat]) => flat);
  for (const [rawH, type, flat] of raiseSlabs(data.buildings, zones)) {
    const area = polygonArea(flat);
    if (area < 6) continue;
    const [cx, cz] = centroid(flat);
    const stall = markets.some((m) => pointInPolygon(cx, cz, m));
    const h = stall ? 3 : rawH;
    const isApt = !stall && (APT_TYPES.has(type) || h >= 9);
    const tile = tileKey(cx, cz), B = bucketsAt(tile);
    const pick = (arr) => new THREE.Color(arr[Math.floor(rnd() * arr.length)]);
    const station = type === 'train_station'; // the Podilsk station: ochre classical facade, red roof
    const picked = pick(isApt ? APT_WALLS : HOUSE_WALLS); // always drawn, so other buildings keep their colours
    const wallColor = station ? new THREE.Color('#e6cf8a') : picked;
    const ranges = [];
    const mark = (key, fn) => { const s = B[key].count; fn(); ranges.push({ tile, key, start: s, count: B[key].count - s }); };
    let roofTop = h, wallSpec = null;

    const own = modelled([h, type, flat]);
    if (own) { /* drawn by its model, which follows damage through onRedraw */ } else if (stall) {
      const hangar = hangarBox(flat);
      if (hangar) mark('metal', () => { roofTop = barrelHangar(B.metal, hangar, new THREE.Color('#ffffff'), new THREE.Color('#d6d2c8')); });
      else {
        roofTop = 0;
        for (const k of kiosks(flat, rnd)) {
          roofTop = Math.max(roofTop, k.h);
          mark('kiosk', () => walls(B.kiosk, k.flat, k.h, pick(KIOSK_WALLS), 3, (y) => y / k.h));
          mark('metal', () => flatRoof(B.metal, k.flat, k.h + 0.05, pick(MARKET_ROOFS)));
        }
      }
    } else if (isApt) {
      wallSpec = { key: 'apt', uScale: 12, vFn: (y) => y / 12.4 };
      mark('apt', () => walls(B.apt, flat, h, wallColor, 12, wallSpec.vFn));
      mark('flat', () => flatRoof(B.flat, flat, h, ((g) => (station ? new THREE.Color('#a4483a') : g))(new THREE.Color().setScalar(0.85 + rnd() * 0.3))));
    } else {
      const wallUV = (y) => Math.min(y / h, 1) * 0.86 + (y > h ? (y - h) / h : 0);
      wallSpec = { key: 'house', uScale: 8, vFn: wallUV };
      mark('house', () => walls(B.house, flat, h, wallColor, 8, wallUV));
      const r = rnd(), [key, colors] = r < 0.35 ? ['slate', SLATE_ROOFS] : r < 0.8 ? ['tile', TILE_ROOFS] : ['metal', SHEET_ROOFS];
      if (flat.length === 8 && area < 400) {
        const hip = rnd() < 0.6; // hipped four-slope roofs are the usual here, gables the rest
        mark(key, () => {
          mark('house', () => { roofTop += pitchedRoof(B[key], B.house, flat, h, hip, pick(colors), wallColor, wallUV); });
        });
      } else if (flat.length <= 20 && area < 250 && pointInPolygon(cx, cz, flat)) {
        mark(key, () => { roofTop += tentRoof(B[key], flat, h, cx, cz, area, pick(colors)); });
      } else {
        mark('flat', () => flatRoof(B.flat, flat, h, new THREE.Color().setScalar(0.75 + rnd() * 0.3)));
      }
    }

    // stand on the highest ground under the footprint, so the uphill side is not buried;
    // the wall bottoms reach down to the lowest ground as a plinth, so the downhill side does not float
    let base = heightAt(cx, cz), low = base;
    for (let i = 0; i < flat.length; i += 2) {
      const y = heightAt(flat[i], flat[i + 1]);
      base = Math.max(base, y); low = Math.min(low, y);
    }
    base -= 0.1; low -= 0.3;
    for (const { key, start, count } of ranges) {
      const p = B[key].pos;
      for (let i = start * 3 + 1; i < (start + count) * 3; i += 3) p[i] = p[i] === 0 ? low : p[i] + base;
    }
    const bb = bbox(flat);
    const floors = Math.max(1, Math.round(h / 3.1));
    const hp = Math.round(Math.min(2000, 60 + area * floors * 0.5));
    buildings.push({
      id: buildings.length, flat, h: roofTop, wall: wallColor, wallSpec, wallH: h, low, base, top: base + roofTop, cx, cz, bb, isApt, stall, ranges,
      radius: Math.hypot(bb.maxX - bb.minX, bb.maxZ - bb.minZ) / 2,
      pop: isApt ? Math.max(4, Math.round((area * floors) / 30)) : 3 + (buildings.length % 3),
      hp, maxHp: hp, destroyed: false, damage: 0, collapse: 0,
    });
  }

  const facadeA = T.apartmentFacade(), facadeH = T.houseFacade(), facadeK = T.kioskFacade();
  const mats = {
    apt: new THREE.MeshStandardMaterial({ map: facadeA.map, emissiveMap: facadeA.emissive, emissive: 0xffffff, emissiveIntensity: 0.45, vertexColors: true, roughness: 0.85 }),
    house: new THREE.MeshStandardMaterial({ map: facadeH.map, emissiveMap: facadeH.emissive, emissive: 0xffffff, emissiveIntensity: 0.35, vertexColors: true, roughness: 0.9 }),
    tile: new THREE.MeshStandardMaterial({ map: T.tileRoof(), vertexColors: true, roughness: 0.6, metalness: 0.15 }),
    slate: new THREE.MeshStandardMaterial({ map: T.slateRoof(), vertexColors: true, roughness: 0.95 }),
    flat: new THREE.MeshStandardMaterial({ map: T.flatRoof(), vertexColors: true, roughness: 0.95 }),
    kiosk: new THREE.MeshStandardMaterial({ map: facadeK.map, emissiveMap: facadeK.emissive, emissive: 0xffffff, emissiveIntensity: 0.35, vertexColors: true, roughness: 0.8 }),
    metal: new THREE.MeshStandardMaterial({ map: T.corrugatedMetal(), vertexColors: true, roughness: 0.55, metalness: 0.35 }),
  };

  const meshes = {}; // `${tile}|${key}` → mesh
  const original = {};
  for (const [tile, B] of tiles) for (const key of Object.keys(B)) {
    if (!B[key].count) continue;
    const geo = B[key].geometry();
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.userData.tile = tile;
    scene.add(mesh);
    meshes[`${tile}|${key}`] = mesh;
    original[`${tile}|${key}`] = { pos: geo.attributes.position.array.slice(), col: geo.attributes.color.array.slice() };
  }

  // spatial hash for blast / placement queries
  const CELL = 40, grid = new Map();
  const cellKey = (ix, iz) => ix * 100003 + iz;
  for (const b of buildings) {
    for (let ix = Math.floor(b.bb.minX / CELL); ix <= Math.floor(b.bb.maxX / CELL); ix++)
      for (let iz = Math.floor(b.bb.minZ / CELL); iz <= Math.floor(b.bb.maxZ / CELL); iz++) {
        const k = cellKey(ix, iz);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(b);
      }
  }

  function near(x, z, r) {
    const found = new Set();
    for (let ix = Math.floor((x - r) / CELL); ix <= Math.floor((x + r) / CELL); ix++)
      for (let iz = Math.floor((z - r) / CELL); iz <= Math.floor((z + r) / CELL); iz++)
        for (const b of grid.get(cellKey(ix, iz)) ?? []) found.add(b);
    return [...found];
  }

  // pieces of destroyed buildings: same textures, no lit windows
  const pieceMats = Object.fromEntries(Object.entries(mats).map(([k, m]) => [k, new THREE.MeshStandardMaterial({ map: m.map, vertexColors: true, roughness: 0.9, metalness: m.metalness })]));
  const fracture = createFracture(scene, pieceMats);

  /**
   * Building b breaks into pieces (fracture.js) that replace its box. blast { x, z } | null, power 0..1,
   * delay s; settle: a ruin restored from a save, laid down at once. False if it has nothing to break.
   */
  function shatter(b, blast, power, delay = 0, settle = false) {
    if (b.shattered || !b.ranges.length) return false;
    const tris = [];
    b.ranges.forEach((r, i) => {
      if (i === 0 && b.wallSpec) return; // the plain walls are cut into panels instead
      const g = meshes[`${r.tile}|${r.key}`].geometry, o = original[`${r.tile}|${r.key}`];
      const s = r.start * 3, e = (r.start + r.count) * 3;
      tris.push({ key: r.key, pos: o.pos.slice(s, e), col: o.col.slice(s, e), nrm: g.attributes.normal.array.slice(s, e), uv: g.attributes.uv.array.slice(r.start * 2, (r.start + r.count) * 2) });
    });
    b.ruin = fracture.shatter(b, { walls: b.wallSpec, low: b.low, tris }, blast, power, delay, settle);
    if (!b.ruin) return false;
    b.shattered = true;
    redraw(b);
    return true;
  }

  /** Re-draws a building from its originals: char by damage, squash by collapse (0..1); hidden once shattered. */
  function redraw(b) {
    const char = Math.min(0.5, b.damage * 0.55 + b.collapse * 0.2); // soot, not a black box
    const squash = 1 - b.collapse * 0.8;
    const dirty = new Set();
    for (const { tile, key: kind, start, count } of b.ranges) {
      const key = `${tile}|${kind}`;
      const geo = meshes[key].geometry;
      const pos = geo.attributes.position.array, col = geo.attributes.color.array;
      const o = original[key];
      geo.attributes.position.addUpdateRange(start * 3, count * 3);
      geo.attributes.color.addUpdateRange(start * 3, count * 3);
      for (let i = start * 3; i < (start + count) * 3; i += 3) {
        if (b.shattered) { pos[i] = b.cx; pos[i + 1] = b.base - 5; pos[i + 2] = b.cz; continue; } // its pieces stand in for it
        pos[i] = o.pos[i];
        pos[i + 2] = o.pos[i + 2];
        pos[i + 1] = b.base + (o.pos[i + 1] - b.base) * squash;
        col[i] = o.col[i] + (CHAR.r - o.col[i]) * char;
        col[i + 1] = o.col[i + 1] + (CHAR.g - o.col[i + 1]) * char;
        col[i + 2] = o.col[i + 2] + (CHAR.b - o.col[i + 2]) * char;
      }
      dirty.add(key);
    }
    for (const key of dirty) {
      meshes[key].geometry.attributes.position.needsUpdate = true;
      meshes[key].geometry.attributes.color.needsUpdate = true;
    }
    b.onRedraw?.(char, b.shattered ? 0 : squash); // buildings with their own model (the cathedral), signs on the wall
  }

  /** Building b stands whole again: its rubble goes and its box comes back, clean. */
  function rebuild(b) {
    if (b.ruin) { scene.remove(b.ruin.mesh); b.ruin.geo.dispose(); b.ruin = null; }
    Object.assign(b, { hp: b.maxHp, damage: 0, destroyed: false, collapse: 0, fall: null, shattered: false });
    redraw(b);
  }

  return { buildings, meshes, near, redraw, rebuild, shatter, updateDebris: fracture.update, drawDebris: fracture.draw };
}
