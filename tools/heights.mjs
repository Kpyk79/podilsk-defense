// Downloads open elevation data (AWS Terrain Tiles, "terrarium" PNG; sources: SRTM, GMTED, ETOPO)
// around Podilsk and writes public/heights.json: a height grid in the game's metre coordinates.
// Usage: node tools/heights.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const LAT0 = 47.7497, LON0 = 29.5305;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KZ = 110540; // same projection as osm2city.mjs
const Z = 13, HALF = 4400, STEP = 20;
const CACHE = 'tools/.cache/terrain';

const tileX = (lon) => ((lon + 180) / 360) * 2 ** Z;
const tileY = (lat) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z; };

/** Minimal PNG decoder: 8-bit RGB/RGBA, non-interlaced (what terrarium tiles are). */
export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let off = 8, width = 0, height = 0, ctype = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); ctype = data[9];
      if (data[8] !== 8 || data[12] !== 0 || (ctype !== 2 && ctype !== 6)) throw new Error('unsupported PNG format');
    } else if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  const bpp = ctype === 6 ? 4 : 3, stride = width * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + x] = v & 255;
    }
  }
  return { width, height, bpp, data: out };
}

async function tile(x, y) {
  const file = `${CACHE}/${Z}-${x}-${y}.png`;
  if (!existsSync(file)) {
    const res = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`);
    if (!res.ok) throw new Error(`tile ${x}/${y}: HTTP ${res.status}`);
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
  }
  return decodePng(await readFile(file));
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  const lonOf = (x) => LON0 + x / KX, latOf = (z) => LAT0 - z / KZ;
  const tiles = new Map();
  const n = Math.round((2 * HALF) / STEP) + 1;
  const elev = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const fx = tileX(lonOf(-HALF + i * STEP)), fy = tileY(latOf(-HALF + j * STEP));
    const tx = Math.floor(fx), ty = Math.floor(fy), key = `${tx},${ty}`;
    if (!tiles.has(key)) tiles.set(key, await tile(tx, ty));
    const t = tiles.get(key);
    const px = Math.min(255, Math.floor((fx - tx) * 256)), py = Math.min(255, Math.floor((fy - ty) * 256));
    const k = (py * t.width + px) * t.bpp;
    elev[j * n + i] = t.data[k] * 256 + t.data[k + 1] + t.data[k + 2] / 256 - 32768;
  }
  // light 3x3 smoothing: tiles are ~13 m/px of 30 m SRTM, raw values are blocky
  const smooth = new Float32Array(elev.length);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, jj = j + dj;
      if (ii >= 0 && jj >= 0 && ii < n && jj < n) { s += elev[jj * n + ii]; c++; }
    }
    smooth[j * n + i] = s / c;
  }
  const centre = smooth[Math.floor(n / 2) * n + Math.floor(n / 2)];
  const dm = Int16Array.from(smooth, (h) => Math.round((h - centre) * 10)); // decimetres from the town centre
  let lo = Infinity, hi = -Infinity;
  for (const h of smooth) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  await writeFile('public/heights.json', JSON.stringify({
    x0: -HALF, z0: -HALF, step: STEP, nx: n, nz: n, centre: Math.round(centre),
    source: 'AWS Terrain Tiles (SRTM/GMTED/ETOPO), terrarium z13',
    dm: Buffer.from(dm.buffer).toString('base64'),
  }));
  console.log(`grid ${n}×${n}, ${tiles.size} tiles, centre ${centre.toFixed(0)} m, range ${lo.toFixed(0)}–${hi.toFixed(0)} m`);
}

if (process.argv[1]?.endsWith('heights.mjs')) main().catch((e) => { console.error(e); process.exit(1); });
