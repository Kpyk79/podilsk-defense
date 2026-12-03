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
const spread = ([a, b]) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Which gesture two fingers have started, judged from the start of the touch; null while it is still unclear.
 * Fingers always turn and drift a little in a pinch, so the first clear sign wins and stays for the whole gesture.
 */
export function classifyGesture(start, now) {
  if (Math.abs(twistDelta(start.angle, now.angle)) > 0.2) return 'rotate'; // ~11°
  if (Math.abs(now.spread / start.spread - 1) > 0.08) return 'zoom';
  const dy0 = now.y0 - start.y0, dy1 = now.y1 - start.y1;
  if (Math.sign(dy0) === Math.sign(dy1) && Math.min(Math.abs(dy0), Math.abs(dy1)) > 20) return 'tilt';
  return null;
}

export function attachTouchGestures(camera, controls, dom) {
  const touches = new Map(); // pointerId → {x, y}
  let angle = 0, mid = 0, mode = null, start = null;
  const offset = new THREE.Vector3();
  const sph = new THREE.Spherical();
  const UP = new THREE.Vector3(0, 1, 0);

  const pair = () => [...touches.values()].slice(0, 2);
  const shape = (p) => ({ angle: fingerAngle(p), spread: Math.max(1, spread(p)), y0: p[0].y, y1: p[1].y });
  function reset() {
    mode = null;
    if (touches.size < 2) return;
    angle = fingerAngle(pair());
    mid = midY(pair());
    start = shape(pair());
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
    const turn = mode === 'rotate' ? twistDelta(angle, a) : 0;
    const tilt = mode === 'tilt' ? m - mid : 0;
    angle = a; mid = m; // the gesture picks up from where the fingers are once it is recognised
    if (!mode) mode = classifyGesture(start, shape(p));
    if (!turn && !tilt) return;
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
