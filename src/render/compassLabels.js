// The four sides of the world written in the air around the spot the camera looks at, near the edges of the view at
// any zoom, so the attack directions read in 3D.
import * as THREE from 'three';
import { spawnPoint } from '../game/drones.js';

const SIDES = [[0, 'Пн'], [90, 'Сх'], [180, 'Пд'], [270, 'Зх']];
const W = 56, H = 34;
const OFF_KEY = 'podilsk-compass-off'; // the player turned the words off in the settings

function sprite(text) {
  const c = document.createElement('canvas');
  c.width = W * 2; c.height = H * 2; // 2× for sharp text on phones
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.font = '800 21px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(20,24,28,0.8)';
  g.strokeText(text, W / 2, H / 2); g.fillStyle = text === 'Пн' ? '#ff8a7a' : '#f4f1e8'; g.fillText(text, W / 2, H / 2);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  // fog off and drawn over everything: the words stand far out, where the haze would swallow them
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, sizeAttenuation: false, opacity: 0.55 })); // faint: a hint, not in the way of the game
  s.renderOrder = 20;
  return s;
}

export function createCompassLabels({ scene, camera, controls }) {
  const labels = SIDES.map(([deg, text]) => {
    const s = sprite(text);
    scene.add(s);
    return { s, dir: spawnPoint(deg, 1, 0) };
  });
  const back = new THREE.Vector3();
  let off = false;
  try { off = localStorage.getItem(OFF_KEY) === '1'; } catch { /* storage blocked */ }
  function place() {
    const d = camera.position.distanceTo(controls.target), r = d * 0.25 * Math.min(1, camera.aspect); // well inside the view, a phone held upright too
    requestAnimationFrame(place); // every frame: the camera eases after a drag, and the menu comes and goes
    const on = !off && !document.body.classList.contains('in-menu'); // the menu circles the town: no words over its title
    back.subVectors(camera.position, controls.target).setY(0); // towards the camera, flat
    const tilted = back.length() > d * 0.45; // a view from the side, not from above
    back.normalize();
    // on screen the words take a share of the width: small on a phone held upright, larger on a wide monitor
    const px = THREE.MathUtils.clamp(innerWidth * 0.025, 22, 42) / H; // the label box: 22 px tall on a phone, up to 42 px on a monitor
    const k = (px * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / innerHeight; // sizeAttenuation off: scale 1 spans innerHeight / (2 tan(fov/2)) px
    for (const { s, dir } of labels) {
      s.scale.set(W * k, H * k, 1);
      s.visible = on && !(tilted && dir.dot(back) > 0.6); // the side behind the camera would float mid-screen: hide it
      s.position.copy(controls.target).addScaledVector(dir, r).setY(controls.target.y + 40 + d * 0.18); // above the roofs, and higher the further out the camera is
    }
  }
  place();
  return {
    get on() { return !off; },
    set(v) { off = !v; try { localStorage.setItem(OFF_KEY, off ? '1' : '0'); } catch { /* private mode: for this visit only */ } },
  };
}
