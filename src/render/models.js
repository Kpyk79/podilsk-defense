// Low-poly vehicle, drone and missile models built from primitives (no external assets).
import * as THREE from 'three';
import { softDot } from './textures.js';

export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.3, ...o });
export const OLIVE = mat('#4b5233', { roughness: 0.8 });
export const DARK = mat('#22251f', { roughness: 0.7 });
export const TIRE = mat('#151515', { roughness: 0.95, metalness: 0 });
export const GLASS = mat('#1c2a33', { roughness: 0.1, metalness: 0.6 });
export const STEEL = mat('#3a3c3e', { metalness: 0.8, roughness: 0.35 });
const dot = softDot();

export function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
}
export function cyl(r, len, m, axis = 'z', seg = 10) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  return new THREE.Mesh(g, m);
}
export function shadows(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}
export function wheels(group, length, width, n) {
  for (let i = 0; i < n; i++) {
    for (const side of [-1, 1]) {
      const w = cyl(0.45, 0.35, TIRE, 'x', 12);
      w.position.set((side * width) / 2, 0.45, -length / 2 + 0.9 + (i * (length - 1.8)) / Math.max(1, n - 1));
      group.add(w);
    }
  }
}

/** Marker that stays the same size on screen so small targets are visible on phones too. */
export function screenMarker(color, size = 0.035) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.9 }));
  s.scale.setScalar(size);
  s.renderOrder = 10;
  return s;
}

export function shahedModel() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.6); shape.lineTo(1.25, -1.5); shape.lineTo(-1.25, -1.5); shape.closePath();
  const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(-Math.PI / 2), mat('#2b2d2c', { roughness: 0.75 }));
  wing.position.y = -0.04;
  g.add(wing);
  const body = cyl(0.22, 3.2, mat('#3a3c38'));
  body.rotation.x = 0;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 10).rotateX(-Math.PI / 2), mat('#3a3c38'));
  nose.position.z = -1.85;
  g.add(nose);
  for (const s of [-1, 1]) g.add(box(0.05, 0.6, 0.6, mat('#2b2d2c'), s * 1.2, 0.3, 1.2));
  const prop = box(1.1, 0.06, 0.08, DARK, 0, 0, 1.65);
  g.add(prop);
  g.userData.prop = prop;
  // the nose points to -z: aim it with obj.lookAt(pos - dir), Object3D.lookAt turns +z to the point
  return shadows(g);
}

export function cruiseMissileModel() {
  const g = new THREE.Group();
  const white = mat('#c8ccc8', { metalness: 0.4 });
  g.add(cyl(0.38, 6.5, white, 'z', 14));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.1, 14).rotateX(-Math.PI / 2), white);
  nose.position.z = -3.8;
  g.add(nose);
  g.add(box(3.2, 0.05, 0.7, white, 0, -0.1, -0.3));
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const fin = box(0.05, 0.6, 0.5, white, 0, 0.45, 3);
    fin.position.applyAxisAngle(new THREE.Vector3(0, 0, 1), r);
    fin.rotation.z = r;
    g.add(fin);
  }
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#ffb060', blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.scale.set(2.2, 2.2, 1);
  flame.position.z = 3.6;
  g.add(flame);
  return shadows(g);
}

export function interceptorModel() {
  const g = new THREE.Group();
  const white = mat('#e6e6e0');
  g.add(cyl(0.12, 3.4, white, 'z', 8));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 8).rotateX(-Math.PI / 2), white);
  nose.position.z = -1.95;
  g.add(nose);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#ffd08a', blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.scale.set(3, 3, 1);
  flame.position.z = 2;
  g.add(flame);
  return g;
}

/** Pickup truck with twin machine gun. Returns { root, yaw, pitch, muzzle }. */
export function mgTruckModel() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.add(box(1.9, 0.8, 5, OLIVE, 0, 0.95, 0));
  body.add(box(1.85, 0.9, 1.8, OLIVE, 0, 1.75, -1.2));
  body.add(box(1.7, 0.55, 0.05, GLASS, 0, 1.85, -2.11));
  wheels(body, 4.4, 1.9, 2);
  root.add(body);
  const yaw = new THREE.Group();
  yaw.position.set(0, 1.4, 1.2);
  yaw.add(cyl(0.18, 1.1, DARK, 'y'));
  const pitch = new THREE.Group();
  pitch.position.y = 0.7;
  pitch.add(box(0.5, 0.35, 0.9, DARK));
  for (const s of [-0.12, 0.12]) {
    const barrel = cyl(0.05, 1.8, STEEL);
    barrel.position.set(s, 0.05, -1.2);
    pitch.add(barrel);
  }
  pitch.add(box(0.9, 0.7, 0.05, OLIVE, 0, 0.2, 0.15)); // gun shield
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.05, -2.1);
  pitch.add(muzzle);
  yaw.add(pitch);
  root.add(yaw);
  return { root: shadows(root), yaw, pitch, muzzle };
}

/** Launcher truck with 4 canisters and a radar truck next to it. */
export function samModel() {
  const root = new THREE.Group();
  const truck = new THREE.Group();
  truck.add(box(2.5, 1.1, 9, OLIVE, 0, 1.3, 0));
  truck.add(box(2.4, 1.3, 2.2, OLIVE, 0, 2.2, -3.4));
  truck.add(box(2.2, 0.6, 0.05, GLASS, 0, 2.4, -4.51));
  wheels(truck, 8.4, 2.4, 4);
  root.add(truck);
  const yaw = new THREE.Group();
  yaw.position.set(0, 2, 1.5);
  yaw.add(cyl(0.9, 0.4, DARK, 'y', 16));
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.6, 1.5);
  const tubes = new THREE.Group();
  for (const x of [-0.45, 0.45]) for (const y of [0.35, 1.05]) {
    const t = cyl(0.32, 6, OLIVE, 'z', 12);
    t.position.set(x, y, -3);
    tubes.add(t);
  }
  pitch.add(tubes);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.7, -6.2);
  pitch.add(muzzle);
  yaw.add(pitch);
  root.add(yaw);

  const radar = new THREE.Group();
  radar.position.set(7, 0, 2);
  radar.add(box(2.4, 1.2, 6, OLIVE, 0, 1.3, 0));
  wheels(radar, 5.6, 2.4, 3);
  const mast = cyl(0.12, 3, STEEL, 'y');
  mast.position.set(0, 3.4, 1);
  radar.add(mast);
  const dish = new THREE.Group();
  dish.position.set(0, 5, 1);
  dish.add(box(3.6, 1.6, 0.15, mat('#5a6048')));
  radar.add(dish);
  root.add(radar);
  return { root: shadows(root), yaw, pitch, muzzle, dish };
}

/** Translucent ring showing a weapon's reach on the ground. */
export function rangeRing(radius, color = '#7fd0ff') {
  const g = new THREE.RingGeometry(radius - Math.max(2, radius * 0.006), radius, 128).rotateX(-Math.PI / 2);
  // drawn over the relief (no depth test): on hills a flat ring would otherwise vanish into slopes
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.05, depthWrite: false, depthTest: false }));
  const grp = new THREE.Group();
  grp.add(m, fill);
  grp.position.y = 0.5;
  grp.renderOrder = 5;
  return grp;
}
