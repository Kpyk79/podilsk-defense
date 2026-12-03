// Procedural textures drawn on canvas: no external image assets, works offline and on any device.
import * as THREE from 'three';
import { mulberry32 } from '../lib/geo.js';

const rnd = mulberry32(1337);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, { color = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

/** Organic blotches + per-pixel grain. */
function grain(ctx, w, h, { blots = 400, size = 30, palette, grainAmt = 18 }) {
  for (let i = 0; i < blots; i++) {
    ctx.fillStyle = palette[Math.floor(rnd() * palette.length)];
    ctx.globalAlpha = 0.08 + rnd() * 0.15;
    ctx.beginPath();
    const x = rnd() * w, y = rnd() * h, r = size * (0.3 + rnd());
    // draw wrapped copies so the tile is seamless
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { ctx.moveTo(x + dx + r, y + dy); ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2); }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const g = (rnd() - 0.5) * grainAmt;
    img.data[i] += g; img.data[i + 1] += g; img.data[i + 2] += g;
  }
  ctx.putImageData(img, 0, 0);
}

function base(w, h, fill) {
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
  return [c, ctx];
}

// ---------------------------------------------------------------- facades
/** Apartment block facade: 4 bays x 4 floors = 12 m x 12.4 m. Returns { map, emissive }. */
export function apartmentFacade() {
  const W = 512, H = 512, bays = 4, floors = 4;
  const [c, ctx] = base(W, H, '#e9e5dc');
  grain(ctx, W, H, { blots: 120, size: 40, palette: ['#cfc8ba', '#f5f2ea', '#bdb5a5'], grainAmt: 10 });
  const [e, ectx] = base(W, H, '#000');
  const bw = W / bays, fh = H / floors;
  for (let f = 0; f < floors; f++) {
    // floor slab line
    ctx.fillStyle = 'rgba(120,110,95,0.35)';
    ctx.fillRect(0, f * fh + fh - 6, W, 4);
    for (let b = 0; b < bays; b++) {
      const x = b * bw + bw * 0.22, y = f * fh + fh * 0.22, w = bw * 0.56, h = fh * 0.52;
      const balcony = rnd() < 0.28;
      if (balcony) {
        ctx.fillStyle = '#d8d2c5';
        ctx.fillRect(x - 10, y + h * 0.55, w + 20, h * 0.55);
        ctx.strokeStyle = 'rgba(90,85,80,0.6)';
        for (let k = 0; k < 8; k++) { ctx.beginPath(); ctx.moveTo(x - 8 + k * (w + 16) / 7, y + h * 0.58); ctx.lineTo(x - 8 + k * (w + 16) / 7, y + h * 1.08); ctx.stroke(); }
      }
      ctx.fillStyle = '#f4f4f0';
      ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#3b5268'); g.addColorStop(0.5, '#6f8ba3'); g.addColorStop(1, '#2a3a4a');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#f4f4f0';
      ctx.fillRect(x + w / 2 - 2, y, 4, h);
      ctx.fillRect(x, y + h * 0.35, w, 3);
      if (rnd() < 0.3) {
        ectx.fillStyle = hsl(38 + rnd() * 10, 90, 55 + rnd() * 15);
        ectx.fillRect(x, y, w, h);
      }
    }
  }
  return { map: tex(c), emissive: tex(e) };
}

/** Private house wall, one storey stretched over the wall height: 8 m wide. */
export function houseFacade() {
  const W = 512, H = 256;
  const [c, ctx] = base(W, H, '#efe9dd');
  grain(ctx, W, H, { blots: 90, size: 30, palette: ['#dcd3c2', '#f8f4ec', '#c9bfae'], grainAmt: 12 });
  ctx.fillStyle = '#8d8578'; // plinth
  ctx.fillRect(0, H * 0.86, W, H * 0.14);
  const [e, ectx] = base(W, H, '#000');
  for (let i = 0; i < 2; i++) {
    const x = i * W / 2 + W * 0.14, y = H * 0.3, w = W * 0.2, h = H * 0.38;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 6, y - 6, w + 12, h + 14);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#5a7088'); g.addColorStop(1, '#25313d');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + w / 2 - 2, y, 4, h);
    ctx.fillRect(x, y + h * 0.4, w, 3);
    ctx.fillStyle = '#7b6a55'; // sill
    ctx.fillRect(x - 8, y + h + 4, w + 16, 6);
    if (rnd() < 0.35) { ectx.fillStyle = '#ffcf7a'; ectx.fillRect(x, y, w, h); }
  }
  return { map: tex(c), emissive: tex(e) };
}

// ---------------------------------------------------------------- roofs & ground
export function tileRoof() {
  const W = 256, H = 256;
  const [c, ctx] = base(W, H, '#b9b4ac');
  for (let y = 0; y < H; y += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y + 12, W, 4);
    for (let x = (y / 16) % 2 ? 0 : 16; x < W; x += 32) {
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      ctx.fillRect(x, y, 2, 16);
    }
  }
  grain(ctx, W, H, { blots: 60, size: 25, palette: ['#8f8880', '#d0cbc2'], grainAmt: 14 });
  return tex(c);
}

export function flatRoof() {
  const [c, ctx] = base(256, 256, '#7b7b78');
  grain(ctx, 256, 256, { blots: 160, size: 20, palette: ['#5c5c5a', '#8e8e8a', '#6a675f'], grainAmt: 22 });
  return tex(c);
}

