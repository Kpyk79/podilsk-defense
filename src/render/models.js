// Low-poly vehicle, drone and missile models built from primitives (no external assets).
import * as THREE from 'three';
import { softDot } from './textures.js';
import { mergeByMaterial } from './mergeStatic.js';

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

const DRONE_GREY = mat('#34373a', { roughness: 0.7 }), DRONE_DARK = mat('#1f2224', { roughness: 0.7 });
const MISSILE_WHITE = mat('#c8ccc8', { metalness: 0.4 }), MISSILE_GREY = mat('#8a8f8c', { metalness: 0.5 });
const flameMat = () => new THREE.SpriteMaterial({ map: dot, color: '#ffb060', blending: THREE.AdditiveBlending, depthWrite: false });

function deltaWing(span, root, m, y = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(0, root * 0.55); shape.lineTo(span / 2, -root * 0.45); shape.lineTo(span / 2 - 0.25, -root * 0.5);
  shape.lineTo(-span / 2 + 0.25, -root * 0.5); shape.lineTo(-span / 2, -root * 0.45); shape.closePath();
  const w = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(-Math.PI / 2), m);
  w.position.y = y;
  return w;
}
function body(r, len, m, noseLen, seg = 12) {
  const g = new THREE.Group();
  g.add(cyl(r, len, m, 'z', seg));
  const nose = new THREE.Mesh(new THREE.SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, noseLen / r), m);
  nose.position.z = -len / 2;
  g.add(nose);
  return g;
}

// Models face -z; aim them with obj.lookAt(pos - dir) since Object3D.lookAt turns +z to the point.
// The spinning propeller, if any, is the child named 'prop'.

/** Герань-2 / Shahed-136: cropped delta wing with winglets, rear pusher propeller. */
function geran2() {
  const g = new THREE.Group();
  g.add(deltaWing(2.5, 3.1, DRONE_GREY, -0.04));
  g.add(body(0.24, 3.1, DRONE_GREY, 0.5));
  for (const s of [-1, 1]) g.add(box(0.05, 0.62, 0.55, DRONE_DARK, s * 1.22, 0.25, 1.1)); // winglets
  g.add(cyl(0.16, 0.35, DRONE_DARK).translateZ(1.7)); // engine
  const prop = box(1.15, 0.07, 0.08, DRONE_DARK, 0, 0, 1.92);
  prop.name = 'prop';
  g.add(prop);
  return g;
}

/** Jet Geran: same airframe, turbojet pod on the back instead of the propeller; the -5 is sleeker with swept wings. */
function jetGeran(big) {
  const g = new THREE.Group();
  const m = big ? mat('#2a2d30', { roughness: 0.55, metalness: 0.4 }) : DRONE_GREY;
  if (big) {
    g.add(body(0.32, 4.4, m, 0.9));
    const wing = deltaWing(3.0, 1.5, m, 0);
    wing.position.z = 0.4;
    g.add(wing);
    const tail = deltaWing(1.4, 0.8, m, 0);
    tail.position.z = 1.9;
    g.add(tail);
    g.add(box(0.05, 0.7, 0.7, m, 0, 0.4, 1.9));
  } else {
    g.add(deltaWing(2.5, 3.1, m, -0.04));
    g.add(body(0.24, 3.1, m, 0.5));
    for (const s of [-1, 1]) g.add(box(0.05, 0.62, 0.55, DRONE_DARK, s * 1.22, 0.25, 1.1));
  }
  const pod = cyl(0.2, 1.4, mat('#555a5c', { metalness: 0.7, roughness: 0.4 }), 'z', 10);
  pod.position.set(0, big ? 0.42 : 0.38, big ? 1.4 : 1.0);
  g.add(pod);
  const flame = new THREE.Sprite(flameMat());
  flame.scale.set(1.6, 1.6, 1);
  flame.position.set(0, pod.position.y, pod.position.z + 0.9);
  g.add(flame);
  return g;
}

