// Low-poly but recognisable cars and people for instanced street traffic.
// Parts carry a vertex colour and a "paint" flag: painted parts take the per-instance colour
// (car body, clothes), the rest keep their own (glass, tyres, skin, lamps).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { QUALITY } from '../quality.js';

function part(geo, color, paint = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const c = new THREE.Color(color);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  g.setAttribute('paint', new THREE.Float32BufferAttribute(new Float32Array(n).fill(paint), 1));
  g.deleteAttribute('uv');
  return g;
}
const boxAt = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Box whose top face is narrower front/back: a car cabin with raked windscreens. */
function cabin(w, h, d, rakeF, rakeB, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) {
      if (p.getZ(i) < 0) p.setZ(i, p.getZ(i) + rakeF);
      else p.setZ(i, p.getZ(i) - rakeB);
      p.setX(i, p.getX(i) * 0.92);
    }
  }
  g.computeVertexNormals();
  return g.translate(x, y, z);
}

const TYRE = '#161616', RIM = '#9a9c9e', GLASS = '#1b252c', TRIM = '#2a2c2e', LAMP = '#f2efe2', REAR = '#8a1a14';

function wheelsAt(len, track, r = 0.33, axles = [0.32, -0.34]) {
  const out = [];
  for (const k of axles) for (const s of [-1, 1]) {
    // weak devices: hexagonal tyres and no rims (wheels were ~3/4 of a car's triangles)
    out.push(part(new THREE.CylinderGeometry(r, r, 0.24, QUALITY.lite ? 6 : 12).rotateZ(Math.PI / 2).translate((s * track) / 2, r, k * len), TYRE));
    if (!QUALITY.lite) out.push(part(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.26, 8).rotateZ(Math.PI / 2).translate((s * track) / 2, r, k * len), RIM));
  }
  return out;
}

