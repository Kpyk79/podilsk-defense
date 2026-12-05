// Side textures for rolling stock. Painted light so each car's instance colour tints the body; details are darker.
// The top rows are plain body paint and the bottom rows plain dark undercarriage: other faces sample those (PLAIN, DARK).
import * as THREE from 'three';

const W = 512, H = 128;
export const PLAIN = [0.5, 0.985], DARK = [0.5, 0.015];

function windows(g, y, h, from, to, n, w) {
  const step = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const x = from + step * i + (step - w) / 2;
    g.fillStyle = '#1e2a33';
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(190,215,235,0.35)'; // glint
    g.fillRect(x + 2, y + 2, w * 0.35, h - 4);
  }
}
function door(g, x, w, y = 26, h = 84) {
  g.strokeStyle = '#555';
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
  g.fillStyle = '#1e2a33';
  g.fillRect(x + 4, y + 8, w - 8, 26);
}
function grime(g) {
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(60,50,40,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * W, 60 + Math.random() * 62, 2 + Math.random() * 6, 1 + Math.random() * 3);
  }
}

const PAINT = {
  coach(g) {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 12, W, 4); // roof edge
    g.fillStyle = '#e8d9a0'; g.fillRect(0, 84, W, 6); // trim stripe
    windows(g, 36, 30, 46, W - 46, 11, 26);
    door(g, 6, 34); door(g, W - 40, 34);
  },
  emu(g) {
    g.fillStyle = '#d0d0d0'; g.fillRect(0, 76, W, H - 76); // lighter skirt
    g.fillStyle = '#f2c230'; g.fillRect(0, 70, W, 6);
    windows(g, 30, 34, 70, W - 70, 8, 30);
    for (const x of [20, W / 2 - 18, W - 56]) door(g, x, 36, 22, 92);
  },
  loco(g) {
    g.fillStyle = '#f2c230'; g.fillRect(0, 88, W, 8); // warning stripe
    windows(g, 26, 30, 4, 60, 1, 40); windows(g, 26, 30, W - 60, W - 4, 1, 40); // cabs
    g.fillStyle = '#6a6a6a';
    for (let x = 90; x < W - 90; x += 8) if ((x / 8) % 12 < 9) g.fillRect(x, 30, 3, 40); // radiator grilles
    door(g, 64, 22, 30, 70); door(g, W - 86, 22, 30, 70);
  },
  box(g) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 4; x < W; x += 24) g.fillRect(x, 14, 4, H - 28); // ribs
    g.strokeStyle = '#333'; g.lineWidth = 3;
    g.strokeRect(W / 2 - 50, 22, 100, 90); // sliding door
    g.fillStyle = '#ddd'; g.fillRect(30, 40, 60, 14); // stencilled number plate
  },
  hopper(g) {
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 5;
    for (let x = 0; x < W + 60; x += 46) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x - 40, H - 14); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 14, W, 5);
  },
  tank(g) {
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (const x of [W * 0.33, W * 0.66]) g.fillRect(x, 0, 3, H); // weld seams
    g.fillStyle = '#e0e0e0'; g.fillRect(0, 40, W, 10);
    g.fillStyle = '#c33'; g.fillRect(W / 2 - 30, 52, 60, 22); // hazard plate
  },
};

const cache = {};
export function trainTexture(kind) {
  if (cache[kind]) return cache[kind];
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, W, H);
  PAINT[kind]?.(g);
  grime(g);
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, W, 6); // PLAIN rows
  g.fillStyle = '#2a2a2a'; g.fillRect(0, H - 6, W, 6); // DARK rows
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (cache[kind] = t);
}
