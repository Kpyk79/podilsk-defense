// Downloads OSM data for Podilsk from Overpass into tools/.cache/osm.json (input of osm2city.mjs).
// Usage: node tools/fetchOsm.mjs
import { writeFileSync } from 'node:fs';

const BBOX = '47.709,29.471,47.790,29.590'; // s,w,n,e: the ±4.4 km relief grid
const QUERY = `[out:json][timeout:180];
(
  way["building"](${BBOX});
  way["highway"](${BBOX});
  way["railway"="rail"](${BBOX});
  way["waterway"](${BBOX});
  way["natural"~"^(water|wood|scrub|grassland)$"](${BBOX});
  way["landuse"](${BBOX});
  way["leisure"](${BBOX});
  relation["type"="multipolygon"]["landuse"](${BBOX});
  relation["type"="multipolygon"]["leisure"](${BBOX});
  relation["type"="multipolygon"]["natural"](${BBOX});
  relation["type"="multipolygon"]["building"](${BBOX});
  nwr["name"]["amenity"](${BBOX});
  nwr["name"]["shop"](${BBOX});
  nwr["name"]["tourism"](${BBOX});
  nwr["name"]["office"](${BBOX});
  nwr["name"]["healthcare"](${BBOX});
  nwr["name"]["historic"](${BBOX});
  nwr["name"]["railway"="station"](${BBOX});
);
out geom;`;

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
let json = null;
for (let attempt = 0; attempt < 6 && !json; attempt++) {
  const url = SERVERS[attempt % SERVERS.length];
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'podilsk-defense-map-tool' },
    body: `data=${encodeURIComponent(QUERY)}`,
  }).catch((err) => ({ ok: false, status: err.message, text: async () => '' }));
  const text = res.ok ? await res.text() : '';
  if (text.startsWith('{')) { json = JSON.parse(text); break; }
  console.warn(`${url}: ${res.ok ? text.slice(0, 120).replace(/\s+/g, ' ') : `HTTP ${res.status}`}, retrying…`);
  await new Promise((r) => setTimeout(r, 5000 * 2 ** attempt));
}
if (!json) throw new Error('Overpass is unavailable, try again later');
writeFileSync(new URL('./.cache/osm.json', import.meta.url), JSON.stringify(json));
console.log(`elements: ${json.elements.length}`);
