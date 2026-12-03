import { describe, it, expect } from 'vitest';
import { busNext } from './busRoute.js';

describe('busNext', () => {
  const nodes = [
    { adj: [{ to: 1, w: 10 }] },
    { adj: [{ to: 0, w: 10 }, { to: 2, w: 7 }, { to: 3, w: 10 }] },
    { adj: [{ to: 1, w: 7 }] },
    { adj: [{ to: 1, w: 10 }] },
  ];
  it('stays on the main street and never turns back at a junction', () => {
    for (let i = 0; i < 20; i++) expect(busNext(nodes, { a: 0, b: 1 }).to).toBe(3);
  });
  it('turns around at a dead end', () => {
    expect(busNext(nodes, { a: 1, b: 3 }).to).toBe(1);
  });
});
