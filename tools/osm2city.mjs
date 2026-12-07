// Converts Overpass JSON (`out geom`) into public/city.json used by the game.
// Usage: node tools/osm2city.mjs tools/.cache/osm.json public/city.json
// Coordinates: metres, origin = town centre, +x east, +z south (three.js ground plane).
import { readFileSync, writeFileSync } from 'node:fs';

const LAT0 = 47.7497, LON0 = 29.5305;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const KZ = 110540;

const ROAD_W = {
  motorway: 16, trunk: 14, primary: 12, secondary: 10, tertiary: 9, residential: 7, unclassified: 7,
  living_street: 6, service: 4.5, pedestrian: 5, track: 3.5, footway: 2,
};
// links take their parent's class; all walking paths are footways
const ROAD_ALIAS = {
  motorway_link: 'motorway', trunk_link: 'trunk', primary_link: 'primary', secondary_link: 'secondary', tertiary_link: 'tertiary',
  path: 'footway', steps: 'footway', pedestrian: 'footway', cycleway: 'footway',
};
const UNPAVED = new Set(['unpaved', 'dirt', 'ground', 'gravel', 'compacted', 'fine_gravel', 'sand', 'grass', 'earth', 'mud']);
// Local knowledge that OSM lacks (checked on the ground / satellite).
const PAVED = new Set([550143726, 191157155]); // asphalt, not dirt: the lane along the Sportyvna sports ground; the lane south off Kotsiubynskoho
const PAVED_STREETS = new Set(['Одеська вулиця', 'Львівська вулиця', 'провулок Новоселів']);
// streets OSM leaves unconnected: [kind, [[lat, lon], …]]
const EXTRA_ROADS = [
  // the street from Kolosok kindergarten runs on straight east to the street at the top, instead of bending to Kotsiubynskoho
  ['residential', [[47.7359077, 29.5549735], [47.7364930, 29.5576710]]],
];
const EXTRA_GREENS = [
  // sports ground between Sportyvna and Pivnichna streets: grass field with a football pitch
  ['stadium', [[47.735399, 29.559839], [47.735471, 29.560668], [47.733315, 29.561563], [47.733126, 29.560467]]],
  ['treerow', [[47.735866, 29.560534], [47.735911, 29.560855], [47.733126, 29.561737], [47.733081, 29.561429]]], // tree belt along its east side
  ['pitch', [[47.734591, 29.560126], [47.734712, 29.560909], [47.733835, 29.561209], [47.733714, 29.560427]], 'soccer'],
  // park around the Holodomor memorial on Soborna street
  ['park', [[47.723569,29.549835], [47.722868,29.549827], [47.722422,29.551066], [47.722553,29.551376], [47.723101,29.551485]]],
  // birches between Uspenska street and the church fence at no. 17
  ['treerow', [[47.757678, 29.535222], [47.75773, 29.535616], [47.757708, 29.535622], [47.757655, 29.535228]]],
];
const H_BY_TYPE = {
  apartments: 15, industrial: 9, warehouse: 8, commercial: 9, retail: 6, school: 10, hospital: 12,
  church: 14, cathedral: 18, bleachers: 5, garage: 2.8, garages: 2.8, shed: 2.6, hut: 3, kindergarten: 7, train_station: 9,
};
const GREEN = {
  forest: 'forest', wood: 'forest', scrub: 'scrub', grass: 'grass', grassland: 'grass', meadow: 'grass',
  farmland: 'farm', orchard: 'orchard', vineyard: 'orchard', park: 'park', garden: 'park', pitch: 'pitch',
  stadium: 'stadium', track: 'track', sports_centre: 'stadium', cemetery: 'cemetery', allotments: 'orchard', residential: 'yard', industrial: 'industrial', retail: 'market',
  recreation_ground: 'park', village_green: 'park', playground: 'park',
};

/** Outer rings of an Overpass multipolygon relation (`out geom`): member ways joined end to end. */
export function relationRings(members) {
  const key = (p) => `${p.lat},${p.lon}`;
  const parts = members.filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry?.length > 1).map((m) => [...m.geometry]);
  const rings = [];
  while (parts.length) {
    let cur = parts.shift();
    for (let guard = 0; key(cur[0]) !== key(cur[cur.length - 1]) && guard < 500; guard++) {
      const end = key(cur[cur.length - 1]);
      const i = parts.findIndex((p) => key(p[0]) === end || key(p[p.length - 1]) === end);
      if (i < 0) break; // open ring in the data: close it as is
      const next = parts.splice(i, 1)[0];
      cur = cur.concat(key(next[0]) === end ? next.slice(1) : next.reverse().slice(1));
    }
    if (cur.length >= 4) rings.push(cur);
  }
  return rings;
}

