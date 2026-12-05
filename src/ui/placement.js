// Tap/click on the map to place the selected unit. A tap is a short press that did not drag,
// so panning the map with one finger never places anything by accident.
import { heightAt } from '../world/height.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { rangeRing } from '../render/models.js';

export function createPlacement({ camera, dom, scene, game, hud, onPick = () => false }) {
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  let kind = null, ghost = null, targetPicker = null, mover = null;

  function groundAt(clientX, clientY, roofs = false) {
    const r = dom.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
    // walk the ray onto the relief: intersect a plane at the ground height found so far
    plane.constant = 0;
    for (let k = 0; k < 6; k++) {
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      plane.constant = -heightAt(hit.x, hit.z);
    }
    if (!roofs) return hit.clone();
    // a roof in front of that ground point catches the tap first (units can stand on roofs); only on a tap, not on hover
    const o = ray.ray.origin, dist = o.distanceTo(hit), p = new THREE.Vector3();
    for (let t = Math.max(0, dist - 1500); t < dist; t += 2) {
      ray.ray.at(t, p);
      if (p.y < game.surfaceAt(p.x, p.z)) return p.setY(game.surfaceAt(p.x, p.z));
    }
    return hit.clone();
  }

  function setKind(k) {
    kind = k;
    if (ghost) { scene.remove(ghost); ghost = null; }
    if (k) {
      ghost = rangeRing(CONFIG.defenses[k].range);
      ghost.visible = false;
      scene.add(ghost);
      hud.toast('Торкнись карти, щоб поставити');
    }
  }

  /** Next tap on the map moves unit `u` there (Escape or a failed spot keeps the mode). */
  function startMove(u) {
    hud.select(null);
    mover = u;
    ghost = rangeRing(u.spec.range, '#ffd27a');
    ghost.visible = false;
    scene.add(ghost);
    hud.toast(`Торкнись карти: нова позиція для «${u.spec.short}»`, 3000);
  }
  function endMove() {
    mover = null;
    if (ghost && !kind) { scene.remove(ghost); ghost = null; }
  }

  let down = null;
  const fingers = new Set();
  // a tap is one finger only: lifting a finger after a pinch or twist must not place or pick anything
  dom.addEventListener('pointerdown', (e) => {
    fingers.add(e.pointerId);
    down = fingers.size === 1 && !e.mapGesture ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null;
  });
  const lift = (e) => fingers.delete(e.pointerId);
  dom.addEventListener('pointercancel', (e) => { lift(e); down = null; });
  dom.addEventListener('pointermove', (e) => {
    if (!ghost || e.pointerType !== 'mouse') return;
    const p = groundAt(e.clientX, e.clientY);
    if (p) {
      ghost.position.set(p.x, p.y + 0.5, p.z);
      ghost.visible = true;
      const ok = mover ? !game.canPlace(mover.type, p.x, p.z, mover) : !game.canPlace(kind, p.x, p.z);
      ghost.children.forEach((m) => m.material.color.set(ok ? '#7fd0ff' : '#ff6a5a'));
    }
  });
  dom.addEventListener('pointerup', (e) => {
    lift(e);
    if (e.mapGesture) { down = null; return; } // double tap / two-finger tap zoom the map
    if (!down || down.id !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 350;
    down = null;
    if (moved > 10 || !quick || e.button !== 0) return;
    const p = groundAt(e.clientX, e.clientY, true);
    if (!p) return;
    if (targetPicker) return targetPicker(p);
    if (mover) {
      const err = game.relocate(mover, p.x, p.z);
      if (err) return hud.toast(err);
      hud.toast(mover.moving > 0 ? `Передислокація: ${Math.ceil(mover.moving)} с без бойової роботи` : 'Переміщено');
      return endMove();
    }
    if (!kind) return onPick(e.clientX, e.clientY, dom.getBoundingClientRect());
    const err = game.place(kind, p.x, p.z);
    if (err) {
      hud.toast(err);
    } else {
      // keep the tool selected while the player can afford another one
      if (game.state.money < CONFIG.defenses[kind].cost) hud.select(null);
    }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { hud.select(null); endMove(); } });

  return { setKind: (k) => { endMove(); setKind(k); }, setTargetPicker: (fn) => { targetPicker = fn; }, startMove, endMove, get moving() { return mover; } };
}
