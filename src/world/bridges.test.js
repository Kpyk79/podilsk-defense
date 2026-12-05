import { describe, it, expect, beforeAll } from 'vitest';
import { setBridges, bridgeLift, embankment, footbridgeRoads, DECK_HEIGHT, RAMP, STAIRS } from './bridges.js';
import { heightAt } from './height.js';

describe('overpass', () => {
  // a 60 m deck along +x over a north-south track; a second bridge over a river only (no rails) is ignored
  let list;
  beforeAll(() => { list = setBridges([[10, [0, 0, 60, 0]], [10, [500, 500, 530, 500]]], [[30, -100, 30, 100]]); });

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

describe('footbridge', () => {
  // 40 m footbridge along +x over a track; an OSM footway runs through it at an angle
  let roads;
  beforeAll(() => {
    setBridges([[2, [0, 0, 40, 0], 1]], [[20, -100, 20, 100]]);
    roads = footbridgeRoads([['footway', 2, [-60, 5, 100, -5]], ['residential', 6, [0, 50, 40, 50]]]);
  });

  it('reroutes the footway up the stairs and over the deck', () => {
    const stairs = roads.find((r) => r[0] === 'stairs')[2];
    expect(stairs[0]).toBeCloseTo(-STAIRS - 2);
    const foot = roads.filter((r) => r[0] === 'footway');
    expect(foot.length).toBe(2);
    const ends = [stairs.slice(0, 2), stairs.slice(-2)].map(String);
    expect(ends).toContain(String(foot[0][2].slice(-2))); // joined to the walk, so the graph connects
    expect(ends).toContain(String(foot[1][2].slice(0, 2)));
    expect(roads.some((r) => r[0] === 'residential')).toBe(true);
  });

  it('walkers climb the stairs: half way up is half the deck height', () => {
    expect(bridgeLift(-STAIRS / 2, 0, 1, 0)).toBeCloseTo(DECK_HEIGHT / 2);
    expect(bridgeLift(20, 0, 1, 0)).toBeCloseTo(DECK_HEIGHT);
    expect(bridgeLift(-STAIRS - 1, 0, 1, 0)).toBe(0);
  });
});
