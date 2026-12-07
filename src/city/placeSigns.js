// Shop fronts: the places marked on the map (OSM shops, banks, pharmacies, cafés, schools…) plus the usual
// small-town shops on the ground floors of blocks of flats along the main streets. Each sign is a backlit box
// (a lightbox, as on Ukrainian high streets) in the chain's colours or a plain shop-board colour, on the wall
// facing the street; pharmacies also hang a green cross out from the wall, cafés set out a summer terrace.
// Signs glow at night (environment.js lights every material with an emissiveMap) and go with the building.
import * as THREE from 'three';
import { DETAIL_NEAR } from '../render/streaming.js';
import { pointInPolygon, mulberry32 } from '../lib/geo.js';
import { buildTerraces } from './terraces.js';

const SKIP = new Set(['memorial', 'church', 'fire', 'station']); // these have models of their own
// [name pattern, board, letters]: national chains people know by their colours
const BRANDS = [
  [/АТБ/i, '#c8102e', '#ffffff'], [/нова пошта/i, '#da291c', '#ffffff'], [/укрпошта/i, '#ffcd00', '#173f8a'],
  [/приват/i, '#5d9e2f', '#ffffff'], [/ощад/i, '#00704a', '#ffffff'], [/raiff|райф/i, '#fee600', '#111111'],
  [/\beva\b|\bєва\b|\bева\b/i, '#e4007c', '#ffffff'], [/сільпо/i, '#ff6a00', '#ffffff'], [/копійка/i, '#e30613', '#ffffff'],
  [/okko|окко/i, '#00843d', '#ffffff'], [/wog/i, '#00703c', '#ffffff'], [/київстар/i, '#0a3ca0', '#ffd200'],
  [/vodafone|водафон/i, '#e60000', '#ffffff'], [/lifecell|лайфсел/i, '#ffd400', '#1c2b5a'],
  [/аптек/i, '#ffffff', '#11883f'], // pharmacies: the green cross, whatever OSM calls them
];
const KIND = {
  pharmacy: ['#ffffff', '#11883f'], bank: ['#1f3f7a', '#ffffff'], food: ['#3b2418', '#f3d9a4'], post: ['#ffcd00', '#173f8a'],
  health: ['#ffffff', '#c62828'], school: ['#f4efe2', '#2f3a48'], kindergarten: ['#fff3d6', '#d0502b'], office: ['#e9edf2', '#2b3a4f'],
  hotel: ['#2a2238', '#f0d48a'], fuel: ['#1d1d1d', '#ffcc00'], police: ['#1e3f8f', '#ffffff'],
};
const SHOP_BOARDS = [['#1f7a3a', '#ffffff'], ['#b01e23', '#ffffff'], ['#0d4f8b', '#ffffff'], ['#f2c230', '#2a1d10'], ['#ffffff', '#c0161f'], ['#2d2d2d', '#ffd54a'], ['#6a2c8c', '#ffffff']];
// ground-floor shops of a Ukrainian district town: [kind, sign, weight]
const STREET_SHOPS = [
  ['shop', 'Продукти', 6], ['pharmacy', 'Аптека', 3], ['food', 'Кава', 3], ['shop', 'Квіти', 2], ['shop', 'Перукарня', 2],
  ['post', 'Нова пошта', 2], ['shop', 'Секонд-хенд', 2], ['shop', 'Мобільний зв’язок', 1], ['shop', 'Зоотовари', 1],
  ['shop', 'Господарчі товари', 1], ['shop', 'Ремонт взуття', 1], ['food', 'Піцерія', 1], ['shop', 'Оптика', 1],
  ['shop', 'Ломбард', 1], ['shop', 'Дитячий одяг', 1], ['shop', 'М’ясо', 1], ['shop', 'Хліб', 1], ['food', 'Шаурма', 1],
];
const MAIN = new Set(['primary', 'secondary', 'tertiary']);
const MAX_STREET = 70;

