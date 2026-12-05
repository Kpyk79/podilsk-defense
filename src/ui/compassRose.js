// Small compass in the corner: the needle turns with the map so north is always readable; a tap swings the map
// back to north-up, keeping the zoom and tilt. World north is -z (game/drones.js spawnPoint).
import * as THREE from 'three';

/** Shortest signed turn from angle a to b, radians. */
export const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function createCompassRose({ root, camera, controls }) {
  const btn = document.createElement('button');
  btn.className = 'compass panel';
  btn.title = 'Північ угорі';
  btn.setAttribute('aria-label', 'Повернути карту північчю вгору');
  btn.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><g class="needle">
    <path d="M20 4 26 20H14Z" fill="#e8483b"/><path d="M20 36 14 20h12Z" fill="#e9e4da"/>
    <text x="20" y="13.5" text-anchor="middle">Пн</text></g><circle cx="20" cy="20" r="2" fill="#1d1a14"/></svg>`;
  root.appendChild(btn);
  const needle = btn.querySelector('.needle');

  const offset = new THREE.Vector3(), sph = new THREE.Spherical();
  let shown = NaN, anim = null;
  btn.addEventListener('click', () => { anim = { from: controls.getAzimuthalAngle(), t: 0 }; });

  function frame(now) {
    requestAnimationFrame(frame);
    if (anim) { // ease the camera round the target to azimuth 0 over 0.45 s
      const prev = anim.last ?? now;
      anim.t = Math.min(1, anim.t + (now - prev) / 450);
      anim.last = now;
      const k = 1 - (1 - anim.t) ** 3;
      offset.subVectors(camera.position, controls.target);
      sph.setFromVector3(offset);
      sph.theta = anim.from + turnTo(anim.from, 0) * k;
      camera.position.copy(controls.target).add(offset.setFromSpherical(sph));
      camera.lookAt(controls.target);
      if (anim.t >= 1) anim = null;
    }
    const az = controls.getAzimuthalAngle();
    if (Math.abs(az - shown) < 0.002) return;
    shown = az;
    needle.style.transform = `rotate(${az}rad)`;
    btn.classList.toggle('north', Math.abs(turnTo(az, 0)) < 0.02);
  }
  requestAnimationFrame(frame);
  return btn;
}