const r1 = (v) => Math.round(v * 10) / 10;
const toXZ = (p) => [r1((p.lon - LON0) * KX), r1(-(p.lat - LAT0) * KZ)];

function signedArea(flat) {
  let a = 0;
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length;
    a += flat[i] * flat[j + 1] - flat[j] * flat[i + 1];
  }
  return a / 2;
}

function ring(geom) {
  const pts = geom.map(toXZ);
  if (pts.length > 1) {
    const [a, b] = [pts[0], pts[pts.length - 1]];
    if (a[0] === b[0] && a[1] === b[1]) pts.pop();
  }
  let flat = pts.flat();
  if (signedArea(flat) < 0) {
    const rev = [];
    for (let i = flat.length - 2; i >= 0; i -= 2) rev.push(flat[i], flat[i + 1]);
    flat = rev;
  }
  return flat;
}

function height(t, id) {
  const lv = parseFloat(t['building:levels']);
  if (Number.isFinite(lv) && lv > 0) return r1(lv * 3.1 + 1);
  const h = parseFloat(t.height);
  if (Number.isFinite(h) && h > 0) return r1(h);
  return H_BY_TYPE[t.building] ?? 4 + (id % 5) * 0.7;
}

/** Map category of a named OSM feature (shown as a labelled pin in the game), or null. */
export function placeKind(t) {
  if (!t.name) return null;
  if (t.amenity === 'hospital' || t.amenity === 'clinic' || t.amenity === 'doctors' || t.healthcare) return 'health';
  if (t.amenity === 'pharmacy' || t.shop === 'chemist') return 'pharmacy';
  if (t.amenity === 'school' || t.amenity === 'college' || t.amenity === 'university') return 'school';
  if (t.amenity === 'kindergarten') return 'kindergarten';
  if (t.amenity === 'police') return 'police';
  if (t.amenity === 'fire_station') return 'fire';
  if (t.amenity === 'bank' || t.amenity === 'atm' || t.amenity === 'payment_terminal' || t.shop === 'pawnbroker') return 'bank';
  if (t.amenity === 'fuel') return 'fuel';
  if (t.amenity === 'post_office') return 'post';
  if (t.amenity === 'place_of_worship') return 'church';
  if (t.amenity === 'townhall' || t.office) return 'office';
  if (['cafe', 'bar', 'restaurant', 'fast_food', 'pub'].includes(t.amenity)) return 'food';
  if (t.tourism === 'hotel' || t.tourism === 'apartment' || t.tourism === 'guest_house') return 'hotel';
  if (t.historic || t.tourism === 'artwork' || t.tourism === 'attraction') return 'memorial';
  if (t.railway === 'station') return 'station';
  if (t.shop || t.amenity === 'marketplace' || t.landuse === 'retail') return 'shop';
  if (t.amenity || t.tourism) return 'other';
  return null;
}

/** Street-name anchors: one per short street, every ~400 m along long ones, no repeats of a name closer than 220 m. */
export function streetLabels(named) {
  const out = [];
  for (const [name, flat] of named) {
    const segs = [];
    let len = 0;
    for (let i = 2; i < flat.length; i += 2) {
      const l = Math.hypot(flat[i] - flat[i - 2], flat[i + 1] - flat[i - 1]);
      segs.push([len, l, i]);
      len += l;
    }
    if (len < 80) continue;
    const at = len < 500 ? [len / 2] : Array.from({ length: Math.floor((len - 200) / 400) + 1 }, (_, k) => 200 + k * 400);
    for (const d of at) {
      const [s0, l, i] = segs.find(([s, sl]) => d <= s + sl) ?? segs[segs.length - 1];
      const f = l ? (d - s0) / l : 0;
      const x = r1(flat[i - 2] + (flat[i] - flat[i - 2]) * f), z = r1(flat[i - 1] + (flat[i + 1] - flat[i - 1]) * f);
      if (out.some(([n, ox, oz]) => n === name && Math.hypot(ox - x, oz - z) < 220)) continue;
      out.push([name, x, z]);
    }
  }
  return out;
}

