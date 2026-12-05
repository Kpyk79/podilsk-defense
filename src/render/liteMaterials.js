// Weaker GPUs: swap the town's physically based materials for Lambert ones. Phones are limited by
// per-pixel shading, and Lambert skips the specular/roughness maths. Shared materials stay shared.
import * as THREE from 'three';

const KEEP = ['name', 'color', 'map', 'emissive', 'emissiveMap', 'emissiveIntensity', 'vertexColors', 'transparent', 'opacity',
  'side', 'alphaTest', 'depthWrite', 'depthTest', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'fog', 'flatShading', 'normalMap', 'aoMap'];

export function toLambert(material) {
  const m = new THREE.MeshLambertMaterial();
  m.userData = { ...material.userData }; // keeps e.g. the windows' base glow
  for (const k of KEEP) {
    const v = material[k];
    if (v === undefined) continue;
    if (v?.isColor) m[k].copy(v);
    else m[k] = v;
  }
  return m;
}

/** Replaces every MeshStandardMaterial in the scene; returns how many distinct materials were swapped. */
export function liteMaterials(scene) {
  const swapped = new Map();
  const swap = (mat) => {
    // materials with custom shader patches (instance tint on cars and people) keep their own shader
    if (!mat?.isMeshStandardMaterial || mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return mat;
    if (!swapped.has(mat)) swapped.set(mat, toLambert(mat));
    return swapped.get(mat);
  };
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return swapped.size;
}
