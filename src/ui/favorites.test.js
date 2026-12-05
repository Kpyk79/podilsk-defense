import { describe, it, expect } from 'vitest';
import { loadFavs, FAV_KEY } from './favorites.js';

const store = (v) => ({ getItem: (k) => (k === FAV_KEY ? v : null) });

describe('loadFavs', () => {
  it('keeps well-formed places', () => {
    const f = { name: 'Вокзал', p: [1, 2, 3], t: [4, 5, 6] };
    expect(loadFavs(store(JSON.stringify([f])))).toEqual([f]);
  });
  it('drops malformed entries and survives bad JSON', () => {
    expect(loadFavs(store(JSON.stringify([{ name: 'x', p: [1, 2], t: [0, 0, 0] }, { name: 1, p: [0, 0, 0], t: [0, 0, 0] }, null])))).toEqual([]);
    expect(loadFavs(store('{oops'))).toEqual([]);
    expect(loadFavs(store(null))).toEqual([]);
  });
});
