// The look of the land through the year: fresh green in spring, full green in summer, yellow-brown in autumn,
// dull brown in a snowless winter, white under snow. Materials tagged userData.season ('ground' | 'leaf' |
// 'conifer') are tinted from their original colour.
import * as THREE from 'three';

const TINT = {
  // [ground/grass, deciduous leaves]
  spring: [[1.02, 1.1, 0.92], [1.05, 1.15, 0.85]],
  summer: [[1, 1, 1], [1, 1, 1]],
  autumn: [[1.18, 0.98, 0.7], [1.55, 0.95, 0.42]],
  winter: [[0.95, 0.88, 0.74], [0.8, 0.68, 0.55]],
};
const SNOW = new THREE.Color('#eef1f5');

let snowTex = null;
/** White, slightly uneven snow: textured ground can only be whitened by swapping its map (colour multiplies). */
function snowTexture() {
  if (snowTex) return snowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(${150 + Math.random() * 40},${165 + Math.random() * 40},${190 + Math.random() * 40},${Math.random() * 0.25})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 4, 1 + Math.random() * 3);
  }
  snowTex = new THREE.CanvasTexture(c);
  snowTex.colorSpace = THREE.SRGBColorSpace;
  snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping;
  return snowTex;
}

export const seasonOf = (month) => (month <= 1 || month === 11 ? 'winter' : month <= 4 ? 'spring' : month <= 7 ? 'summer' : 'autumn');

/** 0..1 snow on the ground: falling now, or a cold winter day (it would have settled). */
export function snowCover({ kind, temp }, month) {
  if (kind === 'snow') return temp > 3 ? 0.5 : 1;
  return seasonOf(month) === 'winter' && temp < -1 ? 0.7 : 0;
}

export function createSeasons(scene) {
  let mats = null;
  const key = { v: '' };
  function collect() {
    mats = [];
    scene.traverse((o) => {
      const list = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of list) {
        if (!m.userData.season || mats.includes(m)) continue;
        m.userData.baseColor ??= m.color.clone();
        m.userData.baseMap ??= m.map;
        mats.push(m);
      }
    });
  }
  /** weather { kind, temp }, date: tints only when the season or snow actually changed. */
  function apply(weather, date = new Date()) {
    const month = date.getMonth(), season = seasonOf(month), snow = snowCover(weather, month);
    const k = `${season}|${snow}`;
    if (k === key.v) return;
    key.v = k;
    if (!mats) collect();
    for (const m of mats) {
      const role = m.userData.season, base = m.userData.baseColor;
      const [g, l] = TINT[season];
      const t = role === 'ground' ? g : role === 'leaf' ? l : [1, 1, 1];
      m.color.setRGB(base.r * t[0], base.g * t[1], base.b * t[2]);
      if (role === 'ground' && m.userData.baseMap) { // settled snow covers the grass texture
        const covered = snow >= 0.5;
        if ((m.map === snowTexture()) !== covered) { m.map = covered ? snowTexture() : m.userData.baseMap; m.needsUpdate = true; }
        if (covered) m.color.copy(SNOW).multiplyScalar(0.8 + 0.2 * snow);
      } else m.color.lerp(SNOW, snow * (role === 'ground' ? 0.85 : 0.45));
    }
  }
  return { apply, refresh: () => { mats = null; key.v = ''; } };
}
