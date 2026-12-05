// Touch controls as in map apps. MapControls keeps the mouse; every touch goes through here.
//  · one finger drags the map: the ground point under the finger stays under it; a flick keeps it gliding
//  · two fingers pinch-zoom around their midpoint, move the map, and turn it once the twist passes ~10°
//  · two fingers side by side moved up/down together tilt the view (not past MAX_TILT)
//  · double tap zooms in, a two-finger tap zooms out, double-tap-and-drag zooms smoothly (down = in)
import * as THREE from 'three';

/** Signed change of the angle between two fingers, wrapped to (-π, π]; clockwise on screen is positive. */
export function twistDelta(prev, next) {
  let d = next - prev;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Which two-finger gesture has started, judged from the start of the touch; null while it is still unclear.
 * 'tilt' needs both fingers going the same way vertically before any pinch or twist shows up.
 */
export function classifyGesture(start, now) {
  if (Math.abs(twistDelta(start.angle, now.angle)) > 0.2) return 'rotate';
  if (Math.abs(now.spread / start.spread - 1) > 0.08) return 'zoom';
  const dy0 = now.y0 - start.y0, dy1 = now.y1 - start.y1;
  const sideBySide = Math.abs(Math.sin(start.angle)) < 0.5; // tilt only with the fingers level, as in map apps
  if (sideBySide && Math.sign(dy0) === Math.sign(dy1) && Math.min(Math.abs(dy0), Math.abs(dy1)) > 12) return 'tilt';
  return null;
}

const TAP_MS = 250, TAP_PX = 10, DOUBLE_MS = 300, DOUBLE_PX = 40;
const ROTATE_UNLOCK = 0.17; // rad of twist before the map starts turning, so pinches stay straight
const FRICTION = 3.2; // fling decay, 1/s
const MAX_TILT = 1.15; // rad from straight down: lower than the mouse limit, a phone view near the horizon is unusable
const REACH = 1.8; // ground points further than this × camera distance are not pinned (shallow rays near the horizon)

export function attachTouchGestures(camera, controls, dom) {
  const pts = new Map(); // pointerId → {x, y, x0, y0, t0}
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2(), tmp = new THREE.Vector3(), d = new THREE.Vector3(), far = new THREE.Vector3(), sph = new THREE.Spherical();
  let one = null, two = null, quick = null, lastTap = null, twoTap = null, vel = null, anim = null;
  const history = [];

  /**
   * Ground point under screen point (x, y), or null near the horizon: there a pixel spans hundreds of metres and
   * pinning such a point flings the map away, so points beyond REACH × camera distance don't count.
   */
  function ground(x, y, out) {
    const r = dom.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    camera.updateMatrixWorld(); // touch events outpace frames on phones: rays must see the camera as just moved
    ray.setFromCamera(ndc, camera);
    plane.constant = -controls.target.y;
    const hit = ray.ray.intersectPlane(plane, out);
    return hit && hit.distanceTo(controls.target) <= camera.position.distanceTo(controls.target) * REACH ? hit : null;
  }
  /** Fallback drag by screen pixels (finger near the horizon): the map follows at a pace set by the zoom. */
  function slide(dx, dy) {
    const k = camera.position.distanceTo(controls.target) * 0.0025, s = current();
    const sin = Math.sin(s.theta), cos = Math.cos(s.theta);
    shift(far.set(-dx * cos - dy * sin, 0, dx * sin - dy * cos).multiplyScalar(k));
  }
  function shift(v) { v.y = 0; camera.position.add(v); controls.target.add(v); }
  /** Keeps the world point `anchor` under screen point (x, y). */
  function pin(anchor, x, y) { if (anchor && ground(x, y, tmp)) shift(d.subVectors(anchor, tmp)); }
  const clampR = (r) => THREE.MathUtils.clamp(r, controls.minDistance, controls.maxDistance);
  function orbit(r, phi, theta) {
    sph.set(clampR(r), THREE.MathUtils.clamp(phi, 0.05, Math.min(MAX_TILT, controls.maxPolarAngle)), theta);
    camera.position.copy(controls.target).add(tmp.setFromSpherical(sph));
    camera.lookAt(controls.target);
  }
  const current = () => new THREE.Spherical().setFromVector3(tmp.subVectors(camera.position, controls.target));
  const pair = () => [...pts.values()].slice(0, 2);
  const mid = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const shape = ([a, b]) => ({ angle: Math.atan2(b.y - a.y, b.x - a.x), spread: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), y0: a.y, y1: b.y });

  /** Animated zoom by `factor` around screen point (x, y), as double tap / two-finger tap do. */
  function zoomAt(x, y, factor) {
    const r = current().radius;
    anim = { anchor: ground(x, y, new THREE.Vector3()), x, y, from: r, to: clampR(r * factor), t0: performance.now() };
  }

  function restart() {
    one = two = null;
    const p = pair();
    if (p.length === 1) one = { anchor: ground(p[0].x, p[0].y, new THREE.Vector3()), x: p[0].x, y: p[0].y };
    if (p.length === 2) {
      const m = mid(p), s = current();
      two = { start: shape(p), mid0: m, anchor: ground(m.x, m.y, new THREE.Vector3()), r: s.radius, phi: s.phi, theta: s.theta, mode: null, rot: null };
    }
  }

  dom.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    try { dom.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    controls.enabled = false;
    controls._sphericalDelta?.set(0, 0, 0); // stop any leftover MapControls glide
    controls._panOffset?.set(0, 0, 0);
    vel = anim = null;
    const now = performance.now();
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: now });
    if (pts.size === 1 && lastTap && now - lastTap.t < DOUBLE_MS && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < DOUBLE_PX) {
      // second tap: zoom in on release, or zoom with the finger while it is held and dragged
      quick = { x: e.clientX, y: e.clientY, anchor: ground(e.clientX, e.clientY, new THREE.Vector3()), r: current().radius, moved: false };
      e.mapGesture = true; // not a tap for placement
    } else quick = null;
    lastTap = null;
    if (pts.size === 2) twoTap = { t: now, moved: false };
    else if (pts.size > 2) twoTap = null;
    history.length = 0;
    restart();
  }, { capture: true });

  dom.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (twoTap && Math.hypot(p.x - p.x0, p.y - p.y0) > TAP_PX) twoTap.moved = true;
    if (quick) {
      const dy = p.y - quick.y;
      if (Math.abs(dy) > TAP_PX) quick.moved = true;
      if (!quick.moved) return;
      const s = current();
      orbit(quick.r * Math.exp(-dy * 0.008), s.phi, s.theta);
      pin(quick.anchor, quick.x, quick.y);
      return;
    }
    if (pts.size === 1 && one) {
      if (one.anchor && ground(p.x, p.y, d)) pin(one.anchor, p.x, p.y);
      else { slide(p.x - one.x, p.y - one.y); one.anchor = ground(p.x, p.y, new THREE.Vector3()); } // re-pin once back on near ground
      one.x = p.x; one.y = p.y;
      history.push({ t: performance.now(), x: controls.target.x, z: controls.target.z });
      if (history.length > 8) history.shift();
      return;
    }
    if (pts.size < 2 || !two) return;
    const pp = pair(), m = mid(pp), sh = shape(pp);
    if (!two.mode) {
      const kind = classifyGesture(two.start, sh);
      if (kind === 'tilt') two.mode = 'tilt';
      else if (kind || Math.hypot(m.x - two.mid0.x, m.y - two.mid0.y) > 30) two.mode = 'pinch';
      else return;
    }
    if (two.mode === 'tilt') {
      orbit(two.r, two.phi - (m.y - two.mid0.y) * 0.004, two.theta);
      return;
    }
    // pinch: zoom by spread, turn by twist (after the unlock), and keep the starting midpoint under the fingers
    const twist = twistDelta(two.start.angle, sh.angle);
    if (two.rot == null && Math.abs(twist) > ROTATE_UNLOCK) two.rot = twist;
    orbit(two.r * (two.start.spread / sh.spread), two.phi, two.theta + (two.rot == null ? 0 : twist - two.rot));
    pin(two.anchor, m.x, m.y);
  }, { capture: true });

  function up(e) {
    const p = pts.get(e.pointerId);
    if (!p) return;
    pts.delete(e.pointerId);
    const now = performance.now();
    if (quick) {
      e.mapGesture = true;
      if (!quick.moved && e.type === 'pointerup') zoomAt(quick.x, quick.y, 0.5);
      quick = null;
    } else if (pts.size === 0 && e.type === 'pointerup') {
      const tap = now - p.t0 < TAP_MS && Math.hypot(p.x - p.x0, p.y - p.y0) < TAP_PX;
      if (twoTap && !twoTap.moved && now - twoTap.t < TAP_MS) {
        e.mapGesture = true;
        zoomAt(p.x, p.y, 2); // two-finger tap: zoom out
      } else if (tap && !twoTap) lastTap = { t: now, x: p.x, y: p.y };
      else if (one && history.length > 1) {
        // fling: keep the map moving with the finger's last speed
        const a = history[0], b = history[history.length - 1], dt = (b.t - a.t) / 1000;
        if (dt > 0 && now - b.t < 80) {
          vel = new THREE.Vector3((b.x - a.x) / dt, 0, (b.z - a.z) / dt);
          const max = current().radius * 4;
          if (vel.length() > max) vel.setLength(max);
        }
      }
    }
    if (pts.size === 0) { twoTap = null; controls.enabled = true; }
    history.length = 0;
    restart();
  }
  dom.addEventListener('pointerup', up, { capture: true });
  dom.addEventListener('pointercancel', up, { capture: true });

  let last = performance.now();
  return {
    /** Call every frame: fling glide and tap-zoom animation. */
    update() {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (vel && !pts.size) {
        shift(d.copy(vel).multiplyScalar(dt));
        vel.multiplyScalar(Math.exp(-FRICTION * dt));
        if (vel.length() < 2) vel = null;
      }
      if (anim) {
        const k = Math.min(1, (now - anim.t0) / 260), ease = 1 - (1 - k) ** 3;
        const s = current();
        orbit(anim.from + (anim.to - anim.from) * ease, s.phi, s.theta);
        pin(anim.anchor, anim.x, anim.y);
        if (k >= 1) anim = null;
      }
    },
  };
}
