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
/** Modern window: anthracite PVC frame, sky-reflecting glass, mullion and transom. */
function drawWindow(ctx, x, y, w, h, frame = '#3a3d40') {
  ctx.fillStyle = frame;
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  const g = ctx.createLinearGradient(x, y, x + w * 0.6, y + h);
  g.addColorStop(0, '#8fb0c8'); g.addColorStop(0.45, '#4d6b84'); g.addColorStop(1, '#1f2c38');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; // reflection streak
  ctx.beginPath(); ctx.moveTo(x + w * 0.15, y + h); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w * 0.6, y); ctx.lineTo(x + w * 0.3, y + h); ctx.fill();
  ctx.fillStyle = frame;
  ctx.fillRect(x + w / 2 - 2, y, 4, h);
  ctx.fillRect(x, y + h * 0.3, w, 3);
}

/** Apartment block facade after a modern retrofit: insulated render with colour stripes per bay,
 * PVC windows, glazed balconies, air conditioners. 4 bays x 4 floors = 12 m x 12.4 m. Returns { map, emissive }. */
export function apartmentFacade() {
  const W = 512, H = 512, bays = 4, floors = 4;
  const [c, ctx] = base(W, H, '#f1efe9');
  grain(ctx, W, H, { blots: 80, size: 40, palette: ['#e2ded4', '#faf8f3', '#d6d1c6'], grainAmt: 7 });
  const [e, ectx] = base(W, H, '#000');
  const bw = W / bays, fh = H / floors;
  const ACCENTS = ['#d9c7a0', '#a9c3d3', '#cfa598', '#b9c9a6', '#8f9aa6'];
  for (let b = 0; b < bays; b++) {
    if (rnd() < 0.45) { // a coloured stripe running up the whole bay
      ctx.fillStyle = ACCENTS[Math.floor(rnd() * ACCENTS.length)];
      ctx.globalAlpha = 0.75;
      ctx.fillRect(b * bw + 6, 0, bw - 12, H);
      ctx.globalAlpha = 1;
    }
  }
  for (let f = 0; f < floors; f++) {
    ctx.fillStyle = 'rgba(110,105,95,0.18)';
    ctx.fillRect(0, f * fh + fh - 4, W, 2);
    for (let b = 0; b < bays; b++) {
      const x = b * bw + bw * 0.2, y = f * fh + fh * 0.2, w = bw * 0.6, h = fh * 0.55;
      if (rnd() < 0.32) { // glazed balcony: white frame, glass, solid lower panel
        const bx = x - 12, by = y - 6, bwid = w + 24, bh = h + 22;
        ctx.fillStyle = '#f7f7f5';
        ctx.fillRect(bx, by, bwid, bh);
        drawWindow(ctx, bx + 5, by + 5, bwid - 10, bh * 0.5, '#f7f7f5');
        ctx.fillStyle = ACCENTS[Math.floor(rnd() * ACCENTS.length)];
        ctx.fillRect(bx + 3, by + bh * 0.6, bwid - 6, bh * 0.38);
        if (rnd() < 0.3) { ectx.fillStyle = hsl(36 + rnd() * 12, 90, 55 + rnd() * 15); ectx.fillRect(bx + 5, by + 5, bwid - 10, bh * 0.5); }
        continue;
      }
      drawWindow(ctx, x, y, w, h);
      ctx.fillStyle = '#e8e8e4'; // sill
      ctx.fillRect(x - 6, y + h + 4, w + 12, 4);
      if (rnd() < 0.18) { // air conditioner next to the window
        ctx.fillStyle = '#f2f2f0';
        ctx.fillRect(x + w + 8, y + h * 0.55, 18, 14);
        ctx.fillStyle = '#9a9a96';
        ctx.fillRect(x + w + 11, y + h * 0.55 + 3, 12, 8);
      }
      if (rnd() < 0.3) {
        ectx.fillStyle = hsl(38 + rnd() * 10, 90, 55 + rnd() * 15);
        ectx.fillRect(x, y, w, h);
      }
    }
  }
  return { map: tex(c), emissive: tex(e) };
}

