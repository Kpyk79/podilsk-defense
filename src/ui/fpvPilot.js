// Easter egg: pick a transit Shahed in the "in the air" list and fly it from its nose camera, FPV style.
// Drag anywhere (finger or mouse) or use WASD / arrows to steer; Esc or the button gives the drone back to its route.
import * as THREE from 'three';

const YAW_RATE = 0.9, PITCH_RATE = 0.7, MAX_PITCH = 0.9; // rad/s, rad/s, rad
const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] };

export function createFpvPilot({ camera, controls, game, hud, follow, setFreeTarget = () => {} }) {
  const box = document.createElement('div');
  box.className = 'fpv-cam'; // not .fpv: the targets table marks FPV drone rows with that class
  box.hidden = true;
  box.innerHTML = `<canvas class="fpv-noise" width="160" height="90"></canvas><div class="fpv-cross"></div><div class="fpv-top panel"><span data-o></span><button class="small" data-exit>Вийти</button></div>
    <div class="fpv-hint">Тягни по екрану або WASD / стрілки</div><div class="fpv-msg" hidden></div>`;
  document.body.appendChild(box); // under the HUD (z-index), over the map: it takes the drags
  const readout = box.querySelector('[data-o]'), msg = box.querySelector('.fpv-msg');
  const noise = createNoise(box.querySelector('.fpv-noise'));

  let d = null, yaw = 0, pitch = 0, endAt = 0, fov = camera.fov;
  const stick = { x: 0, y: 0 }, held = new Set();
  let drag = null;

  function start(drone) {
    if (game.state.mode === 'pvp' || drone.state === 'falling') return false; // PvP drones belong to the other player
    follow.stop();
    d = drone;
    d.pilotDir = d.dir.clone();
    yaw = Math.atan2(d.dir.x, -d.dir.z);
    pitch = Math.asin(THREE.MathUtils.clamp(d.dir.y, -1, 1));
    endAt = 0;
    fov = camera.fov;
    camera.fov = 75;
    camera.updateProjectionMatrix();
    controls.enabled = false;
    setFreeTarget(true);
    msg.hidden = true;
    box.hidden = false;
    document.body.classList.add('fpv-on');
    hud.toast(`Пасхалка: ти керуєш «${d.spec.short}» #${d.id}`, 3000);
    return true;
  }

  function stop() {
    if (!d) return;
    d.pilotDir = null; // the drone flies on along its own route
    controls.target.copy(d.pos);
    camera.position.copy(d.pos).addScaledVector(d.dir, -220).setY(d.pos.y + 120);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    controls.enabled = true;
    setFreeTarget(false);
    d = null;
    stick.x = stick.y = 0; held.clear(); drag = null;
    box.hidden = true;
    document.body.classList.remove('fpv-on');
  }

  box.querySelector('[data-exit]').addEventListener('click', stop);
  box.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const r = Math.min(innerWidth, innerHeight) * 0.2; // a drag this long is full deflection
    stick.x = THREE.MathUtils.clamp((e.clientX - drag.x) / r, -1, 1);
    stick.y = THREE.MathUtils.clamp((drag.y - e.clientY) / r, -1, 1);
  });
  const release = (e) => { if (drag?.id === e.pointerId) { drag = null; stick.x = stick.y = 0; } };
  box.addEventListener('pointerup', release);
  box.addEventListener('pointercancel', release);
  addEventListener('keydown', (e) => {
    if (!d) return;
    if (e.key === 'Escape') return stop();
    if (KEYS[e.code]) { held.add(e.code); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => held.delete(e.code));

  function update(dt) {
    if (!d) return;
    if (d.removed || d.state === 'falling') { // shot down, crashed or flew out of town
      if (!endAt) {
        endAt = performance.now();
        msg.textContent = d.state === 'falling' ? 'Тебе збило ППО!' : d.removed && d.crashed ? 'Зіткнення!' : 'Дрон покинув місто';
        msg.hidden = false;
      }
      if (performance.now() - endAt > 1800) return stop();
    }
    let sx = stick.x, sy = stick.y;
    for (const k of held) { sx += KEYS[k][0]; sy += KEYS[k][1]; }
    yaw += THREE.MathUtils.clamp(sx, -1, 1) * YAW_RATE * dt;
    pitch = THREE.MathUtils.clamp(pitch + THREE.MathUtils.clamp(sy, -1, 1) * PITCH_RATE * dt, -MAX_PITCH, MAX_PITCH);
    if (d.pilotDir) d.pilotDir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    // the nose camera: just ahead of the drone so its own airframe does not block the view
    camera.position.copy(d.pos).addScaledVector(d.dir, 3).add({ x: 0, y: 0.4, z: 0 });
    controls.target.copy(d.pos).addScaledVector(d.dir, 60);
    camera.lookAt(controls.target);
    noise.draw(dt, d.state === 'falling' ? 1 : 0);
    readout.textContent = `${d.spec.short} #${d.id} · ${Math.round(d.pos.y)} м · ${Math.round(d.speed * 3.6)} км/год`;
  }

  return { start, stop, update, get active() { return d; } };
}

/**
 * Analogue video interference over the nose camera: snow every frame, now and then a burst with torn lines,
 * full static once the drone is hit. With reduced motion: faint and almost still, no bursts.
 */
function createNoise(canvas) {
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(canvas.width, canvas.height), px = new Uint32Array(img.data.buffer);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let burst = 0, tick = 0;
  return {
    /** hit: 0..1, how badly the drone is hurt (1 = shot down: the picture breaks up). */
    draw(dt, hit) {
      if (calm && tick++ % 20) return;
      if (!calm && burst <= 0 && Math.random() < dt * 0.35) burst = 0.1 + Math.random() * 0.35; // ~one burst in 3 s
      burst -= dt;
      const level = Math.max(hit, burst > 0 ? 0.55 : 0.16);
      for (let i = 0; i < px.length; i++) px[i] = ((Math.random() * 255) | 0) * 0x010101 | 0xff000000;
      if (burst > 0 || hit) { // torn lines: a few rows stretched bright
        for (let k = 0; k < 6; k++) {
          const row = (Math.random() * canvas.height) | 0, v = 180 + ((Math.random() * 75) | 0);
          px.fill(v * 0x010101 | 0xff000000, row * canvas.width, (row + 1) * canvas.width);
        }
      }
      ctx.putImageData(img, 0, 0);
      canvas.style.opacity = calm ? 0.08 : level;
    },
  };
}
