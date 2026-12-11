import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';

// models.js paints a few sprites on a canvas at load: a do-nothing 2D context is enough here
const ctx = new Proxy({}, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
let enemyModel;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }) });
  ({ enemyModel } = await import('./models.js'));
});

describe('enemyModel', () => {
  it('merges each model into a few meshes, keeps the spinning propeller and the size', () => {
    for (const [kind, prop, pick = 0, props = prop ? 1 : 0] of [['shahed', true], ['geran4', false], ['geran5', false], ['missile', false], ['banderol', false], ['fpv', true], ['fpvFiber', true], ['molniya', true, 0], ['molniya', true, 0.99, 2]]) {
      const m = enemyModel(kind, pick);
      let spinning = 0;
      m.traverse((o) => { if (o.name === 'prop') spinning++; });
      expect(spinning, `${kind} propellers`).toBe(props);
      let meshes = 0;
      m.traverse((o) => { if (o.isMesh) meshes++; });
      expect(meshes, kind).toBeLessThanOrEqual(prop ? 8 : 5);
      expect(!!m.getObjectByName('prop'), kind).toBe(prop);
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.z), kind).toBeGreaterThan(1);
    }
  });
});
