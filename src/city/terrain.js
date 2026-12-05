// Ground, landuse areas, roads, railways and water.
import * as THREE from 'three';
import { ribbon, offsetLine } from '../lib/geo.js';
import * as T from '../render/textures.js';
import { heightAt, rawHeightAt } from '../world/height.js';
import { bridgeLift } from '../world/bridges.js';
import { buildBridges } from './bridgeModels.js';
import { QUALITY } from '../quality.js';

const MAX_EDGE = 30; // metres: flat layers are split this fine so they follow the relief

/** Splits triangles (flat x,z arrays) until no edge is longer than MAX_EDGE. */
function subdivide(a, b, c, out) {
  const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
  const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a);
  const m = Math.max(ab, bc, ca);
  if (m <= MAX_EDGE * MAX_EDGE) { out.push(a, b, c); return; }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  if (m === ab) { const k = mid(a, b); subdivide(a, k, c, out); subdivide(k, b, c, out); }
  else if (m === bc) { const k = mid(b, c); subdivide(a, b, k, out); subdivide(a, k, c, out); }
  else { const k = mid(c, a); subdivide(a, b, k, out); subdivide(k, b, c, out); }
}

/** Inserts points so no polyline segment is longer than `max` metres. */
function densify(flat, max = 12) {
  const out = [flat[0], flat[1]];
  for (let i = 2; i < flat.length; i += 2) {
    const x0 = flat[i - 2], z0 = flat[i - 1], x1 = flat[i], z1 = flat[i + 1];
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / max);
    for (let k = 1; k <= n; k++) out.push(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n);
  }
  return out;
}

const MAIN = new Set(['motorway', 'trunk', 'primary', 'secondary']);
const SIDEWALK = new Set(['primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified']);
export const SIDEWALK_WIDTH = 2.2;


const SEASONLESS = new Set(['plaza', 'industrial', 'market', 'track', 'court', 'pitch', 'infield']); // paved or artificial
const GREEN_STYLE = {
  forest: ['forest', '#ffffff', 40], scrub: ['meadow', '#d8d8b0', 30], grass: ['grass', '#ffffff', 25],
  park: ['grass', '#c8f0a8', 25], pitch: ['pitch', '#a8b496', 40], farm: ['farm', '#ffffff', 30],
  orchard: ['meadow', '#e0f0c0', 25], cemetery: ['forest', '#c8c8b8', 25], yard: ['meadow', '#ffffff', 25],
  industrial: ['concrete', '#ffffff', 30], market: ['concrete', '#b4b0a8', 20], plaza: ['plazaTiles', '#ffffff', 8], firs: ['grass', '#c8eaa8', 25],
  stadium: ['grass', '#d0e8b8', 25], infield: ['pitch', '#c8d4b8', 40], track: ['track', '#ffffff', 20], court: ['court', '#ffffff', 20],
};
// sports surfaces overlap each other (pitch on a track inside a stadium): stack them, still below the roads
const SPORT_LIFT = { stadium: 0.14, track: 0.22, infield: 0.4, pitch: 0.55, court: 0.55 };
const COURTS = new Set(['basketball', 'tennis', 'volleyball', 'handball', 'multi']);

function decal(order) {
  // draws flat layers above the ground in a fixed order without z-fighting
  return { polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 4 };
}

