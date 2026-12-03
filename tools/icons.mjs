// Draws the app icons (PNG, no dependencies): a delta-wing drone inside a radar ring.
// Usage: node tools/icons.mjs  → public/icons/icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BG = hex('#14171a'), BG2 = hex('#2a2620'), AMBER = hex('#f0a73a'), WING = hex('#e8e4da'), RED = hex('#e0483a');

const inTri = (px, py, [ax, ay], [bx, by], [cx, cy]) => {
  const s = (x1, y1, x2, y2, x3, y3) => (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
  const d1 = s(px, py, ax, ay, bx, by), d2 = s(px, py, bx, by, cx, cy), d3 = s(px, py, cx, cy, ax, ay);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};

/** Colour at unit coords (0..1). `pad` shrinks the artwork (maskable icons need a safe zone). */
function shade(u, v, pad, round) {
  const x = (u - 0.5) / (1 - 2 * pad), y = (v - 0.5) / (1 - 2 * pad); // -0.5..0.5 artwork space
  if (round) { // rounded-square tile for normal icons
    const r = 0.22, qx = Math.max(Math.abs(u - 0.5) - (0.5 - r), 0), qy = Math.max(Math.abs(v - 0.5) - (0.5 - r), 0);
    if (Math.hypot(qx, qy) > r) return null;
  }
  const d = Math.hypot(x, y);
  const t = Math.min(1, Math.hypot(u - 0.5, v - 0.42) * 1.6);
  let c = BG2.map((a, i) => a + (BG[i] - a) * t);
  if (Math.abs(d - 0.4) < 0.025 || Math.abs(d - 0.27) < 0.012) c = AMBER; // radar rings
  if (Math.abs(x) < 0.006 && Math.abs(y) < 0.42 || Math.abs(y) < 0.006 && Math.abs(x) < 0.42) c = c.map((a, i) => a + (AMBER[i] - a) * 0.35);
  // delta-wing drone, nose up
  if (inTri(x, y, [0, -0.3], [-0.24, 0.16], [0.24, 0.16]) && !inTri(x, y, [0, 0.06], [-0.13, 0.17], [0.13, 0.17])) c = WING;
  if (Math.hypot(x - 0.2, y + 0.24) < 0.045) c = RED; // the interceptor closing in
  return c;
}

function render(size, pad, round) {
  const SS = 4, out = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, pad, round);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    const k = (py * size + px) * 4;
    out[k] = a ? r / a : 0; out[k + 1] = a ? g / a : 0; out[k + 2] = a ? b / a : 0; out[k + 3] = (a / (SS * SS)) * 255;
  }
  return png(size, out);
}

const dir = new URL('../public/icons/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('icon-192.png', dir), render(192, 0.04, true));
writeFileSync(new URL('icon-512.png', dir), render(512, 0.04, true));
writeFileSync(new URL('maskable-512.png', dir), render(512, 0.12, false));
writeFileSync(new URL('apple-touch-icon.png', dir), render(180, 0.08, false));
console.log('icons written to public/icons/');