// long official names don't fit a shop board: a district police office is just «Поліція» on the street
const SHORT = { police: 'Поліція', health: 'Лікарня', school: 'Школа', kindergarten: 'Дитсадок', hotel: 'Готель', post: 'Пошта', pharmacy: 'Аптека', food: 'Кафе', office: 'Офіс', bank: 'Банк', fuel: 'АЗС' };
export function shortName(kind, name) {
  const n = name.replace(/["«»„“”]/g, '').trim();
  if (n.length <= 16) return n;
  if (SHORT[kind]) return SHORT[kind];
  return n.split(/\s+/).reduce((out, w) => (out.length + w.length < 16 ? `${out} ${w}`.trim() : out), '') || n.slice(0, 16);
}

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function colours(kind, name) {
  for (const [re, bg, fg] of BRANDS) if (re.test(name)) return [bg, fg];
  return KIND[kind] ?? SHOP_BOARDS[hash(name) % SHOP_BOARDS.length];
}

const texCache = new Map();
/** Lightbox face: board with a lighter top, thin inner frame, the name in bold capitals (a green cross for pharmacies). */
function faceTexture(bg, fg, text, cross) {
  const key = `${bg}|${fg}|${text}|${cross}`;
  if (texCache.has(key)) return texCache.get(key);
  const W = 512, H = 128, c = document.createElement('canvas'); // 4:1, the board's shape
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const sheen = g.createLinearGradient(0, 0, 0, H);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = sheen; g.fillRect(0, 0, W, H);
  g.strokeStyle = fg; g.globalAlpha = 0.35; g.lineWidth = 3; g.strokeRect(8, 8, W - 16, H - 16); g.globalAlpha = 1;
  let x0 = 0;
  if (cross) { // the pharmacy cross
    g.fillStyle = fg;
    g.fillRect(44, 24, 26, 80); g.fillRect(17, 51, 80, 26);
    x0 = 100;
  }
  const label = text.toUpperCase();
  let size = 92;
  g.font = `800 ${size}px "Arial Narrow","Roboto Condensed",system-ui,sans-serif`;
  while (g.measureText(label).width > W - 40 - x0 && size > 30) g.font = `800 ${(size -= 2)}px "Arial Narrow","Roboto Condensed",system-ui,sans-serif`;
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, x0 + (W - x0) / 2, H / 2 + 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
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
    if (!best || score < best.score) best = { score, d, ax, az, bx, bz, len, nx, nz };
  }
  return best;
}

/** Distance to the nearest centre line of the given roads, from their points. */
function distanceTo(roads, keep) {
  const pts = [];
  for (const [kind, , flat] of roads) if (keep(kind)) for (let i = 0; i < flat.length; i += 2) pts.push(flat[i], flat[i + 1]);
  return (x, z) => {
    let d = Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      const dx = pts[i] - x, dz = pts[i + 1] - z;
      if (Math.abs(dx) < d && Math.abs(dz) < d) d = Math.min(d, Math.hypot(dx, dz));
    }
    return d;
  };
}

