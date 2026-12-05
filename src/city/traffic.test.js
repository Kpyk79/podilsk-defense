import { describe, it, expect, vi } from 'vitest';

vi.mock('../quality.js', () => ({ QUALITY: {} })); // traffic reads the device tier at import
const { shelterHops } = await import('./traffic.js');

// a line 0-1-2-3-4 (10 m apart) and a lone node 5
const nodes = [0, 10, 20, 30, 40].map((x, i, a) => ({ x, z: 0, adj: [i - 1, i + 1].filter((j) => j >= 0 && j < a.length).map((to) => ({ to, w: 6 })) }));
nodes.push({ x: 99, z: 99, adj: [] });

describe('shelterHops', () => {
  it('points every node one step towards the nearest shelter', () => {
    const next = shelterHops(nodes, [0, 4]);
    expect([...next]).toEqual([-1, 0, 1, 4, -1, -2]);
  });
  it('marks everything unreachable with no shelters', () => {
    expect([...shelterHops(nodes, [])].every((n) => n === -2)).toBe(true);
  });
});
