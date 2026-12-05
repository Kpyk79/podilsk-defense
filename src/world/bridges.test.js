import { describe, it, expect } from 'vitest';
import { setBridges, bridgeLift, embankment, DECK_HEIGHT, RAMP } from './bridges.js';
import { heightAt } from './height.js';

describe('overpass', () => {
  // a 60 m deck along +x over a north-south track; a second bridge over a river only (no rails) is ignored
  const list = setBridges([[10, [0, 0, 60, 0]], [10, [500, 500, 530, 500]]], [[30, -100, 30, 100]]);

  it('raises only bridges that cross the railway', () => expect(list.length).toBe(1));

  it('deck at full height, ramps as embankment down to the ground, nothing under the deck', () => {
    expect(bridgeLift(30, 0, 1, 0)).toBeCloseTo(DECK_HEIGHT);
    expect(embankment(30, 0)).toBe(0); // the tracks stay down
    expect(heightAt(-1, 0)).toBeCloseTo(DECK_HEIGHT, 0); // ramp meets the deck
    expect(heightAt(-RAMP - 1, 0)).toBe(0);
    expect(heightAt(-20, 40)).toBe(0); // well off to the side
  });

  it('a street passing under the deck is not lifted', () => expect(bridgeLift(30, 0, 0, 1)).toBe(0));
});
