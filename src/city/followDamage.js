// Landmarks with their own model (cathedral, fire station) stay ordinary game buildings with no box drawn
// (buildings.js `modelled`); this makes the model char and collapse the way buildings.js redraws the box.
import * as THREE from 'three';

const CHAR = new THREE.Color('#2a2622');

export function followDamage(group, building) {
  if (!building) return;
  const mats = [];
  group.traverse((m) => { if (m.material && !mats.includes(m.material)) mats.push(m.material); });
  const base = mats.map((m) => m.color.clone());
  const y0 = group.position.y;
  building.onRedraw = (char, squash) => {
    mats.forEach((m, i) => m.color.lerpColors(base[i], CHAR, char));
    group.scale.y = squash;
    group.position.y = building.base + (y0 - building.base) * squash;
  };
}
