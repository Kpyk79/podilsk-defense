// New Year in town, December to mid-January (world/season.js, role 'festive'): a big fir on the station square
// hung with coloured lights and a gold star, and a glowing snowflake on every street-lamp pole, as Ukrainian
// towns put up. Lights are additive points (one draw call each), dim by day and bright at night.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from '../world/height.js';
import { softDot } from '../render/textures.js';

const TREE = [-107 + 0.912 * 17, -32 - 0.41 * 17]; // station square, between the facade and the fountain
const TIERS = [[5.2, 4.2, 2], [4.3, 3.8, 5], [3.4, 3.4, 7.8], [2.5, 3, 10.3], [1.6, 2.6, 12.5]]; // radius, height, base y
const BULBS = ['#fff2c8', '#ff4040', '#3d8bff', '#ffd23a', '#fff2c8', '#47e07a'];

const festive = (mat) => { mat.userData.season = 'festive'; return mat; };

function snowflake() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);
  g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.lineCap = 'round';
  g.shadowColor = '#9fd0ff'; g.shadowBlur = 6;
  for (let k = 0; k < 6; k++) {
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26);
    for (const y of [-12, -19]) { g.moveTo(0, y); g.lineTo(-6, y - 6); g.moveTo(0, y); g.lineTo(6, y - 6); }
    g.stroke(); g.rotate(Math.PI / 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const glowPoints = (pos, colors, map, size) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(geo, festive(new THREE.PointsMaterial({
    map, size, vertexColors: !!colors, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false,
  })));
};

function tree(scene) {
  const [x, z] = TREE, y0 = heightAt(x, z);
  const needles = festive(new THREE.MeshStandardMaterial({ color: '#1f4a2a', roughness: 0.9 }));
  const fir = new THREE.Mesh(mergeGeometries([
    new THREE.CylinderGeometry(0.35, 0.45, 2.4, 8).translate(0, 1.2, 0),
    ...TIERS.map(([r, h, y]) => new THREE.ConeGeometry(r, h, 12).translate(0, y + h / 2, 0)),
  ]), needles);
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5, r = i % 2 ? 0.45 : 1.05;
    star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
  }
  const starGeo = new THREE.ShapeGeometry(star);
  const gold = festive(new THREE.MeshStandardMaterial({ color: '#ffcf40', emissive: '#ffb000', emissiveIntensity: 0.8, side: THREE.DoubleSide }));
  const stars = new THREE.Mesh(mergeGeometries([starGeo.clone(), starGeo.rotateY(Math.PI / 2)]).translate(0, 16.2, 0), gold);
  // bulbs in a spiral over each tier, a little off the needles
  const pos = [], col = [], c = new THREE.Color();
  TIERS.forEach(([r, h, y], t) => {
    const n = Math.round(r * 14);
    for (let i = 0; i < n; i++) {
      const f = i / n, a = f * Math.PI * 6 + t, rr = r * (1 - f * 0.85) + 0.15;
      pos.push(Math.cos(a) * rr, y + f * h * 0.85 + 0.2, Math.sin(a) * rr);
      c.set(BULBS[(i + t) % BULBS.length]); col.push(c.r, c.g, c.b);
    }
  });
  const bulbs = glowPoints(pos, col, softDot(), 1.1);
  const g = new THREE.Group();
  g.position.set(x, y0, z);
  fir.castShadow = true;
  g.add(fir, stars, bulbs);
  scene.add(g);
  return bulbs;
}

/** lamps: street-lamp spots [{ x, z, yaw }] from streetLights.js. */
export function buildNewYear(scene, lamps) {
  const bulbs = tree(scene);
  const pos = lamps.flatMap((s) => [s.x + Math.cos(s.yaw) * 0.25, heightAt(s.x, s.z) + 5.4, s.z - Math.sin(s.yaw) * 0.25]);
  const flakes = glowPoints(pos, null, snowflake(), 4);
  flakes.material.color.set('#cfe6ff');
  flakes.frustumCulled = false;
  flakes.userData.lod = 2200; // render/streaming.js hides them when zoomed far out, like the lamps
  scene.add(flakes);
  /** night: 0 day .. 1 full night. */
  return {
    update(night) {
      bulbs.material.opacity = 0.4 + 0.6 * night;
      flakes.material.opacity = 0.15 + 0.85 * night;
    },
  };
}