function polygonGeometry(rings, uvScale, y) {
  const pos = [], uv = [], idx = [];
  for (const flat of rings) {
    const contour = [];
    for (let i = 0; i < flat.length; i += 2) contour.push(new THREE.Vector2(flat[i], flat[i + 1]));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const [A, B, C] = [contour[a], contour[b], contour[c]];
      // keep every triangle facing up (cross product y > 0) so back-face culling never hides it
      const up = (B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y) > 0;
      const tris = [];
      subdivide([A.x, A.y], up ? [B.x, B.y] : [C.x, C.y], up ? [C.x, C.y] : [B.x, B.y], tris);
      for (const [x, z] of tris) {
        idx.push(pos.length / 3);
        pos.push(x, heightAt(x, z) + y, z);
        uv.push(x / uvScale, z / uvScale);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return upNormals(g);
}

/** Smooth normals that always point up, whatever the triangle winding. */
function upNormals(g) {
  g.computeVertexNormals();
  const n = g.attributes.normal.array;
  for (let i = 1; i < n.length; i += 3) if (n[i] < 0) { n[i - 1] *= -1; n[i] *= -1; n[i + 1] *= -1; }
  return g;
}

/** lift: roads and sidewalks climb onto overpass decks (world/bridges.js); rails and rivers stay down. */
function ribbonGeometry(lines, y, vScale, lift = false) {
  const pos = [], uv = [], idx = [];
  for (const [width, flat] of lines) {
    const d = densify(flat), n = d.length / 2;
    const r = ribbon(d, width, y);
    for (let i = 0; i < r.positions.length; i += 3) {
      const x = r.positions[i], z = r.positions[i + 2];
      let up = 0;
      if (lift) { // direction of travel at this point, so streets passing under a bridge are not raised
        const k = Math.floor(i / 6), a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
        up = bridgeLift(x, z, d[b * 2] - d[a * 2], d[b * 2 + 1] - d[a * 2 + 1]);
      }
      r.positions[i + 1] = heightAt(x, z) + y + up;
    }
    const base = pos.length / 3;
    pos.push(...r.positions);
    for (let i = 0; i < r.uvs.length; i += 2) uv.push(r.uvs[i], r.uvs[i + 1] / vScale);
    for (const k of r.indices) idx.push(base + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return upNormals(g);
}

function flatMesh(scene, geo, mat, stream = true) {
  const m = new THREE.Mesh(geo, mat);
  m.userData.stream = stream; // cut into tiles by render/streaming.js
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  scene.add(m);
  return m;
}

/** Relief mesh: fine cells over the town, coarse ones out to the horizon. */
function groundGeometry() {
  const fine = QUALITY.terrainStep;
  const axis = [];
  for (let v = -18000; v < -4400; v += 1700) axis.push(v);
  for (let v = -4400; v < 4400; v += fine) axis.push(v);
  for (let v = 4400; v <= 18000; v += 1700) axis.push(v);
  const n = axis.length, pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = axis[i], z = axis[j];
    pos.set([x, rawHeightAt(x, z) - 0.05, z], k * 3);
    uv.set([x / 36000 + 0.5, 0.5 - z / 36000], k * 2);
    if (i < n - 1 && j < n - 1) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildTerrain(data, scene) {
  // big ground: meadow detail texture, large enough to reach the horizon fog
  const groundTex = T.ground('meadow');
  groundTex.repeat.set(1200, 1200);
  const ground = flatMesh(scene, groundGeometry(),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1, color: '#e6dfb8' }), false);
  ground.name = 'ground';
  ground.material.userData.season = 'ground'; // world/season.js tints it through the year

  // landuse areas grouped by texture
  const byKind = new Map();
  for (const [rawKind, flat, sport] of data.greens) {
    const kind = rawKind === 'pitch' && COURTS.has(sport) ? 'court' : rawKind; // hard courts vs grass fields
    if (!byKind.has(kind)) byKind.set(kind, []);
    byKind.get(kind).push(flat);
  }
  const texCache = {};
  const order = ['farm', 'industrial', 'market', 'yard', 'grass', 'orchard', 'scrub', 'park', 'plaza', 'firs', 'cemetery', 'stadium', 'track', 'infield', 'pitch', 'court', 'forest'];
  for (const kind of order) {
    if (!byKind.has(kind)) continue;
    const [texName, tint, scale] = GREEN_STYLE[kind];
    texCache[texName] ??= texName === 'plazaTiles' ? T.plazaTiles() : T.ground(texName);
    flatMesh(scene, polygonGeometry(byKind.get(kind), scale, SPORT_LIFT[kind] ?? 0.12),
      Object.assign(new THREE.MeshStandardMaterial({ map: texCache[texName], color: tint, roughness: 1, ...decal(1 + order.indexOf(kind) * 0.1) }),
        { userData: { season: SEASONLESS.has(kind) ? undefined : 'ground' } }));
  }

  // water bodies + rivers share a reflective material with scrolling ripples
  const normals = T.waterNormals();
  normals.repeat.set(1 / 40, 1 / 40);
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#27414a', roughness: 0.08, metalness: 0.1, normalMap: normals, normalScale: new THREE.Vector2(0.35, 0.35), ...decal(3),
  });
  flatMesh(scene, polygonGeometry(data.water, 1, 0.2), waterMat);
  const riverNormals = normals.clone();
  riverNormals.repeat.set(1 / 20, 1 / 40);
  const riverMat = waterMat.clone();
  riverMat.normalMap = riverNormals;
  flatMesh(scene, ribbonGeometry(data.rivers, 0.2, 1), riverMat);

  // roads
  // three tiers: main streets (primary/secondary) with full marking, secondary (tertiary) with a centre line, the rest plain;
  // streets tagged unpaved and tracks/paths are drawn as dirt
  const tier = { main: [], second: [], minor: [], dirt: [], path: [], walk: [] };
  for (const [kind, width, flat, unpaved] of data.roads) {
    if (kind === 'stairs') continue; // footbridge walks: the bridge model is their surface
    const t = kind === 'track' || unpaved ? 'dirt' : kind === 'footway' ? 'path' : MAIN.has(kind) ? 'main' : kind === 'tertiary' ? 'second' : 'minor';
    tier[t].push([width, flat]);
    // sidewalks on both sides of paved town streets: pedestrians walk on them (traffic.js pedSide)
    if (t !== 'dirt' && SIDEWALK.has(kind)) for (const side of [-1, 1]) tier.walk.push([SIDEWALK_WIDTH, offsetLine(flat, side * (width / 2 + 1.2))]);
  }
  flatMesh(scene, ribbonGeometry(tier.walk, 0.26, 8, true), new THREE.MeshStandardMaterial({ map: T.sidewalk(), roughness: 0.95, ...decal(4.2) }));
  flatMesh(scene, ribbonGeometry(tier.dirt, 0.25, 8, true), new THREE.MeshStandardMaterial({ map: T.dirt(), roughness: 1, ...decal(4) }));
  flatMesh(scene, ribbonGeometry(tier.path, 0.27, 8, true), new THREE.MeshStandardMaterial({ map: T.paving(), roughness: 0.95, ...decal(4.5) }));
  flatMesh(scene, ribbonGeometry(tier.minor, 0.3, 16, true), new THREE.MeshStandardMaterial({ map: T.asphalt(false), roughness: 0.92, ...decal(5) }));
  flatMesh(scene, ribbonGeometry(tier.second, 0.33, 16, true), new THREE.MeshStandardMaterial({ map: T.asphalt('centre'), roughness: 0.88, ...decal(5.5) }));
  flatMesh(scene, ribbonGeometry(tier.main, 0.35, 16, true), new THREE.MeshStandardMaterial({ map: T.asphalt('main'), roughness: 0.85, ...decal(6) }));
  flatMesh(scene, ribbonGeometry(data.rails.map((f) => [3.2, f]), 0.4, 4), new THREE.MeshStandardMaterial({ map: T.railTrack(), roughness: 0.8, metalness: 0.2, ...decal(7) }));
  buildBridges(scene, data.rails, ground.material);

  return {
    ground,
    update(dt) {
      normals.offset.x += dt * 0.004; normals.offset.y += dt * 0.0025;
      riverNormals.offset.y -= dt * 0.01;
    },
  };
}
