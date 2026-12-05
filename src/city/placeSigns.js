// Shop fronts for the places marked on the map (OSM shops, banks, pharmacies, cafés, schools…): a sign board in
// the place's colour with its icon and name, on the building wall that faces the nearest street. Signs glow at
// night (environment.js lights every material with an emissiveMap) and drop when the building collapses.
import * as THREE from 'three';
import { pointInPolygon } from '../lib/geo.js';
import { PLACE_STYLE } from './mapLabels.js';

const SKIP = new Set(['memorial', 'church', 'fire', 'station']); // these have models of their own
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji"';

function signTextures(kind, name) {
  const [icon, color] = PLACE_STYLE[kind] ?? PLACE_STYLE.other;
  const W = 512, H = 96;
  const make = (glow) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = glow ? '#000' : color; g.fillRect(0, 0, W, H);
    if (!glow) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, 0, W, 8); }
    g.textBaseline = 'middle';
    g.font = `52px ${EMOJI}`;
    g.fillStyle = '#fff';
    g.fillText(icon, 18, H / 2 + 2);
    g.font = 'bold 44px system-ui,sans-serif';
    let size = 44;
    while (g.measureText(name).width > W - 110 && size > 22) g.font = `bold ${(size -= 2)}px system-ui,sans-serif`;
    g.fillStyle = glow ? '#fff2d8' : '#fff';
    g.fillText(name, 92, H / 2 + 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: make(false), emissive: make(true) };
}

/** The wall of building b facing the closest road point: [ax, az, bx, bz] with its outward normal. */
function frontWall(b, roads) {
  let best = null;
  const f = b.flat;
  for (let i = 0; i < f.length; i += 2) {
    const j = (i + 2) % f.length;
    const ax = f[i], az = f[i + 1], bx = f[j], bz = f[j + 1], len = Math.hypot(bx - ax, bz - az);
    if (len < 4) continue;
    let nx = (bz - az) / len, nz = -(bx - ax) / len; // pick the normal that points out of the footprint
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (pointInPolygon(mx + nx, mz + nz, f)) { nx = -nx; nz = -nz; }
    const d = roads(mx + nx * 3, mz + nz * 3);
    const score = d - len * 0.3; // near a street, and long enough for a sign
    if (!best || score < best.score) best = { score, ax, az, bx, bz, len, nx, nz };
  }
  return best;
}

export function buildPlaceSigns(scene, places, city, roads) {
  // distance to the nearest drivable street centre line, from a coarse list of road points
  const pts = [];
  for (const [kind, , flat] of roads) if (kind !== 'footway' && kind !== 'stairs') for (let i = 0; i < flat.length; i += 2) pts.push(flat[i], flat[i + 1]);
  const roadDist = (x, z) => {
    let d = Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      const dx = pts[i] - x, dz = pts[i + 1] - z;
      if (Math.abs(dx) < d && Math.abs(dz) < d) d = Math.min(d, Math.hypot(dx, dz));
    }
    return d;
  };
  let count = 0;
  for (const [kind, name, x, z] of places) {
    if (SKIP.has(kind)) continue;
    const b = city.near(x, z, 25).filter((o) => !o.stall && (!o.onRedraw || o.signs)) // kiosks: the market keeps just its map label
      .sort((p, q) => (pointInPolygon(x, z, q.flat) - pointInPolygon(x, z, p.flat)) || Math.hypot(p.cx - x, p.cz - z) - Math.hypot(q.cx - x, q.cz - z))[0];
    if (!b) continue;
    const wall = frontWall(b, roadDist);
    if (!wall) continue;
    const w = Math.min(wall.len * 0.8, 9), h = w / 5.3;
    const { map, emissive } = signTextures(kind, name);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.5 }));
    const stacked = (b.signs = (b.signs ?? 0) + 1) - 1; // several shops in one building: one sign above the other
    const y = b.base + Math.min(b.h - 0.6, 3.6 + stacked * (h + 0.3));
    sign.position.set((wall.ax + wall.bx) / 2 + wall.nx * 0.15, y, (wall.az + wall.bz) / 2 + wall.nz * 0.15);
    sign.rotation.y = Math.atan2(wall.nx, wall.nz);
    scene.add(sign);
    const prev = b.onRedraw;
    b.onRedraw = (char, squash) => { prev?.(char, squash); sign.visible = squash > 0.9; };
    count++;
  }
  return count;
}
