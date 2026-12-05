// The look of the land through the year, whatever the weather: fresh green in spring, full green in summer,
// straw-yellow in autumn, dry grey-brown grass in a snowless winter, white under snow. Materials tagged
// userData.season ('ground' | 'leaf' | 'bare' | 'conifer' | 'summer' | 'festive') are recoloured from their original colour and texture:
// a green texture can't turn brown by tinting (colour multiplies), so ground textures are repainted per season.
import * as THREE from 'three';

// ground texture repaint: mix towards luminance × tone (dry grass), and a light colour multiplier
const GROUND = {
  spring: { tone: [0.95, 1.12, 0.8], mix: 0.15, tint: [1.02, 1.06, 0.95] },
  summer: { tone: [1, 1, 1], mix: 0, tint: [1, 1, 1] },
  autumn: { tone: [1.25, 1.02, 0.55], mix: 0.6, tint: [1.02, 0.98, 0.92] },
  winter: { tone: [1.08, 0.98, 0.82], mix: 0.85, tint: [0.92, 0.9, 0.88] },
};
// deciduous leaves: [target colour, how far towards it]; winter crowns read as bare brown twigs
const LEAF = { spring: ['#9fd36a', 0.3], summer: ['#000000', 0], autumn: ['#d08a2a', 0.6], winter: ['#6b5a49', 0.75] };
const CONIFER = { spring: 1, summer: 1, autumn: 0.95, winter: 0.82 }; // needles just darken a little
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

/** One rgb pixel (0..255) repainted for the season: towards its own brightness × tone. */
export function repaint([r, g, b], { tone, mix }) {
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  return [r, g, b].map((c, i) => Math.min(255, Math.round(c + (l * tone[i] - c) * mix)));
}

const painted = new Map(); // base texture → { season → texture }
function seasonMap(baseMap, season) {
  const spec = GROUND[season];
  if (!spec.mix || !baseMap?.image?.width) return baseMap;
  const cache = painted.get(baseMap) ?? painted.set(baseMap, {}).get(baseMap);
  if (cache[season]) return cache[season];
  const src = baseMap.image, c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) [d[i], d[i + 1], d[i + 2]] = repaint([d[i], d[i + 1], d[i + 2]], spec);
  g.putImageData(img, 0, 0);
  const t = baseMap.clone();
  t.image = c;
  t.needsUpdate = true;
  return (cache[season] = t);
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
  const setMap = (m, map) => { if (m.map !== map) { m.map = map; m.needsUpdate = true; } };
  /** weather { kind, temp }, date: recolours only when the season or snow actually changed. */
  function apply(weather, date = new Date()) {
    const month = date.getMonth(), season = seasonOf(month), snow = snowCover(weather, month);
    const festive = month === 11 || (month === 0 && date.getDate() <= 19); // New Year decorations
    const k = `${season}|${snow}|${month >= 4 && month <= 8}|${festive}`;
    if (k === key.v) return;
    key.v = k;
    if (!mats) collect();
    for (const m of mats) {
      const role = m.userData.season, base = m.userData.baseColor;
      if (role === 'ground') {
        const t = GROUND[season].tint;
        m.color.setRGB(base.r * t[0], base.g * t[1], base.b * t[2]);
        if (m.userData.baseMap) {
          const covered = snow >= 0.5; // settled snow hides the grass texture
          setMap(m, covered ? snowTexture() : seasonMap(m.userData.baseMap, season));
          if (covered) m.color.copy(SNOW).multiplyScalar(0.8 + 0.2 * snow);
          else m.color.lerp(SNOW, snow * 0.85);
        } else m.color.lerp(SNOW, snow * 0.85);
      } else if (role === 'summer') {
        m.visible = month >= 4 && month <= 8; // café terraces and beach furniture: May to September
      } else if (role === 'festive') {
        m.visible = festive;
      } else if (role === 'bare') {
        m.visible = season === 'winter';
        m.color.copy(base).lerp(SNOW, snow * 0.3);
      } else if (role === 'leaf') {
        m.visible = season !== 'winter'; // deciduous trees stand bare: their limbs ('bare') show instead
        const [to, f] = LEAF[season];
        m.color.copy(base).lerp(new THREE.Color(to), f).lerp(SNOW, snow * 0.45);
      } else {
        m.color.copy(base).multiplyScalar(CONIFER[season]).lerp(SNOW, snow * 0.45);
      }
    }
  }
  return { apply, refresh: () => { mats = null; key.v = ''; } };
}
