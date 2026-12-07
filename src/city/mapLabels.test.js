import { describe, it, expect, vi } from 'vitest';
vi.mock('../world/height.js', () => ({ heightAt: () => 0 }));
const { loadMarks, MARK_KEY } = await import('./mapLabels.js');

const store = (v) => ({ getItem: (k) => (k === MARK_KEY ? v : null) });

describe('marker settings', () => {
  it('defaults when nothing is saved or it is broken', () => {
    expect(loadMarks(store(null))).toEqual({ streets: true, pins: true, mine: true, hidden: [], size: 'normal' });
    expect(loadMarks(store('{oops'))).toEqual({ streets: true, pins: true, mine: true, hidden: [], size: 'normal' });
  });
  it('keeps valid choices and drops unknown ones', () => {
    const m = loadMarks(store(JSON.stringify({ streets: false, pins: true, mine: false, hidden: ['shop', 'nope'], size: 'huge' })));
    expect(m).toEqual({ streets: false, pins: true, mine: false, hidden: ['shop'], size: 'normal' });
  });
});
