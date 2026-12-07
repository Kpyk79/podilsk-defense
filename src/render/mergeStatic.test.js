import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { mergeByMaterial } from './mergeStatic.js';

describe('mergeByMaterial', () => {
  it('merges parts sharing a material and keeps their places', () => {
    const a = new THREE.MeshBasicMaterial(), b = new THREE.MeshBasicMaterial();
    const g = new THREE.Group();
    g.position.set(100, 0, 0);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), a); p1.position.set(5, 0, 0);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), a); p2.position.set(-5, 0, 0);
    g.add(p1, p2, new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), b));
    expect(mergeByMaterial(g)).toBe(2);
    const merged = g.children.find((m) => m.material === a);
    merged.geometry.computeBoundingBox();
    expect(merged.geometry.boundingBox.min.x).toBeCloseTo(-5.5);
    expect(merged.geometry.boundingBox.max.x).toBeCloseTo(5.5); // in the group's space, not the world's
  });
});
