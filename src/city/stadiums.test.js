import { describe, it, expect } from 'vitest';
import { orientedBox, pitchLines, completeTracks, fenceEdges } from './stadiums.js';

// a 100 x 64 field rotated by 30°
const rot = (x, z, t = Math.PI / 6) => [x * Math.cos(t) - z * Math.sin(t), x * Math.sin(t) + z * Math.cos(t)];
const field = [[-50, -32], [50, -32], [50, 32], [-50, 32]].flatMap(([x, z]) => rot(x + 200, z - 100));

describe('stadium markings', () => {
  it('finds the rotated field box with u along the long side', () => {
    const b = orientedBox(field);
    const [cx, cz] = rot(200, -100);
    expect(b.cx).toBeCloseTo(cx, 5);
    expect(b.cz).toBeCloseTo(cz, 5);
    expect(b.a).toBeCloseTo(50, 5);
    expect(b.b).toBeCloseTo(32, 5);
    expect(Math.abs(b.ux * Math.cos(Math.PI / 6) + b.uz * Math.sin(Math.PI / 6))).toBeCloseTo(1, 5);
  });

  it('draws a soccer field inside its polygon, nothing for a tiny one', () => {
    const lines = pitchLines(field, 'soccer');
    expect(lines.length).toBeGreaterThan(30);
    const [cx, cz] = rot(200, -100);
    for (const [x1, z1] of lines) expect(Math.hypot(x1 - cx, z1 - cz)).toBeLessThan(Math.hypot(50, 32));
    expect(pitchLines([0, 0, 2, 0, 2, 2, 0, 2], 'soccer')).toEqual([]);
  });
});

describe('completeTracks', () => {
  it('turns a bare track into an oval with an infield and a pitch, leaves tracks that have a field', () => {
    const bare = ['track', [-72, -35, 72, -35, 72, 35, -72, 35]];
    const withField = ['track', [300, 0, 400, 0, 400, 60, 300, 60]];
    const field = ['pitch', [330, 10, 370, 10, 370, 50, 330, 50], 'soccer'];
    const out = completeTracks([bare, withField, field]);
    expect(out.map(([k, , s]) => k + (s ? `:${s}` : ''))).toEqual(['track', 'infield', 'pitch:soccer', 'track', 'pitch:soccer']);
    const ovalTrack = out[0][1];
    expect(ovalTrack.length).toBeGreaterThan(40); // rounded ends
    for (let i = 0; i < ovalTrack.length; i += 2) expect(Math.abs(ovalTrack[i + 1])).toBeLessThanOrEqual(35 + 1e-9);
  });
  it('a track too narrow for an oval is a school football field, not a running track', () => {
    const out = completeTracks([['track', [0, 0, 120, 0, 120, 38, 0, 38]]]);
    expect(out.map(([k, , s]) => `${k}:${s}`)).toEqual(['pitch:soccer']);
    expect(orientedBox(out[0][1]).a).toBeCloseTo(19 * 1.6); // not the whole 120 m strip
  });
});

describe('stadium fence', () => {
  it('fences the chosen stadium all round, and no other', () => {
    const stadium = ['stadium', [0, 0, 120, 0, 120, 80, 0, 80]];
    expect(fenceEdges([stadium], [], [60, 40])).toEqual([[0, 0, 120, 0], [120, 0, 120, 80], [120, 80, 0, 80], [0, 80, 0, 0]]);
    expect(fenceEdges([stadium], [], [500, 500])).toEqual([]);
    // a street 1 m outside the east side: the fence steps back behind its sidewalk
    const east = fenceEdges([stadium], [['primary', 12, [127, -50, 127, 150]]], [60, 40]);
    expect(east[1][0]).toBeCloseTo(127 - 6 - 3);
  });
});
