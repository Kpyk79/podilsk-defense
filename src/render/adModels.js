// Models for the extra air-defence and EW units. Each returns { root, yaw, pitch, muzzle, dish? }:
// yaw turns around Y, pitch raises the barrel (+x rotation lifts -z), muzzle is where shots leave.
import * as THREE from 'three';
import { mat, OLIVE, DARK, STEEL, GLASS, box, cyl, shadows, wheels, mgTruckModel, samModel } from './models.js';

const SKIN = mat('#c99a78', { roughness: 0.9, metalness: 0 });
const UNIFORM = mat('#5b5f3f', { roughness: 0.95, metalness: 0 });
const SAND = mat('#a08c64', { roughness: 1, metalness: 0 });
const WHITE = mat('#d8dcd4');

function sandbags(r = 2.2) {
  const g = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 1.6 - 0.3;
    const bag = box(0.9, 0.45, 0.5, SAND, Math.cos(a) * r, 0.25, Math.sin(a) * r);
    bag.rotation.y = -a;
    g.add(bag);
  }
  return g;
}

function soldier(x = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.add(box(0.4, 0.85, 0.25, UNIFORM, 0, 0.45, 0));
  g.add(box(0.5, 0.65, 0.3, UNIFORM, 0, 1.2, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), SKIN);
  head.position.y = 1.67;
  g.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), UNIFORM);
  helmet.position.y = 1.7;
  g.add(helmet);
  return g;
}

export function soldierModel() {
  const root = new THREE.Group();
  root.add(sandbags(1.6));
  const yaw = new THREE.Group();
  yaw.add(soldier());
  const pitch = new THREE.Group();
  pitch.position.set(0.15, 1.35, -0.1);
  const rifle = box(0.06, 0.1, 0.9, DARK, 0, 0, -0.35);
  pitch.add(rifle);
  const mag = box(0.05, 0.22, 0.08, DARK, 0, -0.12, -0.3);
  mag.rotation.x = 0.3;
  pitch.add(mag);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -0.85);
  pitch.add(muzzle);
  yaw.add(pitch);
  root.add(yaw);
  return { root: shadows(root), yaw, pitch, muzzle };
}

export function manpadsTeamModel() {
  const root = new THREE.Group();
  root.add(sandbags(2));
  root.add(soldier(1.2, 0.6));
  const yaw = new THREE.Group();
  yaw.add(soldier());
  const pitch = new THREE.Group();
  pitch.position.set(0.25, 1.5, 0);
  pitch.add(cyl(0.08, 1.6, OLIVE, 'z', 10));
  pitch.add(box(0.12, 0.25, 0.2, DARK, 0, -0.15, 0.1));
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -0.9);
  pitch.add(muzzle);
  yaw.add(pitch);
  root.add(yaw);
  return { root: shadows(root), yaw, pitch, muzzle };
}

export function zu23Model() {
  const root = new THREE.Group();
  root.add(sandbags(3.6));
  // towed carriage with outriggers
  root.add(box(1.8, 0.35, 3.6, OLIVE, 0, 0.45, 0));
  root.add(box(3.6, 0.15, 0.3, OLIVE, 0, 0.3, 0));
  const yaw = new THREE.Group();
  yaw.position.y = 0.8;
  yaw.add(box(1.4, 0.7, 1.4, OLIVE, 0, 0.35, 0));
  yaw.add(box(0.5, 0.4, 0.5, DARK, 0.9, 0.4, 0.3)); // gunner seat
  const pitch = new THREE.Group();
  pitch.position.y = 0.95;
  for (const x of [-0.3, 0.3]) {
    const b = cyl(0.06, 3, STEEL, 'z', 8);
    b.position.set(x, 0, -1.6);
    pitch.add(b);
    pitch.add(box(0.28, 0.4, 1, OLIVE, x, 0, -0.1));
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -3.1);
  pitch.add(muzzle);
  yaw.add(pitch);
  root.add(yaw);
  return { root: shadows(root), yaw, pitch, muzzle };
}

