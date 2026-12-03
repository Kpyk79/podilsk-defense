// Two-finger map gestures as in map apps: twist to turn the map (it follows the fingers),
// drag both fingers up to tilt towards the horizon, down to look straight down. Pinch-zoom stays with MapControls.
import * as THREE from 'three';

/** Signed change of the angle between two fingers, wrapped to (-π, π]; clockwise on screen is positive. */
export function twistDelta(prev, next) {
  let d = next - prev;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

const fingerAngle = ([a, b]) => Math.atan2(b.y - a.y, b.x - a.x);
const midY = ([a, b]) => (a.y + b.y) / 2;

export function attachTouchGestures(camera, controls, dom) {
  const touches = new Map(); // pointerId → {x, y}
  let angle = 0, mid = 0;
  const offset = new THREE.Vector3();
  const sph = new THREE.Spherical();
  const UP = new THREE.Vector3(0, 1, 0);

  const pair = () => [...touches.values()].slice(0, 2);
  function reset() {
    if (touches.size < 2) return;
    angle = fingerAngle(pair());
    mid = midY(pair());
  }

  dom.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    controls.enableRotate = touches.size < 2; // MapControls' own two-finger rotate turns the wrong way
    reset();
  });

  dom.addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    t.x = e.clientX; t.y = e.clientY;
    if (touches.size < 2) return;
    const p = pair(), a = fingerAngle(p), m = midY(p);
    const turn = twistDelta(angle, a);
    const tilt = m - mid;
    angle = a; mid = m;
    offset.subVectors(camera.position, controls.target);
    // map follows the fingers: a clockwise twist turns the camera the other way round the target
    offset.applyAxisAngle(UP, turn);
    sph.setFromVector3(offset);
    sph.phi = THREE.MathUtils.clamp(sph.phi - tilt * 0.004, 0.05, controls.maxPolarAngle);
    offset.setFromSpherical(sph);
    camera.position.copy(controls.target).add(offset);
    camera.lookAt(controls.target);
  });

  const up = (e) => {
    if (!touches.delete(e.pointerId)) return;
    controls.enableRotate = true;
    reset();
  };
  dom.addEventListener('pointerup', up);
  dom.addEventListener('pointercancel', up);
}