/** Car variants. Each: { geo, len, lamps: [front z, rear z, lamp y, half width] }. Models face -z. */
export function carVariants() {
  const sedan = () => {
    const L = 4.5, W = 1.78;
    return [
      part(boxAt(W, 0.62, L, 0, 0.62, 0), '#ffffff', 1),
      part(cabin(W * 0.96, 0.55, 2.4, 0.45, 0.35, 0, 1.2, 0.15), '#ffffff', 1),
      part(cabin(W * 0.98, 0.46, 2.32, 0.42, 0.33, 0, 1.19, 0.15), GLASS),
      part(boxAt(W + 0.04, 0.18, 0.18, 0, 0.4, -L / 2), TRIM), part(boxAt(W + 0.04, 0.18, 0.18, 0, 0.4, L / 2), TRIM),
      part(boxAt(0.42, 0.12, 0.05, -0.6, 0.78, -L / 2 - 0.01), LAMP), part(boxAt(0.42, 0.12, 0.05, 0.6, 0.78, -L / 2 - 0.01), LAMP),
      part(boxAt(0.38, 0.12, 0.05, -0.62, 0.8, L / 2 + 0.01), REAR), part(boxAt(0.38, 0.12, 0.05, 0.62, 0.8, L / 2 + 0.01), REAR),
      ...wheelsAt(L, W - 0.1),
    ];
  };
  const hatch = () => {
    const L = 3.95, W = 1.72;
    return [
      part(boxAt(W, 0.64, L, 0, 0.62, 0), '#ffffff', 1),
      part(cabin(W * 0.96, 0.6, 2.5, 0.55, 0.1, 0, 1.24, 0.42), '#ffffff', 1),
      part(cabin(W * 0.98, 0.5, 2.42, 0.52, 0.12, 0, 1.23, 0.42), GLASS),
      part(boxAt(W + 0.04, 0.18, 0.16, 0, 0.4, -L / 2), TRIM), part(boxAt(W + 0.04, 0.18, 0.16, 0, 0.4, L / 2), TRIM),
      part(boxAt(0.36, 0.12, 0.05, -0.58, 0.8, -L / 2 - 0.01), LAMP), part(boxAt(0.36, 0.12, 0.05, 0.58, 0.8, -L / 2 - 0.01), LAMP),
      part(boxAt(0.3, 0.16, 0.05, -0.62, 1.0, L / 2 + 0.01), REAR), part(boxAt(0.3, 0.16, 0.05, 0.62, 1.0, L / 2 + 0.01), REAR),
      ...wheelsAt(L, W - 0.1, 0.31),
    ];
  };
  const suv = () => {
    const L = 4.7, W = 1.9;
    return [
      part(boxAt(W, 0.8, L, 0, 0.82, 0), '#ffffff', 1),
      part(cabin(W * 0.97, 0.7, 3.2, 0.35, 0.08, 0, 1.56, 0.35), '#ffffff', 1),
      part(cabin(W * 0.99, 0.56, 3.1, 0.33, 0.1, 0, 1.55, 0.35), GLASS),
      part(boxAt(W * 0.85, 0.06, 1.8, 0, 1.94, 0.4), TRIM), // roof rails
      part(boxAt(W + 0.06, 0.24, 0.2, 0, 0.5, -L / 2), TRIM), part(boxAt(W + 0.06, 0.24, 0.2, 0, 0.5, L / 2), TRIM),
      part(boxAt(0.42, 0.14, 0.05, -0.64, 1.0, -L / 2 - 0.01), LAMP), part(boxAt(0.42, 0.14, 0.05, 0.64, 1.0, -L / 2 - 0.01), LAMP),
      part(boxAt(0.2, 0.36, 0.05, -0.8, 1.2, L / 2 + 0.01), REAR), part(boxAt(0.2, 0.36, 0.05, 0.8, 1.2, L / 2 + 0.01), REAR),
      ...wheelsAt(L, W - 0.1, 0.38),
    ];
  };
  const van = () => { // minibus ("маршрутка")
    const L = 6, W = 2;
    return [
      part(boxAt(W, 1.95, L - 0.9, 0, 1.45, 0.45), '#ffffff', 1),
      part(cabin(W, 1.2, 1.1, 0.5, 0, 0, 1.05, -L / 2 + 0.55), '#ffffff', 1),
      part(cabin(W * 1.01, 0.6, 1.0, 0.45, 0, 0, 1.4, -L / 2 + 0.6), GLASS),
      part(boxAt(W + 0.02, 0.5, L - 1.4, 0, 1.75, 0.6), GLASS), // side windows band
      part(boxAt(W * 0.98, 1.85, L - 1.0, 0, 1.45, 0.45), '#ffffff', 1),
      part(boxAt(0.36, 0.14, 0.05, -0.7, 0.85, -L / 2 - 0.01), LAMP), part(boxAt(0.36, 0.14, 0.05, 0.7, 0.85, -L / 2 - 0.01), LAMP),
      part(boxAt(0.18, 0.4, 0.05, -0.86, 1.0, L / 2 + 0.01), REAR), part(boxAt(0.18, 0.4, 0.05, 0.86, 1.0, L / 2 + 0.01), REAR),
      ...wheelsAt(L, W - 0.1, 0.36, [0.3, -0.33]),
    ];
  };
  const truck = () => {
    const L = 7.2, W = 2.3;
    return [
      part(boxAt(W, 1.6, 1.9, 0, 1.6, -L / 2 + 0.95), '#ffffff', 1), // cab
      part(boxAt(W * 0.96, 0.7, 0.05, 0, 2.0, -L / 2 - 0.01), GLASS),
      part(boxAt(W + 0.1, 2.5, L - 2.2, 0, 2.15, 1.0), '#d9d6cc'), // cargo box
      part(boxAt(1.2, 0.25, L, 0, 0.75, 0), TRIM), // frame
      part(boxAt(0.36, 0.16, 0.05, -0.8, 1.05, -L / 2 - 0.01), LAMP), part(boxAt(0.36, 0.16, 0.05, 0.8, 1.05, -L / 2 - 0.01), LAMP),
      part(boxAt(0.3, 0.16, 0.05, -0.9, 0.9, L / 2 + 0.01), REAR), part(boxAt(0.3, 0.16, 0.05, 0.9, 0.9, L / 2 + 0.01), REAR),
      ...wheelsAt(L, W - 0.2, 0.48, [0.36, -0.22, -0.36]),
    ];
  };
  return [
    { name: 'sedan', geo: mergeGeometries(sedan()), len: 4.5, share: 0.38 },
    { name: 'hatch', geo: mergeGeometries(hatch()), len: 3.95, share: 0.3 },
    { name: 'suv', geo: mergeGeometries(suv()), len: 4.7, share: 0.18 },
    { name: 'van', geo: mergeGeometries(van()), len: 6, share: 0.08 },
    { name: 'truck', geo: mergeGeometries(truck()), len: 7.2, share: 0.06 },
  ];
}

