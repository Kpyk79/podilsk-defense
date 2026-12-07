// Billboards along the main streets with made-up local ads. The ads glow at night (emissiveMap: environment.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pointInPolygon } from '../lib/geo.js';
import { heightAt } from '../world/height.js';
import { DETAIL_NEAR } from '../render/streaming.js';

const MAIN = new Set(['primary', 'secondary']);
const EVERY = 380, MAX = 40;
// [background, accent, headline, small print] — fictional local businesses and public notices
const ADS = [
  ['#1f6fd0', '#f5d10a', 'Купуй українське!', 'Підтримай своїх виробників'],
  ['#c0392b', '#ffffff', 'Хліб «Подільський»', 'Свіжий щодня з 6:00'],
  ['#2e7d4f', '#f2e6c8', 'Кава «Ранок»', 'Друга чашка −50%'],
  ['#222831', '#f2c41a', 'Будмаркет «Дім»', 'Все для ремонту'],
  ['#6a3fb0', '#ffffff', 'Мобільний 5G', 'Швидко скрізь'],
  ['#e8e2d2', '#1f6fd0', 'Донать на ЗСУ', 'Разом до перемоги'],
  ['#0f4c75', '#ffd166', 'Укриття поруч', 'Під час тривоги — в укриття'],
  ['#f28c28', '#1d1d1d', 'Піца «Бірзула»', 'Доставка за 30 хв'],
];

function adTextures([bg, accent, title, small]) {
  const make = (glow) => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = glow ? '#3a3a3a' : bg; g.fillRect(0, 0, 512, 256);
    g.fillStyle = glow ? '#888' : accent; g.fillRect(0, 200, 512, 56);
    g.beginPath(); g.arc(440, 80, 50, 0, Math.PI * 2); g.fill();
    g.textBaseline = 'middle';
    g.font = 'bold 50px system-ui,sans-serif';
    let size = 50;
    while (g.measureText(title).width > 360 && size > 26) g.font = `bold ${(size -= 2)}px system-ui,sans-serif`;
    g.fillStyle = glow ? '#fff' : (bg === '#e8e2d2' ? '#1d1d1d' : '#ffffff');
    g.fillText(title, 28, 100);
    g.font = '30px system-ui,sans-serif';
    g.fillStyle = glow ? '#ccc' : bg;
    g.fillText(small, 28, 228);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: make(false), emissive: make(true) };
}

/** Spots every EVERY metres along main streets, beside the road and clear of buildings: [x, z, yaw]. */
export function billboardSpots(roads, blocked) {
  const spots = [];
  let carry = EVERY / 2, side = 1;
  for (const [kind, width, flat] of roads) {
    if (!MAIN.has(kind)) continue;
    for (let i = 2; i < flat.length && spots.length < MAX; i += 2) {
      const ax = flat[i - 2], az = flat[i - 1], dx = flat[i] - ax, dz = flat[i + 1] - az, L = Math.hypot(dx, dz);
      if (!L) continue;
      for (let s = carry; s < L; s += EVERY) {
        const ux = dx / L, uz = dz / L, off = width / 2 + 6;
        const x = ax + ux * s - uz * off * side, z = az + uz * s + ux * off * side;
        if (!blocked(x, z)) spots.push([x, z, Math.atan2(uz * side, -ux * side)]); // facing the road
        side = -side;
      }
      carry = ((carry - L) % EVERY + EVERY) % EVERY;
    }
  }
  return spots;
}

export function buildBillboards(scene, roads, city) {
  const blocked = (x, z) => city.near(x, z, 8).some((b) => pointInPolygon(x, z, b.flat) || Math.hypot(b.cx - x, b.cz - z) < b.radius + 3);
  const spots = billboardSpots(roads, blocked);
  const frames = [];
  const mats = ADS.map((ad) => { const { map, emissive } = adTextures(ad); return new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.6 }); });
  spots.forEach(([x, z, yaw], k) => {
    const y = heightAt(x, z);
    const place = (geo) => geo.rotateY(yaw).translate(x, y, z);
    frames.push(place(new THREE.BoxGeometry(0.25, 4.2, 0.25).translate(-2, 2.1, -0.2)));
    frames.push(place(new THREE.BoxGeometry(0.25, 4.2, 0.25).translate(2, 2.1, -0.2)));
    frames.push(place(new THREE.BoxGeometry(6.4, 3.4, 0.2).translate(0, 5.2, -0.15)));
    const ad = new THREE.Mesh(new THREE.PlaneGeometry(6, 3).translate(0, 5.2, 0).rotateY(yaw).translate(x, y, z), mats[k % mats.length]);
    ad.castShadow = true;
    ad.userData.near = DETAIL_NEAR; // render/streaming.js shows it only up close
    scene.add(ad);
  });
  if (frames.length) {
    const m = new THREE.Mesh(mergeGeometries(frames), new THREE.MeshStandardMaterial({ color: '#4a4f55', metalness: 0.4, roughness: 0.6 }));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  return spots.length;
}
