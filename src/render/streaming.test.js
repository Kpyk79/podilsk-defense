import { describe, it, expect, vi } from 'vitest';

vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null });
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
const THREE = await import('three');
const { splitGeometry, TILE } = await import('./streaming.js');

describe('splitGeometry', () => {
  it('puts each triangle in the tile of its centroid and keeps all attributes', () => {
    // two triangles: one in tile (0,0), one in tile (1,0)
    const p = [10, 0, 10, 20, 0, 10, 10, 0, 20, TILE + 10, 0, 10, TILE + 20, 0, 10, TILE + 10, 0, 20];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0.5), 2));
    g.setIndex([0, 1, 2, 3, 4, 5]);
    const parts = splitGeometry(g);
    expect([...parts.keys()].sort()).toEqual(['0,0', '1,0']);
    const right = parts.get('1,0');
    expect(right.index.count).toBe(3);
    expect(Array.from(right.attributes.position.array)).toEqual(p.slice(9));
    expect(right.attributes.uv.count).toBe(3);
  });
});