const sideMats = new Map();
function addSign(scene, b, wall, kind, name) {
  const [bg, fg] = colours(kind, name);
  const pharmacy = kind === 'pharmacy' || /аптек/i.test(name);
  // big enough to read on a phone from the closest the camera comes (~60 m)
  // big enough to read on a phone from the closest the camera comes (~60 m), but not over the windows:
  // on a block of flats it sits on the band between the ground and first floors, on a low building it stands
  // on the roof edge in front of the eaves, the way small shops put them up
  const top = b.wallH ?? b.h, low = top < 6;
  const h = Math.min(Math.min(wall.len * 0.95, Math.max(4.5, Math.min(wall.len * 0.85, 11))) / 4, low ? 1.5 : 2), w = h * 4, D = 0.25;
  const group = new THREE.Group();
  if (!sideMats.has(bg)) sideMats.set(bg, new THREE.MeshStandardMaterial({ color: new THREE.Color(bg).multiplyScalar(0.55), roughness: 0.6, metalness: 0.3 }));
  group.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, D).translate(0, 0, D / 2), sideMats.get(bg)));
  const tex = faceTexture(bg, fg, shortName(kind, name), pharmacy);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, 0, D + 0.01),
    new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.35 }));
  group.add(face);
  const stacked = (b.signs = (b.signs ?? 0) + 1) - 1; // several shops in one building: one sign above the other
  const y = b.base + (low ? top + h / 2 - 0.25 + stacked * (h + 0.2) : Math.min(top - h / 2 - 0.3, 3.3 + stacked * (h + 0.3)));
  const mx = (wall.ax + wall.bx) / 2, mz = (wall.az + wall.bz) / 2, out = low ? 0.6 : 0.05; // past the eaves
  group.position.set(mx + wall.nx * out, y, mz + wall.nz * out);
  group.rotation.y = Math.atan2(wall.nx, wall.nz);
  if (pharmacy) { // the green cross on a bracket, side-on to the street, lit both ways
    const ct = faceTexture('#11883f', '#ffffff', '', true);
    const m = new THREE.MeshStandardMaterial({ map: ct, emissiveMap: ct, emissive: '#ffffff', emissiveIntensity: 0.35, side: THREE.DoubleSide });
    const blade = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), m);
    blade.material.map.repeat.set(128 / 512, 1); // just the cross from the face texture
    blade.position.set(-w / 2 - 0.8, 0, 0.75);
    blade.rotation.y = Math.PI / 2;
    group.add(blade);
  }
  group.userData.near = DETAIL_NEAR; // render/streaming.js shows it only up close
  scene.add(group);
  const prev = b.onRedraw;
  b.onRedraw = (char, squash) => { prev?.(char, squash); group.userData.gone = squash <= 0.9; group.visible = !group.userData.gone; };
  return { mx, mz, nx: wall.nx, nz: wall.nz, len: wall.len, d: wall.d, base: b.base };
}

export function buildPlaceSigns(scene, places, city, roads) {
  const roadDist = distanceTo(roads, (k) => k !== 'footway' && k !== 'stairs' && k !== 'track');
  const mainDist = distanceTo(roads, (k) => MAIN.has(k));
  const cafes = [];
  let count = 0;
  const host = (x, z) => city.near(x, z, 25).filter((o) => !o.stall && (!o.onRedraw || o.signs)) // kiosks: the market keeps just its map label
    .sort((p, q) => (pointInPolygon(x, z, q.flat) - pointInPolygon(x, z, p.flat)) || Math.hypot(p.cx - x, p.cz - z) - Math.hypot(q.cx - x, q.cz - z))[0];
  for (const [kind, name, x, z] of places) {
    if (SKIP.has(kind)) continue;
    const b = host(x, z);
    const wall = b && frontWall(b, roadDist);
    if (!wall) continue;
    const s = addSign(scene, b, wall, kind, name);
    if (kind === 'food') cafes.push(s);
    count++;
  }

  // ground-floor shops along the main streets, where OSM has none
  const rnd = mulberry32(2024);
  const total = STREET_SHOPS.reduce((s, x) => s + x[2], 0);
  const pick = () => { let r = rnd() * total; for (const s of STREET_SHOPS) if ((r -= s[2]) < 0) return s; return STREET_SHOPS[0]; };
  const taken = places.map(([, , x, z]) => [x, z]);
  let street = 0;
  for (const b of city.buildings) {
    if (street >= MAX_STREET) break;
    if (!b.isApt || b.stall || b.signs || !b.ranges.length || b.h > 30 || b.h < 6) continue;
    const wall = frontWall(b, mainDist);
    if (!wall || wall.d > 24 || wall.len < 6 || rnd() > 0.45) continue;
    if (taken.some(([x, z]) => Math.abs(x - b.cx) < 35 && Math.abs(z - b.cz) < 35)) continue;
    const [kind, name] = pick();
    const s = addSign(scene, b, wall, kind, name);
    s.d = roadDist(s.mx + s.nx * 3, s.mz + s.nz * 3);
    if (kind === 'food') cafes.push(s);
    taken.push([b.cx, b.cz]);
    street++;
  }
  buildTerraces(scene, cafes);
  return count + street;
}