/** marked: 'main' (edge lines + dashed centre), 'centre' (dashed centre only) or falsy (worn plain). */
export function asphalt(marked) {
  const W = 256, H = 512; // u: across the road, v: 16 m along it
  const [c, ctx] = base(W, H, marked === 'main' || marked === true ? '#3e3f42' : '#4a4b4e');
  grain(ctx, W, H, { blots: 220, size: 18, palette: ['#3c3d40', '#57585b', '#45443f'], grainAmt: 26 });
  if (marked) {
    ctx.fillStyle = 'rgba(235,235,225,0.9)';
    if (marked !== 'centre') {
      ctx.fillRect(W * 0.035, 0, 5, H);
      ctx.fillRect(W * 0.965 - 5, 0, 5, H);
      for (let y = 0; y < H; y += H / 2) ctx.fillRect(W / 2 - 3, y, 6, H / 4);
    } else {
      for (let y = 0; y < H; y += H / 4) ctx.fillRect(W / 2 - 3, y, 6, H / 10);
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(90,80,60,0.6)'); g.addColorStop(0.08, 'rgba(0,0,0,0)');
    g.addColorStop(0.92, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(90,80,60,0.6)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  return tex(c);
}

/** Park alleys and pavements: light concrete paving slabs. */
export function paving() {
  const W = 128, H = 256; // u: across a 2-3 m path, v: 8 m along it
  const [c, ctx] = base(W, H, '#b9b2a4');
  grain(ctx, W, H, { blots: 120, size: 10, palette: ['#a8a192', '#c6bfb0', '#9d9788'], grainAmt: 20 });
  ctx.fillStyle = 'rgba(80,75,65,0.35)';
  for (let y = 0; y < H; y += H / 16) ctx.fillRect(0, y, W, 2);
  for (let x = 0; x < W; x += W / 4) ctx.fillRect(x, 0, 2, H);
  return tex(c);
}

export function dirt() {
  const [c, ctx] = base(256, 256, '#8a7556');
  grain(ctx, 256, 256, { blots: 200, size: 16, palette: ['#6f5d43', '#a08a66', '#7d8a55'], grainAmt: 24 });
  return tex(c);
}

export function railTrack() {
  const W = 256, H = 256; // 4 m along
  const [c, ctx] = base(W, H, '#6c655c');
  grain(ctx, W, H, { blots: 300, size: 6, palette: ['#4f4a44', '#8a8378', '#5d564d'], grainAmt: 30 });
  for (let y = 0; y < H; y += H / 6.5) {
    ctx.fillStyle = '#4a3a2c';
    ctx.fillRect(W * 0.18, y, W * 0.64, 12);
  }
  ctx.fillStyle = '#9da3a8';
  ctx.fillRect(W * 0.3, 0, 6, H);
  ctx.fillRect(W * 0.7 - 6, 0, 6, H);
  return tex(c);
}

const GROUNDS = {
  grass: ['#66773e', ['#56662f', '#7a854a', '#8a8650', '#5f6e36']],
  meadow: ['#7a8148', ['#64703a', '#8f9055', '#a39a62', '#6b7440', '#857a4a']],
  forest: ['#3f5628', ['#34481f', '#4d5e2c', '#5b4f35']],
  farm: ['#8a7a55', ['#77683f', '#9c8b62', '#6f7d44']],
  pitch: ['#4f8a3a', ['#468032', '#5a9644']],
  concrete: ['#8e8c86', ['#7d7b75', '#a3a19a', '#6e6b63']],
  track: ['#a34b36', ['#94412e', '#b45a43', '#9a4632']], // rubber running track
  court: ['#4f6f86', ['#486780', '#57788f']], // painted hard court
};

export function ground(kind) {
  const [fill, palette] = GROUNDS[kind];
  const W = 512;
  const [c, ctx] = base(W, W, fill);
  grain(ctx, W, W, { blots: 500, size: 26, palette, grainAmt: 22 });
  if (kind === 'farm') {
    for (let y = 0; y < W; y += 8) {
      ctx.fillStyle = 'rgba(60,45,25,0.25)';
      ctx.fillRect(0, y, W, 3);
    }
  }
  if (kind === 'pitch') {
    for (let x = 0; x < W; x += 64) { ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x, 0, 32, W); }
  }
  return tex(c);
}

/** Tangent-space normal map from a wrapped noise height field, for water ripples. */
export function waterNormals() {
  const N = 256;
  const hgt = new Float32Array(N * N);
  for (let k = 0; k < 40; k++) {
    const fx = Math.round(1 + rnd() * 8), fy = Math.round(1 + rnd() * 8), ph = rnd() * 6.28, amp = 1 / (fx + fy);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) hgt[y * N + x] += amp * Math.sin(((fx * x + fy * y) / N) * 6.283 + ph);
  }
  const [c, ctx] = canvas(N, N);
  const img = ctx.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = hgt[y * N + ((x + 1) % N)] - hgt[y * N + ((x - 1 + N) % N)];
    const dy = hgt[((y + 1) % N) * N + x] - hgt[((y - 1 + N) % N) * N + x];
    const nx = -dx * 2, ny = -dy * 2, nz = 1, l = Math.hypot(nx, ny, nz);
    const i = (y * N + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255;
    img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { color: false });
}

/** Soft round sprite used by particles. */
export function softDot() {
  const [c, ctx] = canvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return tex(c, { repeat: false });
}
