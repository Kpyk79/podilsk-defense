// Street lamps along town roads: poles by day, warm lamps and pools of light on the road at night.
// No real light sources (thousands would be too slow): glowing heads + additive ground decals.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { QUALITY } from '../quality.js';
import { softDot } from '../render/textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const LIT = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street']);
const SPACING = 38;

/** Lamp spots: every SPACING m along lit roads, alternating sides, only where there are houses. */
export function lampSpots(roads, hasHouses, max) {
  const spots = [];
  for (const [kind, width, flat] of roads) {
    if (!LIT.has(kind)) continue;
    let carry = SPACING / 2, side = 1;
    for (let i = 2; i < flat.length; i += 2) {
      const x0 = flat[i - 2], z0 = flat[i - 1], dx = flat[i] - x0, dz = flat[i + 1] - z0;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const ux = dx / len, uz = dz / len;
      for (let s = carry; s < len; s += SPACING) {
        const off = (width / 2 + 1.2) * side;
        const x = x0 + ux * s - uz * off, z = z0 + uz * s + ux * off;
        // kind, the point across the street and whether a corner is near: for the New Year garlands (newYear.js)
        if (hasHouses(x, z)) spots.push({ x, z, yaw: Math.atan2(uz * side, -ux * side), kind, ox: x + uz * off * 2, oz: z - ux * off * 2, corner: s < 15 || len - s < 15 });
        side = -side;
      }
      carry = SPACING - ((len - carry) % SPACING);
    }
  }
  // thin out evenly if over budget
  if (spots.length <= max) return spots;
  const step = spots.length / max;
  return Array.from({ length: max }, (_, i) => spots[Math.floor(i * step)]);
}

export function createStreetLights({ scene, roads, city }) {
  const max = QUALITY.lamps;
  const spots = lampSpots(roads, (x, z) => city.near(x, z, 45).length >= 2, max);
  const n = spots.length;

  const poleGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.07, 0.1, 7, 6).translate(0, 3.5, 0),
    new THREE.CylinderGeometry(0.04, 0.04, 1.6, 5).rotateZ(Math.PI / 2).translate(0.8, 6.9, 0),
  ]);
  const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: '#5d6266', roughness: 0.6, metalness: 0.6 }), n);
  const headMat = new THREE.MeshBasicMaterial({ color: '#4a4740' });
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.12, 0.25).translate(1.55, 6.84, 0), headMat, n);
  const poolMat = new THREE.MeshBasicMaterial({ map: softDot(), color: '#ffc77a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8 });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2).translate(1.5, 0.45, 0), poolMat, n);
  // a soft halo around each lamp head, seen from afar (points: one draw call, nothing to update)
  const haloPos = new Float32Array(n * 3);
  spots.forEach((sp, i) => haloPos.set([sp.x + Math.cos(sp.yaw) * 1.55, heightAt(sp.x, sp.z) + 6.7, sp.z - Math.sin(sp.yaw) * 1.55], i * 3));
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPos, 3));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({ map: softDot(), color: '#ffd59a', size: 7, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));

  const dummy = new THREE.Object3D();
  spots.forEach((s, i) => {
    dummy.position.set(s.x, heightAt(s.x, s.z) - 0.1, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    heads.setMatrixAt(i, dummy.matrix);
    pools.setMatrixAt(i, dummy.matrix);
  });
  const lampGroup = new THREE.Group();
  lampGroup.userData.lod = 2200; // render/streaming.js hides them when zoomed far out
  for (const m of [poles, heads, pools, halos]) { m.frustumCulled = false; lampGroup.add(m); }
  scene.add(lampGroup);
  poles.castShadow = true;
  pools.renderOrder = 4;

  /** night: 0 day .. 1 full night. */
  function update(night) {
    const on = night > 0.05;
    heads.material.color.set(on ? '#fff0c8' : '#4a4740');
    poolMat.opacity = 0.55 * night;
    halos.material.opacity = 0.85 * night;
    pools.visible = halos.visible = on;
  }

  return { update, count: n, spots };
}
