import { describe, it, expect } from 'vitest';
import { buildRoadGraph, ROAD_KINDS } from './roads.js';

// an L-shaped street joined to a straight one at (100, 0), plus a footway cars must ignore
const roads = [
  ['residential', 6, [0, 0, 100, 0, 100, 100]],
  ['residential', 6, [100, 0, 200, 0]],
  ['footway', 2, [0, 0, 0, 100, 100, 100]],
];

describe('road graph', () => {
  const g = buildRoadGraph(roads, ROAD_KINDS.car);

  it('joins ways at shared nodes', () => {
    expect(g.nodes).toHaveLength(4);
    const junction = g.nearest(100, 0);
    expect(g.nodes[junction].adj).toHaveLength(3);
  });

  it('finds a route through the junction', () => {
    const p = g.path(g.nearest(0, 0), g.nearest(200, 0));
    expect(p.map((i) => g.nodes[i].x)).toEqual([0, 100, 200]);
  });

  it('cars do not use footways', () => {
    const p = g.path(g.nearest(0, 0), g.nearest(100, 100));
    expect(p).toHaveLength(3); // via (100,0), not the footway corner (0,100)
  });

  it('returns null when not connected', () => {
    const g2 = buildRoadGraph([['residential', 6, [0, 0, 10, 0]], ['residential', 6, [50, 0, 60, 0]]], ROAD_KINDS.car);
    expect(g2.path(0, 3)).toBeNull();
    expect(g2.main).toHaveLength(2); // lookups stay on one connected network
  });
});