/** 12 m low-floor city bus (faces -z); painted body takes the per-instance livery colour. */
export function busGeometry() {
  const L = 12, W = 2.5;
  return mergeGeometries([
    part(boxAt(W, 2.55, L, 0, 1.65, 0), '#ffffff', 1), // body
    part(boxAt(W + 0.02, 1.0, L - 2.4, 0, 2.05, 0.6), GLASS), // side window band
    part(boxAt(W * 0.94, 1.5, 0.05, 0, 1.95, -L / 2 - 0.01), GLASS), // windscreen
    part(boxAt(W * 0.8, 0.7, 0.05, 0, 2.3, L / 2 + 0.01), GLASS), // rear window
    part(boxAt(W * 0.96, 0.25, L * 0.9, 0, 3.05, 0.2), '#d9dcdf'), // roof equipment
    part(boxAt(W + 0.03, 1.9, 1.1, 0, 1.35, -L / 2 + 1.6), '#2a2c2e'), // front door
    part(boxAt(W + 0.03, 1.9, 1.2, 0, 1.35, 0.4), '#2a2c2e'), // middle door
    part(boxAt(W * 0.7, 0.3, 0.05, 0, 3.0, -L / 2 - 0.02), '#f0b030'), // route sign
    part(boxAt(0.36, 0.16, 0.05, -0.85, 0.75, -L / 2 - 0.01), LAMP), part(boxAt(0.36, 0.16, 0.05, 0.85, 0.75, -L / 2 - 0.01), LAMP),
    part(boxAt(0.25, 0.4, 0.05, -1.0, 1.0, L / 2 + 0.01), REAR), part(boxAt(0.25, 0.4, 0.05, 1.0, 1.0, L / 2 + 0.01), REAR),
    ...wheelsAt(L, W - 0.2, 0.5, [-0.36, 0.27]),
  ]);
}

/** Person split into parts so the legs can swing: { body, leg } (leg pivots at the hip, y = 0). */
export function personParts() {
  const SKIN = '#d2a07c', HAIR = '#3a2a1e', SHOE = '#1d1b19';
  const body = mergeGeometries([
    part(new THREE.CylinderGeometry(0.19, 0.16, 0.62, 8).translate(0, 1.24, 0), '#ffffff', 1), // torso
    part(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 8).translate(0, 1.56, 0), '#ffffff', 1), // shoulders
    part(new THREE.CylinderGeometry(0.055, 0.05, 0.58, 6).rotateZ(0.08).translate(-0.24, 1.25, 0), '#ffffff', 1), // arms
    part(new THREE.CylinderGeometry(0.055, 0.05, 0.58, 6).rotateZ(-0.08).translate(0.24, 1.25, 0), '#ffffff', 1),
    part(new THREE.SphereGeometry(0.05, 6, 4).translate(-0.265, 0.95, 0), SKIN), part(new THREE.SphereGeometry(0.05, 6, 4).translate(0.265, 0.95, 0), SKIN),
    part(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 6).translate(0, 1.63, 0), SKIN), // neck
    part(new THREE.SphereGeometry(0.11, 10, 8).scale(1, 1.15, 1.05).translate(0, 1.76, 0), SKIN), // head
    part(new THREE.SphereGeometry(0.115, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.79, 0.01), HAIR),
    part(new THREE.CylinderGeometry(0.17, 0.15, 0.14, 8).translate(0, 0.88, 0), '#ffffff', 1), // hips (painted like trousers: close enough)
  ]);
  const leg = mergeGeometries([
    part(new THREE.CylinderGeometry(0.075, 0.06, 0.82, 6).translate(0, -0.41, 0), '#ffffff', 1),
    part(new THREE.BoxGeometry(0.1, 0.07, 0.24).translate(0, -0.84, -0.05), SHOE),
  ]);
  return { body, leg };
}

/** Standard material where the per-instance colour only tints parts with paint = 1. */
export function paintedMaterial(opts = {}) {
  // lite presets: Lambert straight away (liteMaterials skips patched shaders like this one), without the PBR options
  const { roughness, metalness, ...plain } = opts;
  const m = QUALITY.lite ? new THREE.MeshLambertMaterial({ vertexColors: true, ...plain }) : new THREE.MeshStandardMaterial({ vertexColors: true, ...opts });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float paint;')
      // the stock chunk multiplies every vertex by the instance colour; undo that where paint = 0
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.xyz *= mix(1.0 / max(instanceColor.xyz, vec3(0.001)), vec3(1.0), paint);
        #endif`);
  };
  return m;
}