/** Private house wall in a modern finish: smooth render, stone-clad plinth, large anthracite windows with roller-blind boxes. 8 m wide. */
export function houseFacade() {
  const W = 512, H = 256;
  const [c, ctx] = base(W, H, '#f3efe6');
  grain(ctx, W, H, { blots: 70, size: 30, palette: ['#e6dfd1', '#fbf8f2', '#d9d1c0'], grainAmt: 8 });
  // stone cladding on the plinth
  ctx.fillStyle = '#7d7468';
  ctx.fillRect(0, H * 0.84, W, H * 0.16);
  for (let y = H * 0.84; y < H; y += 10) {
    for (let x = (y / 10) % 2 ? 0 : -14; x < W; x += 28) {
      ctx.fillStyle = hsl(30, 8 + rnd() * 8, 38 + rnd() * 14);
      ctx.fillRect(x + 1, y + 1, 26, 8);
    }
  }
  const [e, ectx] = base(W, H, '#000');
  for (let i = 0; i < 2; i++) {
    const x = i * W / 2 + W * 0.12, y = H * 0.26, w = W * 0.25, h = H * 0.44;
    ctx.fillStyle = '#4a4d50'; // roller-blind box
    ctx.fillRect(x - 4, y - 14, w + 8, 10);
    drawWindow(ctx, x, y, w, h);
    ctx.fillStyle = '#e8e8e4';
    ctx.fillRect(x - 8, y + h + 4, w + 16, 5);
    if (rnd() < 0.35) { ectx.fillStyle = '#ffcf7a'; ectx.fillRect(x, y, w, h); }
  }
  return { map: tex(c), emissive: tex(e) };
}

// ---------------------------------------------------------------- roofs & ground
/** Metal tile (металочерепиця), 4 m per tile: steps every ~35 cm, waves across, white base tinted by vertex colour. */
export function tileRoof() {
  const W = 256, H = 256;
  const [c, ctx] = base(W, H, '#d8d4ce');
  for (let x = 0; x < W; x += 12) { // the "Monterrey" waves
    const g = ctx.createLinearGradient(x, 0, x + 12, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(0.5, 'rgba(0,0,0,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = g; ctx.fillRect(x, 0, 12, H);
  }
  for (let y = 0; y < H; y += 23) { // steps: lit lip, shadow under it
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(0, y, W, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, y + 2, W, 4);
  }
  grain(ctx, W, H, { blots: 30, size: 25, palette: ['#c4c0b8', '#e6e2da'], grainAmt: 8 });
  return tex(c);
}

/** Asbestos slate (шифер): wavy grey sheets ~1.1 x 1.75 m in overlapping rows, weathered, lichen in spots. */
export function slateRoof() {
  const W = 256, H = 256;
  const [c, ctx] = base(W, H, '#c9c7c0');
  for (let x = 0; x < W; x += 9) {
    const g = ctx.createLinearGradient(x, 0, x + 9, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.24)');
    ctx.fillStyle = g; ctx.fillRect(x, 0, 9, H);
  }
  for (let row = 0; row < 3; row++) { // sheet rows, staggered seams
    const y = Math.round((row * H) / 3);
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fillRect(0, y, W, 3);
    for (let x = (row % 2) * 36; x < W; x += 72) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x, y, 2, H / 3); }
    for (let i = 0; i < 4; i++) { // the odd replaced sheet, paler
      if (rnd() < 0.5) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(Math.floor(rnd() * 4) * 72, y + 3, 72, H / 3 - 3);
    }
  }
  grain(ctx, W, H, { blots: 90, size: 14, palette: ['#8a8a80', '#6f7a5a', '#b9b5a8', '#5f6650'], grainAmt: 16 }); // grime and lichen
  return tex(c);
}

export function flatRoof() {
  const [c, ctx] = base(256, 256, '#7b7b78');
  grain(ctx, 256, 256, { blots: 160, size: 20, palette: ['#5c5c5a', '#8e8e8a', '#6a675f'], grainAmt: 22 });
  return tex(c);
}

