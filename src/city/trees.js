// Instanced trees: forests, parks and gardens around private houses.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pointInPolygon, polygonArea, bbox, mulberry32 } from '../lib/geo.js';
import { QUALITY } from '../quality.js';
import { heightAt } from '../world/height.js';
import { roadDepth } from './roadClear.js';
import { tileKey } from '../render/streaming.js';

const DENSITY = { firs: 1 / 34, treerow: 1 / 28, forest: 1 / 45, park: 1 / 55, cemetery: 1 / 90, orchard: 1 / 70, scrub: 1 / 200 };
const SPORT = new Set(['pitch', 'court', 'stadium', 'track']); // town trees keep off playing fields
const TOWN = new Set(['park', 'cemetery', 'treerow', 'firs']); // in-town greens always get full density, outside the shared budget

/** Bare winter crown: a leader and splayed limbs with a twig each, sized like the leafy crown. */
function branchesGeometry() {
  const rnd = mulberry32(21), up = new THREE.Vector3(0, 1, 0), parts = [];
  const limb = (from, dir, len, r) => {
    parts.push(new THREE.CylinderGeometry(r * 0.35, r, len, 4, 1, true).translate(0, len / 2, 0)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize())).translate(from.x, from.y, from.z));
    return from.clone().addScaledVector(dir.clone().normalize(), len);
  };
  limb(new THREE.Vector3(0, 2.8, 0), up, 4, 0.16);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + rnd() * 0.5, tilt = 0.6 + rnd() * 0.5;
    const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const start = new THREE.Vector3(0, 2.6 + rnd() * 1.6, 0);
    const len = 2.2 + rnd() * 1.2;
    const mid = start.clone().addScaledVector(dir, len * 0.55);
    limb(start, dir, len, 0.1);
    if (!QUALITY.lite) for (const s of [-1, 1]) limb(mid, dir.clone().add(new THREE.Vector3(-dir.z * s, 0.7, dir.x * s)), 1 + rnd() * 0.8, 0.05);
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

/** avoid(x, z): spots kept free (garden beds, parking lots, playgrounds). */
export function buildTrees(data, city, scene, { avoid = () => false } = {}) {
  const rnd = mulberry32(7);
  // gardens: fruit trees around private houses and a few around blocks; these are what the
  // player sees in town, so they are always kept and the forests share the remaining budget
  const onRoad = roadDepth(data.roads, () => true);
  const gardens = [];
  // ~3 trees per house wanted; gardens may use up to 75% of the device budget
  const perHouse = Math.min(3, (QUALITY.trees * 0.75) / Math.max(1, city.buildings.length));
  for (const b of city.buildings) {
    const want = b.isApt ? perHouse * 0.4 : perHouse;
    const count = Math.floor(want) + (rnd() < want % 1 ? 1 : 0);
    for (let k = 0; k < count; k++) {
      const a = rnd() * Math.PI * 2, r = b.radius + 3 + rnd() * 10;
      const x = b.cx + Math.cos(a) * r, z = b.cz + Math.sin(a) * r;
      if (onRoad(x, z) > -1.5 || avoid(x, z) || city.near(x, z, 3).some((o) => pointInPolygon(x, z, o.flat))) continue;
      gardens.push([x, z, 0.8 + rnd() * 0.6, false]);
    }
  }

  // town greens first, then forests etc. scaled down to the rest of the budget (forests alone want ~10^5 trees)
  const areas = data.greens.filter(([k]) => DENSITY[k]).map(([kind, flat]) => [kind, flat, polygonArea(flat) * DENSITY[kind]]);
  const town = areas.filter(([k]) => TOWN.has(k));
  const townTrees = town.reduce((s, a) => s + a[2], 0);
  const wanted = areas.reduce((s, a) => s + (TOWN.has(a[0]) ? 0 : a[2]), 0);
  const scale = Math.min(1, Math.max(0, QUALITY.trees - gardens.length - townTrees) / Math.max(1, wanted));
  const sports = data.greens.filter(([k]) => SPORT.has(k)).map(([, f]) => f);
  const onSport = (x, z) => sports.some((f) => pointInPolygon(x, z, f));
  const spots = []; // [x, z, scale, conifer]
  for (const [kind, flat, want] of areas) {
    const inTown = TOWN.has(kind);
    const n = Math.round(want * (inTown ? 1 : scale));
    const bb = bbox(flat);
    for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) {
      const x = bb.minX + rnd() * (bb.maxX - bb.minX), z = bb.minZ + rnd() * (bb.maxZ - bb.minZ);
      if (!pointInPolygon(x, z, flat)) continue;
      // keep alleys and roads clear, and no trees inside buildings
      if (inTown && (onRoad(x, z) > -2 || avoid(x, z) || onSport(x, z) || city.near(x, z, 4).some((o) => pointInPolygon(x, z, o.flat)))) continue;
      spots.push([x, z, 1 + rnd() * 0.7, kind === 'firs' || (kind === 'forest' && rnd() < 0.45)]);
      i++;
    }
  }
  const chosen = [...gardens, ...spots];
  const broad = chosen.filter((s) => !s[3]), conif = chosen.filter((s) => s[3]);

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 3, 5).translate(0, 1.5, 0);
  const broadGeo = new THREE.IcosahedronGeometry(2.6, QUALITY.treeDetail).scale(1, 0.9, 1).translate(0, 4.6, 0);
  const conifGeo = new THREE.ConeGeometry(2.2, 8, 7).translate(0, 6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3826', roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true });

  const greens = ['#4f6b2a', '#5d7a30', '#3f5a24', '#6b7f35', '#55702c', '#7a8a3a'];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // trunk and crown must share each tree's random rotation/scale, so draw them up front
  const all = [...broad, ...conif];
  const seedState = all.map(() => [rnd(), rnd(), rnd()]);
  // one instanced mesh per streaming tile, so trees off screen or far away cost nothing
  const place = (geo, mat, list, offset, tint) => {
    const groups = new Map();
    list.forEach((t, i) => {
      const key = tileKey(t[0], t[1]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    });
    for (const [key, ids] of groups) {
      const mesh = new THREE.InstancedMesh(geo, mat, ids.length);
      ids.forEach((i, j) => {
        const [x, z, sc] = list[i];
        const [r0, r1, r2] = seedState[offset + i];
        dummy.position.set(x, heightAt(x, z) - 0.2, z);
        dummy.rotation.y = r0 * Math.PI * 2;
        dummy.scale.set(sc * (0.85 + r1 * 0.3), sc, sc * (0.85 + r2 * 0.3));
        dummy.updateMatrix();
        mesh.setMatrixAt(j, dummy.matrix);
        if (tint) mesh.setColorAt(j, color.set(tint(i)));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.userData.tile = key;
      scene.add(mesh);
    }
  };
  place(trunkGeo, trunkMat, all, 0);
  place(broadGeo, leafMat, broad, 0, (i) => greens[i % greens.length]);
  leafMat.userData.season = 'leaf'; // world/season.js: autumn colours, hidden in winter
  // bare limbs, shown instead of the crowns in winter (world/season.js)
  place(branchesGeometry(), Object.assign(trunkMat.clone(), { visible: false, userData: { season: 'bare' } }), broad, 0);
  const needleMat = Object.assign(leafMat.clone(), { userData: { season: 'conifer' } });
  place(conifGeo, needleMat, conif, broad.length, (i) => ['#2f4a26', '#36522a', '#2a4222'][i % 3]);
  return chosen.length;
}
