import { describe, it, expect } from 'vitest';
import { relationRings, streetLabels, placeKind, yardFootbridges } from './osm2city.mjs';

const p = (lat, lon) => ({ lat, lon });
describe('relationRings', () => {
  it('joins outer ways (one reversed) into a closed ring and skips inner ones', () => {
    const rings = relationRings([
      { type: 'way', role: 'outer', geometry: [p(0, 0), p(0, 1), p(1, 1)] },
      { type: 'way', role: 'outer', geometry: [p(0, 0), p(1, 0), p(1, 1)] },
      { type: 'way', role: 'inner', geometry: [p(0.2, 0.2), p(0.2, 0.4), p(0.4, 0.4), p(0.2, 0.2)] },
    ]);
    expect(rings).toEqual([[p(0, 0), p(0, 1), p(1, 1), p(1, 0), p(0, 0)]]);
  });
});

describe('map labels', () => {
  it('labels a short street once, a long one every ~400 m, and skips stubs', () => {
    const labels = streetLabels([['Коротка', [0, 0, 200, 0]], ['Довга', [0, 100, 1300, 100]], ['Тупик', [0, 0, 30, 0]]]);
    expect(labels.filter(([n]) => n === 'Коротка')).toEqual([['Коротка', 100, 0]]);
    expect(labels.filter(([n]) => n === 'Довга').map(([, x]) => x)).toEqual([200, 600, 1000]);
    expect(labels.some(([n]) => n === 'Тупик')).toBe(false);
  });

  it('sorts named features into pin kinds and ignores unnamed ones', () => {
    expect(placeKind({ amenity: 'school', name: 'Ліцей №1' })).toBe('school');
    expect(placeKind({ shop: 'chemist', name: 'Аптека' })).toBe('pharmacy');
    expect(placeKind({ shop: 'supermarket', name: 'АТБ' })).toBe('shop');
    expect(placeKind({ landuse: 'retail', name: 'Міський ринок' })).toBe('shop');
    expect(placeKind({ amenity: 'school' })).toBe(null);
  });
});

it('a footway over a rail yard becomes a footbridge, a level crossing does not', () => {
  const rails = Array.from({ length: 6 }, (_, k) => [k * 5, -50, k * 5, 50]);
  const yard = yardFootbridges([['footway', 2, [-20, 0, 60, 0]]], rails);
  expect(yard).toEqual([[2, [-5, 0, 30, 0], 1]]);
  expect(yardFootbridges([['footway', 2, [-20, 0, 12, 0]]], rails)).toEqual([]);
});