/** Param t along segment a→b where it crosses segment c→d, or null. */
function crossT(ax, az, bx, bz, cx, cz, dx, dz) {
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/**
 * Footways that cross a whole rail yard are footbridges even when OSM does not tag them: a path segment over
 * 5+ separate tracks becomes a deck from the first to the last track, plus a few metres each side.
 */
export function yardFootbridges(footways, rails, minTracks = 5, margin = 5) {
  const out = [];
  for (const [, width, f] of footways) {
    for (let i = 2; i < f.length; i += 2) {
      const [ax, az, bx, bz] = [f[i - 2], f[i - 1], f[i], f[i + 1]];
      const ts = new Map();
      rails.forEach((r, ri) => {
        for (let j = 2; j < r.length; j += 2) {
          const t = crossT(ax, az, bx, bz, r[j - 2], r[j - 1], r[j], r[j + 1]);
          if (t != null) ts.set(ri, t);
        }
      });
      if (ts.size < minTracks) continue;
      const L = Math.hypot(bx - ax, bz - az), m = margin / L, v = [...ts.values()];
      const t0 = Math.max(0, Math.min(...v) - m), t1 = Math.min(1, Math.max(...v) + m);
      out.push([width, [ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1].map(r1), 1]);
    }
  }
  return out;
}

export function convert(osm) {
  const out = { buildings: [], roads: [], rails: [], water: [], rivers: [], greens: [], streets: [], places: [], bridges: [] };
  const named = [];
  for (const e of osm.elements) {
    const t = e.tags ?? {};
    const pk = placeKind(t);
    if (pk) {
      const g = e.type === 'node' ? [e] : e.geometry ?? (e.bounds && [{ lat: (e.bounds.minlat + e.bounds.maxlat) / 2, lon: (e.bounds.minlon + e.bounds.maxlon) / 2 }]) ?? [];
      if (g.length) {
        const pts = g.map(toXZ);
        const x = r1(pts.reduce((s, p) => s + p[0], 0) / pts.length), z = r1(pts.reduce((s, p) => s + p[1], 0) / pts.length);
        if (!out.places.some(([k, n, px, pz]) => n === t.name && Math.hypot(px - x, pz - z) < 60)) out.places.push([pk, t.name.slice(0, 40), x, z]);
      }
    }
    if (e.type === 'relation') {
      const kind = GREEN[t.landuse] ?? GREEN[t.leisure] ?? GREEN[t.natural];
      for (const r of e.members ? relationRings(e.members) : []) {
        const flat = ring(r);
        if (flat.length < 6) continue;
        if (t.building) out.buildings.push([height(t, e.id), t.building, flat]);
        else if (t.natural === 'water') out.water.push(flat);
        else if (kind) out.greens.push([kind, flat]);
      }
      continue;
    }
    const g = e.geometry;
    if (!g || g.length < 2) continue;
    const closed = g.length >= 4 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
    if (t.leisure === 'bleachers' && closed) { // stands: drawn as low buildings
      const flat = ring(g);
      if (flat.length >= 6) out.buildings.push([H_BY_TYPE.bleachers, 'bleachers', flat]);
    } else if (t.building && closed) {
      const flat = ring(g);
      if (flat.length >= 6) out.buildings.push([height(t, e.id), t.building, flat]);
    } else if (t.natural === 'water' && closed) {
      out.water.push(ring(g));
    } else if (t.waterway) {
      out.rivers.push([t.waterway === 'river' ? 22 : 5, g.map(toXZ).flat()]);
    } else if (t.railway === 'rail') {
      out.rails.push(g.map(toXZ).flat());
    } else if (t.highway && ROAD_W[ROAD_ALIAS[t.highway] ?? t.highway] && t.area !== 'yes') {
      const kind = ROAD_ALIAS[t.highway] ?? t.highway;
      const road = [kind, ROAD_W[kind], g.map(toXZ).flat()];
      if (UNPAVED.has(t.surface) && !PAVED.has(e.id) && !PAVED_STREETS.has(t.name)) road.push(1); // 4th field: unpaved
      out.roads.push(road);
      if (t.bridge && t.bridge !== 'no' && t.highway !== 'steps') out.bridges.push(kind === 'footway' ? [ROAD_W[kind], road[2], 1] : [ROAD_W[kind], road[2]]); // [width, flat, foot?]
      if (t.name && t.highway !== 'footway') named.push([t.name, road[2]]);
    } else if (closed) {
      const kind = GREEN[t.landuse] ?? GREEN[t.leisure] ?? GREEN[t.natural];
      if (kind) out.greens.push(kind === 'pitch' && t.sport ? [kind, ring(g), t.sport] : [kind, ring(g)]);
    }
  }
  for (const [kind, pts, sport] of EXTRA_GREENS) {
    const flat = pts.flatMap(([lat, lon]) => toXZ({ lat, lon }));
    out.greens.push(sport ? [kind, flat, sport] : [kind, flat]);
  }
  for (const [kind, pts] of EXTRA_ROADS) out.roads.push([kind, ROAD_W[kind], pts.flatMap(([lat, lon]) => toXZ({ lat, lon }))]);
  const tagged = new Set(out.bridges.map((b) => b[1]));
  out.bridges.push(...yardFootbridges(out.roads.filter((r) => r[0] === 'footway' && !tagged.has(r[2])), out.rails));
  out.streets = streetLabels(named);
  if (!out.buildings.length || !out.roads.length) throw new Error('No buildings/roads parsed — wrong input?');
  return out;
}

function centroidOf(flat) {
  let x = 0, z = 0;
  for (let i = 0; i < flat.length; i += 2) { x += flat[i]; z += flat[i + 1]; }
  return [x / (flat.length / 2), z / (flat.length / 2)];
}

function inside(x, z, flat) {
  let c = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const xi = flat[i], zi = flat[i + 1], xj = flat[j], zj = flat[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/**
 * Adds Microsoft ML building footprints (ODbL) that OSM is missing, mostly private houses.
 * Input: the quadkey .csv.gz from https://github.com/microsoft/GlobalMLBuildingFootprints.
 */
export function addMicrosoftBuildings(out, lines, bounds) {
  const CELL = 30, grid = new Map();
  const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  for (const [, , flat] of out.buildings) {
    for (let i = 0; i < flat.length; i += 2) {
      const k = key(flat[i], flat[i + 1]);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(flat);
    }
  }
  const overlapsOsm = (flat) => {
    const [cx, cz] = centroidOf(flat);
    const seen = new Set();
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (const o of grid.get(`${Math.floor(cx / CELL) + dx},${Math.floor(cz / CELL) + dz}`) ?? []) {
        if (seen.has(o)) continue;
        seen.add(o);
        if (inside(cx, cz, o)) return true;
        const [ox, oz] = centroidOf(o);
        if (inside(ox, oz, flat)) return true;
      }
    }
    return false;
  };
  let added = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    const f = JSON.parse(line);
    const conf = f.properties.confidence;
    if (conf >= 0 && conf < 0.6) continue; // -1 means "not scored", keep those
    const ring = f.geometry.coordinates[0];
    const [lon, lat] = ring[0];
    if (lat < bounds.s || lat > bounds.n || lon < bounds.w || lon > bounds.e) continue;
    const flat = ringFromLonLat(ring);
    if (flat.length < 6 || overlapsOsm(flat)) continue;
    const area = Math.abs(signedArea(flat));
    if (area < 8) continue;
    const id = Math.round(Math.abs(flat[0] * 7 + flat[1] * 13));
    const h = f.properties.height > 0 ? r1(f.properties.height)
      : area < 25 ? 2.7 // sheds, summer kitchens, garages
      : area > 300 ? 7 + (id % 4) // farm buildings / small workshops
      : 3.6 + (id % 5) * 0.6; // one-storey private houses
    out.buildings.push([h, area < 25 ? 'shed' : 'house', flat]);
    added++;
  }
  return added;
}

const ringFromLonLat = (ring) => reorder(ring.map(([lon, lat]) => toXZ({ lat, lon })));

function reorder(pts) {
  const [a, b] = [pts[0], pts[pts.length - 1]];
  if (pts.length > 1 && a[0] === b[0] && a[1] === b[1]) pts.pop();
  let flat = pts.flat();
  if (signedArea(flat) < 0) {
    const rev = [];
    for (let i = flat.length - 2; i >= 0; i -= 2) rev.push(flat[i], flat[i + 1]);
    flat = rev;
  }
  return flat;
}

if (process.argv[1]?.endsWith('osm2city.mjs')) {
  const [src, dst, ...msFiles] = process.argv.slice(2);
  const out = convert(JSON.parse(readFileSync(src, 'utf8')));
  if (msFiles.length) {
    const { gunzipSync } = await import('node:zlib');
    const lines = msFiles.flatMap((f) => gunzipSync(readFileSync(f)).toString('utf8').split('\n'));
    const added = addMicrosoftBuildings(out, lines, { s: 47.7043, n: 47.7812, w: 29.4868, e: 29.5727 });
    console.log(`Microsoft footprints added: ${added}`);
  }
  writeFileSync(dst, JSON.stringify(out));
  console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
}