export function gepardModel() {
  const root = new THREE.Group();
  const hull = new THREE.Group();
  hull.add(box(3.3, 1.2, 7, OLIVE, 0, 1.2, 0));
  hull.add(box(3.4, 0.8, 7.2, DARK, 0, 0.5, 0)); // tracks
  root.add(hull);
  const yaw = new THREE.Group();
  yaw.position.y = 1.8;
  yaw.add(box(2.6, 1.3, 3, OLIVE, 0, 0.65, 0.3));
  const dish = new THREE.Group(); // search radar on the turret's back
  dish.position.set(0, 2.2, 1.6);
  dish.add(box(1.8, 0.6, 0.15, mat('#505848')));
  yaw.add(dish);
  yaw.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), mat('#505848')).translateY(1).translateZ(-1.3)); // tracking radar
  const pitch = new THREE.Group();
  pitch.position.y = 0.8;
  for (const x of [-1.55, 1.55]) {
    pitch.add(box(0.45, 0.6, 1.6, OLIVE, x, 0, 0));
    const b = cyl(0.08, 3.2, STEEL, 'z', 8);
    b.position.set(x, 0, -2.3);
    pitch.add(b);
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -3.9);
  pitch.add(muzzle);
  yaw.add(pitch);
  root.add(yaw);
  return { root: shadows(root), yaw, pitch, muzzle, dish };
}

export function patriotModel() {
  const base = samModel(); // reuse truck + radar layout, swap in big box canisters
  const tubes = base.pitch.children[0];
  tubes.clear();
  for (const x of [-0.65, 0.65]) for (const y of [0.4, 1.4]) tubes.add(box(1.2, 0.95, 6.5, mat('#6b6f55'), x, y, -3));
  base.dish.clear();
  base.dish.add(box(3.4, 3.4, 0.4, mat('#5a5f48'))); // phased-array radar face
  base.dish.position.y = 4.5;
  return base;
}

export function interceptorVanModel(_, body = '#3d4433') {
  const root = new THREE.Group();
  root.add(box(2, 1.9, 5, mat(body, { roughness: 0.8 }), 0, 1.35, 0));
  root.add(box(1.8, 0.7, 0.05, GLASS, 0, 1.7, -2.51));
  wheels(root, 4.4, 2, 2);
  const mast = cyl(0.06, 4, STEEL, 'y');
  mast.position.set(0.6, 4.2, 1.8);
  root.add(mast);
  const dish = new THREE.Group(); // tracking antenna for the FPV links
  dish.position.set(0.6, 6.2, 1.8);
  dish.add(box(0.9, 0.9, 0.12, WHITE));
  root.add(dish);
  root.add(soldier(-2, 1), soldier(-2.2, -0.4));
  root.add(box(1.4, 0.8, 0.9, mat('#262a22'), -2.8, 0.4, -1.8)); // launch crate
  const yaw = new THREE.Group(), pitch = new THREE.Group(), muzzle = new THREE.Object3D();
  muzzle.position.set(-2.8, 1.2, -1.8);
  root.add(yaw.add(pitch.add(muzzle)));
  return { root: shadows(root), yaw, pitch, muzzle, dish };
}

export function quadModel() {
  const g = new THREE.Group();
  g.add(box(0.35, 0.12, 0.35, DARK));
  for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
    const arm = box(0.05, 0.04, 0.45, DARK, x / 2, 0, z / 2);
    arm.rotation.y = Math.atan2(x, z);
    g.add(arm);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.01, 12), mat('#888', { transparent: true, opacity: 0.4 })).translateX(x).translateY(0.06).translateZ(z));
  }
  g.add(box(0.12, 0.12, 0.25, mat('#c43a2a'), 0, -0.08, -0.15)); // warhead
  g.scale.setScalar(1.8);
  return g;
}