/** Kh-101: long stealthy body, wings folded out mid-body, engine nacelle under the tail. */
function kh101() {
  const g = new THREE.Group();
  g.add(body(0.4, 6.6, MISSILE_GREY, 1.2, 14));
  g.add(box(4.2, 0.05, 0.55, MISSILE_GREY, 0, -0.05, -0.2));
  for (const r of [0, Math.PI / 2, -Math.PI / 2]) {
    const fin = box(0.05, 0.55, 0.5, MISSILE_GREY, 0, 0.42, 3.1);
    fin.position.applyAxisAngle(new THREE.Vector3(0, 0, 1), r);
    fin.rotation.z = r;
    g.add(fin);
  }
  g.add(cyl(0.22, 1.3, DRONE_DARK).translateY(-0.5).translateZ(2.4));
  const flame = new THREE.Sprite(flameMat());
  flame.scale.set(2.2, 2.2, 1);
  flame.position.set(0, -0.5, 3.3);
  g.add(flame);
  return g;
}

/** Banderol: a small cruise missile, white with straight wings and an X tail. */
function banderol() {
  const g = new THREE.Group();
  g.add(body(0.26, 3.8, MISSILE_WHITE, 0.6, 12));
  g.add(box(2.4, 0.04, 0.4, MISSILE_WHITE, 0, 0, 0));
  for (const r of [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) {
    const fin = box(0.04, 0.45, 0.35, MISSILE_WHITE, 0, 0.3, 1.75);
    fin.position.applyAxisAngle(new THREE.Vector3(0, 0, 1), r);
    fin.rotation.z = r;
    g.add(fin);
  }
  const flame = new THREE.Sprite(flameMat());
  flame.scale.set(1.5, 1.5, 1);
  flame.position.z = 2.2;
  g.add(flame);
  return g;
}

/** Attack FPV quad with a strapped-on RPG warhead; the fibre version carries a spool. */
function fpvQuad(fiber) {
  const g = new THREE.Group();
  g.add(box(0.3, 0.1, 0.4, DRONE_DARK));
  const prop = new THREE.Group();
  prop.name = 'prop';
  for (const [x, z] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
    const arm = box(0.04, 0.03, 0.42, DRONE_DARK, x / 2, 0, z / 2);
    arm.rotation.y = Math.atan2(x, z);
    g.add(arm);
    prop.add(box(0.32, 0.01, 0.03, mat('#777'), x, 0.05, z));
  }
  g.add(prop);
  g.add(cyl(0.06, 0.55, mat('#4b5233'), 'z', 8).translateY(-0.08).translateZ(-0.35)); // RPG warhead
  if (fiber) g.add(cyl(0.12, 0.18, mat('#d8d0b0'), 'x', 10).translateY(0.12).translateZ(0.12)); // fibre spool
  g.scale.setScalar(1.6);
  return g;
}

/** Molniya: a small high-wing plane with twin tail booms and a pusher propeller. */
function molniya() {
  const g = new THREE.Group();
  g.add(box(0.28, 0.26, 1.5, DRONE_DARK));
  g.add(box(2.4, 0.04, 0.32, DRONE_DARK, 0, 0.15, -0.1)); // wing
  for (const x of [-0.35, 0.35]) {
    g.add(box(0.05, 0.05, 1.1, DRONE_DARK, x, 0.12, 0.6)); // tail booms
    g.add(box(0.04, 0.3, 0.2, DRONE_DARK, x, 0.27, 1.1)); // fins
  }
  g.add(box(0.75, 0.03, 0.18, DRONE_DARK, 0, 0.27, 1.1)); // tailplane
  g.add(cyl(0.08, 0.4, mat('#4b5233'), 'z', 8).translateZ(-0.9)); // warhead in the nose
  const prop = new THREE.Group();
  prop.name = 'prop';
  prop.userData.axis = 'z';
  prop.position.z = 0.8;
  prop.add(box(0.6, 0.04, 0.02, mat('#777')));
  g.add(prop);
  g.scale.setScalar(1.6);
  return g;
}

const DRONE_MODELS = { molniya, shahed: geran2, geran4: () => jetGeran(false), geran5: () => jetGeran(true), banderol, missile: kh101, fpv: () => fpvQuad(false), fpvFiber: () => fpvQuad(true) };
const templates = {};
/** One draw call per material instead of one per part; the spinning 'prop' is kept as it is. */
function compact(g) {
  const prop = g.getObjectByName('prop'), parent = prop?.parent;
  parent?.remove(prop);
  mergeByMaterial(g);
  if (prop) parent.add(prop);
  return g;
}
/** A copy of the model for an enemy kind; geometry and materials are shared between copies. */
export function enemyModel(kind) {
  templates[kind] ??= compact(shadows(DRONE_MODELS[kind]()));
  return templates[kind].clone();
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
