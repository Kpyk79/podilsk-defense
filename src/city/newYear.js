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

const MAIN = new Set(['primary', 'secondary', 'tertiary']), SPAN_EVERY = 45, MAX_SPANS = 160;

/** Light strings across main streets: every SPAN_EVERY m where there are houses, kerb to kerb + pavement. */
export function garlandSpans(roads, hasHouses, max = MAX_SPANS) {
  const spans = [];
  for (const [kind, width, flat] of roads) {
    if (!MAIN.has(kind)) continue;
    let carry = SPAN_EVERY / 2;
    for (let i = 2; i < flat.length; i += 2) {
      const x0 = flat[i - 2], z0 = flat[i - 1], dx = flat[i] - x0, dz = flat[i + 1] - z0, len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const ux = dx / len, uz = dz / len, half = width / 2 + 1.5;
      for (let s = carry; s < len; s += SPAN_EVERY) {
        const x = x0 + ux * s, z = z0 + uz * s;
        if (hasHouses(x, z)) spans.push({ ax: x + uz * half, az: z - ux * half, bx: x - uz * half, bz: z + ux * half });
      }
      carry = SPAN_EVERY - ((len - carry) % SPAN_EVERY);
    }
  }
  if (spans.length <= max) return spans;
  const step = spans.length / max; // thin out evenly, as the lamps do
  return Array.from({ length: max }, (_, i) => spans[Math.floor(i * step)]);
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
  const g = new THREE.Group();
  g.userData.lod = 2200;
  for (const o of [bulbs, wires]) { o.frustumCulled = false; g.add(o); }
  scene.add(g);
  return bulbs;
}

/** lamps: street-lamp spots [{ x, z, yaw }] from streetLights.js; roads, hasHouses(x, z) for the street garlands. */
export function buildNewYear(scene, lamps, roads, hasHouses) {
  const strings = garlands(scene, garlandSpans(roads, hasHouses));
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
