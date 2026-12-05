// New Year in town, December to mid-January (world/season.js, role 'festive'): strings of warm lights across
// the main streets and a glowing snowflake on every street-lamp pole, as Ukrainian towns put up.
// Lights are additive points (one draw call each), dim by day and bright at night.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { softDot } from '../render/textures.js';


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

const MAIN = new Set(['primary', 'secondary', 'tertiary']), APART = 70;

/** Garlands across main streets, tied to a street lamp at one end, a post across the street at the other.
 * Not at corners, and never two within APART m of each other. lamps: lampSpots() from streetLights.js. */
export function garlandSpans(lamps) {
  const spans = [];
  for (const l of lamps) {
    if (!MAIN.has(l.kind) || l.corner) continue;
    const mx = (l.x + l.ox) / 2, mz = (l.z + l.oz) / 2;
    if (spans.some((s) => Math.hypot(s.mx - mx, s.mz - mz) < APART)) continue;
    spans.push({ ax: l.x, az: l.z, bx: l.ox, bz: l.oz, mx, mz });
  }
  return spans;
}

/** Sagging strings of warm bulbs with a thin wire, 6.5 m up at the ends. */
function garlands(scene, spans) {
  const pos = [], col = [], wire = [], c = new THREE.Color();
  const WARM = ['#ffe6a8', '#ffe6a8', '#ffc94a', '#ffe6a8', '#6fb0ff'];
  for (const { ax, az, bx, bz } of spans) {
    const ya = heightAt(ax, az) + 6.5, yb = heightAt(bx, bz) + 6.5, len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(6, Math.round(len / 0.5)), sag = 0.6 + len * 0.04;
    const pt = (t) => [ax + (bx - ax) * t, ya + (yb - ya) * t - 4 * sag * t * (1 - t), az + (bz - az) * t];
    for (let k = 0; k <= n; k++) {
      const p = pt(k / n);
      pos.push(...p);
      c.set(WARM[k % WARM.length]); col.push(c.r, c.g, c.b);
      if (k) wire.push(...pt((k - 1) / n), ...p);
    }
  }
  const bulbs = glowPoints(pos, col, softDot(), 1.6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  const wires = new THREE.LineSegments(geo, festive(new THREE.LineBasicMaterial({ color: '#2a2a2a' })));
  // the post across the street from the lamp, as grey as the lamp poles
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 6.8, 6).translate(0, 3.3, 0),
    festive(new THREE.MeshStandardMaterial({ color: '#5d6266', roughness: 0.6, metalness: 0.6 })), Math.max(1, spans.length));
  const d = new THREE.Object3D();
  spans.forEach((s, i) => { d.position.set(s.bx, heightAt(s.bx, s.bz) - 0.1, s.bz); d.updateMatrix(); posts.setMatrixAt(i, d.matrix); });
  posts.count = spans.length;
  posts.castShadow = true;
  const g = new THREE.Group();
  g.userData.lod = 2200;
  for (const o of [bulbs, wires, posts]) { o.frustumCulled = false; g.add(o); }
  scene.add(g);
  return bulbs;
}

/** lamps: street-lamp spots from streetLights.js (lampSpots). */
export function buildNewYear(scene, lamps) {
  const strings = garlands(scene, garlandSpans(lamps));
  const pos = lamps.flatMap((s) => [s.x + Math.cos(s.yaw) * 0.25, heightAt(s.x, s.z) + 5.4, s.z - Math.sin(s.yaw) * 0.25]);
  const flakes = glowPoints(pos, null, snowflake(), 4);
  flakes.material.color.set('#cfe6ff');
  flakes.frustumCulled = false;
  flakes.userData.lod = 2200; // render/streaming.js hides them when zoomed far out, like the lamps
  scene.add(flakes);
  /** night: 0 day .. 1 full night. */
  return {
    update(night) {
      flakes.material.opacity = 0.15 + 0.85 * night;
      strings.material.opacity = 0.3 + 0.7 * night;
    },
  };
}
