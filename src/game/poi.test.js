import { describe, it, expect } from 'vitest';
import { parsePois, POI_TYPES, GATHER } from './poi.js';

describe('parsePois', () => {
  it('keeps valid places and drops junk', () => {
    const out = parsePois(JSON.stringify([
      { type: 'hospital', x: 10.123, z: -5, name: 'ЦРЛ' },
      { type: 'casino', x: 0, z: 0 },
      { type: 'shop', x: 'a', z: 0 },
      { type: 'stop', x: 1e9, z: 0 },
      null,
    ]));
    expect(out).toEqual([{ type: 'hospital', x: 10.1, z: -5, name: 'ЦРЛ' }]);
  });

  it('rejects non-arrays and broken JSON', () => {
    expect(parsePois('{"a":1}')).toBeNull();
    expect(parsePois('not json')).toBeNull();
  });
});

describe('POI_TYPES', () => {
  it('every gathering place is a known type, and the new types survive parsing', () => {
    for (const k of GATHER) expect(POI_TYPES[k]).toBeDefined();
    expect(parsePois(JSON.stringify([{ type: 'shelter', x: 1, z: 2 }, { type: 'pharmacy', x: 3, z: 4 }]))).toHaveLength(2);
  });
});
