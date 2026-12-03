// Street names and named places from OSM, like on a map app: pins with a caption, street names in
// plain text. Shown only near the camera target when zoomed in; textures are drawn on first show.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';

export const PLACE_STYLE = {
  health: ['🏥', '#d94848'], pharmacy: ['💊', '#3fa66b'], school: ['🏫', '#c98a2b'], kindergarten: ['🧸', '#d08a3a'],
  police: ['👮', '#3a64c8'], fire: ['🚒', '#d9542b'], bank: ['🏦', '#5a6fa8'], fuel: ['⛽', '#6b6b6b'],
  post: ['✉', '#d9a02b'], church: ['⛪', '#8a6bb8'], office: ['🏛', '#6b7f99'], food: ['☕', '#b86b3a'],
  hotel: ['🛏', '#a8578a'], memorial: ['★', '#7a7a5a'], station: ['🚉', '#3a8aa8'], shop: ['🛒', '#3a9a8a'], other: ['•', '#7a8a99'],
};
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji"';
const PX = 1 / 900; // sprite units per canvas pixel (sizeAttenuation off: 1 unit ≈ the viewport height)

function texture(draw, w, h) {
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = h * 2; // 2× for sharp text on phones
  const g = c.getContext('2d');
  g.scale(2, 2);
  draw(g);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function streetTexture(name) {
  const font = '600 13px system-ui,sans-serif';
  const m = document.createElement('canvas').getContext('2d');
  m.font = font;
  const w = Math.ceil(m.measureText(name).width) + 10, h = 20;
  return [texture((g) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(20,24,28,0.85)';
    g.strokeText(name, w / 2, h / 2); g.fillStyle = '#f4f1e8'; g.fillText(name, w / 2, h / 2);
  }, w, h), w, h];
}

function placeTexture(kind, name) {
  const [icon, color] = PLACE_STYLE[kind] ?? PLACE_STYLE.other;
  const font = '600 12px system-ui,sans-serif';
  const m = document.createElement('canvas').getContext('2d');
  m.font = font;
  const tw = Math.ceil(m.measureText(name).width);
  const w = 30 + tw + 8, h = 30;
  return [texture((g) => {
    g.fillStyle = color; g.beginPath(); g.arc(14, 13, 11, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(8, 21); g.lineTo(20, 21); g.lineTo(14, 29); g.fill(); // pin tip
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.5; g.beginPath(); g.arc(14, 13, 11, 0, Math.PI * 2); g.stroke();
    g.font = `12px ${EMOJI},sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText(icon, 14, 13.5);
    g.font = font; g.textAlign = 'left'; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(20,24,28,0.85)';
    g.strokeText(name, 30, 13); g.fillStyle = color === '#6b6b6b' ? '#e8e8e8' : '#fff'; g.fillText(name, 30, 13);
  }, w, h), w, h];
}

export function createMapLabels({ scene, data, camera, controls }) {
  const streetItems = (data.streets ?? []).map(([name, x, z]) => ({ x, z, lift: 6, range: 650, zoom: 1500, make: () => streetTexture(name) }));
  const items = [
    ...(data.places ?? []).map(([kind, name, x, z]) => ({ x, z, lift: 2, range: 1300, zoom: 2600, pin: true, make: () => placeTexture(kind, name) })),
    ...streetItems,
  ];
  const group = new THREE.Group();
  scene.add(group);
  let visible = true, tick = 0;

  function show(it) {
    if (!it.sprite) {
      const [map, w, h] = it.make();
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, sizeAttenuation: false }));
      s.scale.set(w * PX, h * PX, 1);
      s.center.set(it.pin ? 14 / w : 0.5, it.pin ? 0.03 : 0.5); // a pin stands on its tip
      s.position.set(it.x, heightAt(it.x, it.z) + it.lift, it.z);
      s.renderOrder = 8;
      group.add(s);
      it.sprite = s;
    }
    it.sprite.visible = true;
  }

  const v = new THREE.Vector3();
  const placed = [];
  const overlaps = (r) => placed.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]);

  return {
    update() {
      if (++tick % 10) return; // a few times a second is plenty
      const t = controls.target, dist = camera.position.distanceTo(t);
      const W = innerWidth, H = innerHeight, k = H / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); // screen px per sprite unit
      placed.length = 0;
      // pins first (fewer and more useful), then street names; anything that would cover a shown label stays hidden
      for (const it of items) {
        const near = visible && dist < it.zoom && Math.hypot(it.x - t.x, it.z - t.z) < it.range * Math.max(1, dist / 700);
        if (!near) { if (it.sprite) it.sprite.visible = false; continue; }
        show(it);
        v.copy(it.sprite.position).project(camera);
        if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) { it.sprite.visible = false; continue; }
        const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H;
        const w = it.sprite.scale.x * k, h = it.sprite.scale.y * k;
        const c = it.sprite.center;
        const r = [sx - c.x * w - 2, sy - (1 - c.y) * h - 2, sx + (1 - c.x) * w + 2, sy + c.y * h + 2];
        if (overlaps(r)) { it.sprite.visible = false; continue; }
        placed.push(r);
      }
    },
    setVisible(v) { visible = v; tick = 9; },
  };
}
