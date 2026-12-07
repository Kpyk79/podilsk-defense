// Places the player marks in the map editor: hospitals, fire and police stations, shops, transit stops.
// Saved in the browser (localStorage); shown on the map as pins with an icon.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';

export const POI_TYPES = {
  hospital: { name: 'Лікарня', icon: '🏥', color: '#e5484d', hint: 'Сюди везуть поранених, звідси їдуть швидкі' },
  fire: { name: 'Пожежна частина', icon: '🚒', color: '#f76b15', hint: 'Звідси виїжджають пожежні' },
  police: { name: 'Поліція', icon: '🚓', color: '#3e63dd', hint: 'Звідси виїжджають патрулі' },
  shop: { name: 'Магазин', icon: '🛒', color: '#30a46c', hint: 'Тут більше людей удень' },
  stop: { name: 'Зупинка транспорту', icon: '🚏', color: '#ffc53d', hint: 'Тут люди чекають транспорт' },
};
const KEY = 'podilsk-poi-v1';
const MAX = 300;

/** Parses saved/imported places, dropping anything malformed (it comes from storage or a user file). */
export function parsePois(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, MAX)
    .filter((p) => p && POI_TYPES[p.type] && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.x) < 6000 && Math.abs(p.z) < 6000)
    .map((p) => ({ type: p.type, x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, name: typeof p.name === 'string' ? p.name.slice(0, 60) : '' }));
}

function iconTexture(type) {
  const t = POI_TYPES[type];
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = t.color;
  g.beginPath(); g.arc(48, 40, 34, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(30, 66); g.lineTo(66, 66); g.lineTo(48, 92); g.fill(); // pin tip
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4;
  g.beginPath(); g.arc(48, 40, 34, 0, Math.PI * 2); g.stroke();
  g.font = '38px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(t.icon, 48, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPois({ scene }) {
  const listeners = new Set();
  const textures = {};
  let list = [];
  const sprites = [];
  let shown = true;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (err) { console.warn('Could not save places:', err.message); }
  }
  function redraw() {
    sprites.splice(0).forEach((s) => scene.remove(s));
    for (const p of list) {
      textures[p.type] ??= iconTexture(p.type);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures[p.type], depthTest: false, transparent: true, sizeAttenuation: false }));
      s.scale.set(0.045, 0.045, 1);
      s.center.set(0.5, 0.05); // the pin tip sits on the spot
      s.position.set(p.x, heightAt(p.x, p.z) + 1, p.z);
      s.renderOrder = 9;
      s.visible = shown;
      scene.add(s);
      sprites.push(s);
    }
  }
  function set(next) {
    list = next;
    save();
    redraw();
    listeners.forEach((fn) => fn(list));
  }

  list = parsePois(localStorage.getItem(KEY) ?? '[]') ?? [];
  redraw();

  return {
    get list() { return list; },
    add(type, x, z) {
      if (!POI_TYPES[type]) return 'Невідомий тип';
      if (list.length >= MAX) return `Не більше ${MAX} місць`;
      set([...list, { type, x, z, name: '' }]);
      return null;
    },
    /** Removes the place nearest to (x, z) within `r` m. */
    removeNear(x, z, r = 40) {
      let best = -1, bd = r;
      list.forEach((p, i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = i; } });
      if (best < 0) return false;
      set(list.filter((_, i) => i !== best));
      return true;
    },
    clear: () => set([]),
    importJson(text) {
      const parsed = parsePois(text);
      if (!parsed) return 'Файл не схожий на карту місць';
      set(parsed);
      return null;
    },
    exportJson: () => JSON.stringify(list, null, 1),
    setVisible: (v) => { shown = v; sprites.forEach((s) => { s.visible = v; }); },
    onChange: (fn) => { listeners.add(fn); fn(list); },
  };
}