/** Light corrugated sheet metal (market hangars): ribs along v, weathering streaks and a few patched sheets. */
export function corrugatedMetal() {
  const W = 256, H = 256;
  const [c, ctx] = base(W, H, '#d4d7d8');
  for (let x = 0; x < W; x += 16) {
    const g = ctx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(0.8, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0.2)');
    ctx.fillStyle = g; ctx.fillRect(x, 0, 16, H);
  }
  for (let i = 0; i < 6; i++) { // replaced sheets, slightly different shade
    ctx.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '90,95,100'},0.12)`;
    ctx.fillRect(Math.floor(rnd() * 16) * 16, rnd() * H, 48, 64);
  }
  for (let i = 0; i < 40; i++) { // rain streaks and a little rust
    ctx.fillStyle = rnd() < 0.3 ? 'rgba(140,80,40,0.18)' : 'rgba(70,70,70,0.1)';
    ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 10 + rnd() * 40);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, H - 3, W, 3); // sheet overlap
  grain(ctx, W, H, { blots: 40, size: 20, palette: ['#b8bcbe', '#e4e6e6'], grainAmt: 10 });
  return tex(c);
}

/** Kiosk front, one kiosk wide: sign band, lit shop window with goods or a roller shutter, dark plinth. */
export function kioskFacade() {
  const W = 256, H = 256;
  const [c, ctx] = base(W, H, '#f2f0ea');
  grain(ctx, W, H, { blots: 30, size: 20, palette: ['#e0ddd4', '#fbfaf6'], grainAmt: 8 });
  const [e, ectx] = base(W, H, '#000');
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, H * 0.2, W, 4); // under the sign band
  // left half: shop window with shelves of goods; right half: roller shutter
  const wy = H * 0.3, wh = H * 0.42;
  ctx.fillStyle = '#2c3a44'; ctx.fillRect(14, wy, W / 2 - 20, wh);
  for (let y = wy + 12; y < wy + wh - 6; y += 22) {
    for (let x = 20; x < W / 2 - 12; x += 8 + rnd() * 6) {
      ctx.fillStyle = hsl(rnd() * 360, 55, 45 + rnd() * 20);
      ctx.fillRect(x, y - 8 - rnd() * 6, 5, 14);
    }
    ctx.fillStyle = '#8a8f92'; ctx.fillRect(14, y + 6, W / 2 - 20, 2);
  }
  ectx.fillStyle = '#ffd9a0'; ectx.fillRect(14, wy, W / 2 - 20, wh);
  for (let y = H * 0.26; y < H * 0.86; y += 6) {
    ctx.fillStyle = (y / 6) % 2 ? '#c4c7c8' : '#aeb2b4';
    ctx.fillRect(W / 2 + 8, y, W / 2 - 22, 6);
  }
  ctx.fillStyle = '#5a5e62'; ctx.fillRect(0, H * 0.88, W, H * 0.12);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 3; ctx.strokeRect(1, 1, W - 2, H - 2);
  return { map: tex(c), emissive: tex(e) };
}

/** Garden fence, 1.5 m of it: vertical boards with gaps (alpha), rails behind. White, tinted per plot. */
export function picketFence() {
  const W = 128, H = 128;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#d8d8d8'; ctx.fillRect(0, H * 0.25, W, 6); ctx.fillRect(0, H * 0.75, W, 6); // rails
  for (let x = 0; x < W; x += 16) {
    const top = 4 + rnd() * 4;
    ctx.fillStyle = hsl(0, 0, 88 + rnd() * 10);
    ctx.fillRect(x + 2, top, 11, H - top);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + 11, top, 2, H - top);
  }
  return tex(c);
}

/** Vegetable garden: dug soil with crop rows (rows run along v). */
export function vegetableRows() {
  const W = 256;
  const [c, ctx] = base(W, W, '#6b5236');
  grain(ctx, W, W, { blots: 200, size: 14, palette: ['#5a432b', '#7d6142', '#4d3a26'], grainAmt: 20 });
  for (let x = 0; x < W; x += 32) {
    ctx.fillStyle = 'rgba(40,28,16,0.35)'; ctx.fillRect(x + 22, 0, 8, W); // furrow
    const crop = rnd();
    for (let y = 0; y < W; y += 6 + rnd() * 6) {
      ctx.fillStyle = crop < 0.75 ? hsl(85 + rnd() * 30, 45, 26 + rnd() * 16) : hsl(30, 25, 40);
      ctx.beginPath(); ctx.arc(x + 11 + (rnd() - 0.5) * 4, y, 4 + rnd() * 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  return tex(c);
}

/** One parking stall (2.7 × 5.5 m): asphalt with a white line on one side and a kerb stone at the far end. */
export function parkingStall() {
  const W = 128, H = 256;
  const [c, ctx] = base(W, H, '#4a4b4d');
  grain(ctx, W, H, { blots: 60, size: 16, palette: ['#3e3f41', '#56575a'], grainAmt: 18 });
  ctx.fillStyle = '#e8e8e2'; ctx.fillRect(0, 0, 5, H);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(30 + rnd() * 50, 60 + rnd() * 120, 22, 30); // oil stain
  return tex(c);
}

/** Rubber safety surface of a playground. */
export function rubberSurface() {
  const [c, ctx] = base(128, 128, '#b5523f');
  grain(ctx, 128, 128, { blots: 50, size: 10, palette: ['#a34736', '#c86650', '#4f8a5a'], grainAmt: 26 });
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
    // newer asphalt: repair patches and sealed cracks instead of crumbling dusty edges
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(30,30,32,0.35)' : 'rgba(90,90,92,0.25)';
      ctx.fillRect(W * (0.1 + rnd() * 0.5), rnd() * H, W * (0.2 + rnd() * 0.25), 30 + rnd() * 60);
    }
    ctx.strokeStyle = 'rgba(20,20,22,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      let x = rnd() * W, y = rnd() * H;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 30; y += 10 + rnd() * 20; ctx.lineTo(x, y); }
      ctx.stroke();
    }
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

/** Square paving: beige and terracotta pavers laid in a diamond pattern (one canvas tile ≈ 8 m). */
export function plazaTiles() {
  const W = 256, D = W / 8; // 8 diamonds across
  const [c, ctx] = base(W, W, '#d9c3a0');
  const colors = ['#e2cda8', '#cfb18a', '#b98a68', '#d6bf98'];
  for (let i = -1; i <= 8; i++) for (let j = -1; j <= 8; j++) {
    const x = i * D + ((j & 1) * D) / 2, y = (j * D) / 2;
    ctx.fillStyle = colors[(((i + j * 3) % 4) + 4) % 4];
    ctx.beginPath();
    ctx.moveTo(x, y - D / 2); ctx.lineTo(x + D / 2, y); ctx.lineTo(x, y + D / 2); ctx.lineTo(x - D / 2, y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,50,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  }
  grain(ctx, W, W, { blots: 60, size: 14, palette: ['#c9b08a', '#e6d4b4'], grainAmt: 10 });
  return tex(c);
}

/**
 * Podilsk station facade (len × 7.2 m; the front is 75 m): ochre walls, white trims, two floors of windows, central portico.
 * Returns { map, emissive }: at night the sign and the roofline lights glow, windows are warmly lit.
 */
export function stationFacade(sign = 'ВОКЗАЛ', len = 75) {
  const W = Math.round(len * 27.3), H = 200, m = W / len; // px per metre
  const [c, ctx] = base(W, H, '#e3c98a');
  const [e, ex] = base(W, H, '#000000');
  grain(ctx, W, H, { blots: 300, size: 20, palette: ['#d9bf80', '#ead39a'], grainAmt: 8 });
  ctx.fillStyle = '#f4efe4';
  ctx.fillRect(0, 0, W, 14); ctx.fillRect(0, 96, W, 6); // cornice, floor band
  ex.fillStyle = '#ffe9b0'; ex.fillRect(0, 2, W, 3); // light strip along the cornice
  ctx.fillStyle = '#9a9286'; ctx.fillRect(0, H - 14, W, 14); // plinth
  const cx = W / 2, porch = 9 * m;
  let k = 0;
  for (let x = 1.6 * m; x < W - m; x += 3.4 * m) {
    if (Math.abs(x + 0.6 * m - cx) < porch / 2 + m) continue;
    for (const y of [28, 118]) { // white trim, then the window
      ctx.fillStyle = '#f4efe4'; ctx.fillRect(x - 5, y - 8, 1.2 * m + 10, 58);
      ctx.fillRect(x - 9, y - 14, 1.2 * m + 18, 7); // sandrik over the window
      drawWindow(ctx, x, y, 1.2 * m, 44, '#f4efe4');
      if (k++ % 3 !== 1) { ex.fillStyle = k % 2 ? '#7a5a2a' : '#5a4422'; ex.fillRect(x, y, 1.2 * m, 44); }
    }
  }
  // portico: pilasters, door, arched window, the sign
  ctx.fillStyle = '#efe6d2'; ctx.fillRect(cx - porch / 2, 14, porch, H - 28);
  ctx.fillStyle = '#f8f4ea';
  for (const dx of [-porch / 2, porch / 2 - 18]) ctx.fillRect(cx + dx, 14, 18, H - 28);
  drawWindow(ctx, cx - 1.1 * m, 120, 2.2 * m, 62, '#f4efe4'); // glazed doors
  ex.fillStyle = '#9a7a40'; ex.fillRect(cx - 1.1 * m, 120, 2.2 * m, 62);
  ctx.fillStyle = '#4d6b84';
  ctx.beginPath(); ctx.arc(cx, 66, 1.3 * m, Math.PI, 0); ctx.fill();
  ctx.fillRect(cx - 1.3 * m, 66, 2.6 * m, 26);
  ex.fillStyle = '#8a6a36';
  ex.beginPath(); ex.arc(cx, 66, 1.3 * m, Math.PI, 0); ex.fill();
  ex.fillRect(cx - 1.3 * m, 66, 2.6 * m, 26);
  // station letters as on Ukrzaliznytsia stations: blue by day, glowing blue with a halo at night
  for (const [g, color, glow] of [[ctx, '#1d4f9c', 0], [ex, '#4fb0ff', 8]]) {
    g.fillStyle = color; g.font = 'bold 23px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color;
    for (const blur of glow ? [24, 14, 6, 0] : [0]) { g.shadowBlur = blur; g.fillText(sign, cx, 22); } // layered halo
    if (glow) { g.strokeStyle = '#bfe2ff'; g.lineWidth = 2; g.strokeText(sign, cx, 22); } // bright tube-like core
    g.shadowBlur = 0;
  }
  return { map: tex(c, { repeat: false }), emissive: tex(e, { repeat: false }) };
}

/** Sidewalk: grey concrete tiles with a curb stone on each edge (u across ~2.2 m, v 8 m along). */
export function sidewalk() {
  const W = 128, H = 256;
  const [c, ctx] = base(W, H, '#a9a8a2');
  grain(ctx, W, H, { blots: 90, size: 8, palette: ['#9a9993', '#b8b7b0', '#8f8e88'], grainAmt: 14 });
  ctx.fillStyle = 'rgba(70,70,66,0.4)';
  for (let y = 0; y < H; y += H / 20) ctx.fillRect(0, y, W, 1.5);
  for (let x = 0; x < W; x += W / 5) ctx.fillRect(x, 0, 1.5, H);
  ctx.fillStyle = '#d4d3cc'; // curbs
  ctx.fillRect(0, 0, 10, H); ctx.fillRect(W - 10, 0, 10, H);
  ctx.fillStyle = 'rgba(60,60,56,0.6)';
  ctx.fillRect(10, 0, 1.5, H); ctx.fillRect(W - 11.5, 0, 1.5, H);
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

/** Beach sand: warm beige with grain, darker damp patches and footprints. */
export function sand() {
  const [c, ctx] = base(256, 256, '#d9c49a');
  grain(ctx, 256, 256, { blots: 220, size: 18, palette: ['#cbb184', '#e6d3ad', '#bfa77c', '#efe0c0'], grainAmt: 26 });
  for (let i = 0; i < 60; i++) { // footprints
    ctx.fillStyle = 'rgba(120,95,60,0.12)';
    ctx.beginPath(); ctx.ellipse(rnd() * 256, rnd() * 256, 2.5, 5, rnd() * 3, 0, Math.PI * 2); ctx.fill();
  }
  return tex(c);
}