/** Jet interceptor: a slim dart with a pointed nose, swept wings, a cruciform tail and a glowing nozzle; faces -z. */
export function jetDroneModel() {
  const g = new THREE.Group();
  const grey = mat('#9aa3a8', { roughness: 0.5, metalness: 0.4 });
  g.add(cyl(0.11, 1.1, grey, 'z', 10));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.35, 10).rotateX(-Math.PI / 2), mat('#c43a2a'));
  nose.position.z = -0.72;
  g.add(nose);
  for (const s of [-1, 1]) { // swept main wings
    const w = box(0.5, 0.025, 0.22, grey, s * 0.3, 0, 0.05);
    w.rotation.y = s * 0.45;
    g.add(w);
  }
  g.add(box(0.36, 0.02, 0.14, grey, 0, 0, 0.45)); // tailplane
  g.add(box(0.02, 0.2, 0.16, grey, 0, 0.1, 0.45)); // fin
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.08, 10), new THREE.MeshBasicMaterial({ color: '#ffb35a' }));
  glow.position.z = 0.56;
  g.add(glow);
  g.scale.setScalar(1.8);
  return g;
}

export function ewStationModel(color) {
  const root = new THREE.Group();
  root.add(box(2.4, 1.2, 7, OLIVE, 0, 1.3, 0));
  root.add(box(2.3, 1.3, 2, OLIVE, 0, 2.2, -2.6));
  root.add(box(2.4, 2, 4.2, mat('#5a5f48'), 0, 2.9, 1.2)); // equipment shelter
  wheels(root, 6.4, 2.4, 3);
  const dish = new THREE.Group();
  dish.position.set(0, 4.3, 1.2);
  for (let i = 0; i < 6; i++) {
    const a = cyl(0.04, 2.6, STEEL, 'y', 6);
    a.position.set(Math.cos((i / 6) * Math.PI * 2) * 0.9, 1.3, Math.sin((i / 6) * Math.PI * 2) * 0.9);
    dish.add(a);
  }
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color }));
  glow.position.y = 2.7;
  dish.add(glow);
  root.add(dish);
  return { root: shadows(root), dish };
}

/** Searchlight beam of the mobile fire group: shown only at night (main.js sets .visible). */
export const SEARCH_BEAM = new THREE.MeshBasicMaterial({ color: '#fff4d0', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, visible: false });
const LENS = new THREE.MeshBasicMaterial({ color: '#fff6dc' });

/**
 * MVG pickup: the machine gun (mgTruckModel's len / r) and a crewman on the bed with a hand searchlight. The light turns on its own
 * (light.yaw / light.pitch, same conventions as the gun): it sweeps the sky, then holds the target for the gunner (defenses.js).
 */
function mvgModel(len, r) {
  const m = mgTruckModel(len, r);
  const yaw = new THREE.Group();
  yaw.position.set(0.75, 1.35, 2.1); // on the bed behind the gun mount
  yaw.add(soldier());
  const lamp = new THREE.Group();
  lamp.position.set(0, 1.3, -0.3); // at his chest
  lamp.add(cyl(0.17, 0.35, DARK, 'z', 12));
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 12), LENS);
  lens.position.z = -0.18;
  lens.rotation.y = Math.PI;
  lamp.add(lens);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(16, 600, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, -300), SEARCH_BEAM);
  beam.position.z = -0.2;
  lamp.add(beam);
  yaw.add(lamp);
  m.root.add(yaw);
  shadows(m.root);
  beam.castShadow = beam.receiveShadow = false;
  return { ...m, light: { yaw, pitch: lamp } };
}

export const AD_MODELS = {
  soldier: soldierModel, mgTruck: () => mvgModel(1.8, 0.05), mgTruckDshk: () => mvgModel(1.6, 0.06), mgTruckPkm: () => mvgModel(1.1, 0.035), zu23: zu23Model, gepard: gepardModel, interceptorVan: interceptorVanModel, jetInterceptorVan: () => interceptorVanModel(null, '#2e3640'),
  manpadsTeam: manpadsTeamModel, sam: samModel, patriot: patriotModel, ewStation: ewStationModel,
};
