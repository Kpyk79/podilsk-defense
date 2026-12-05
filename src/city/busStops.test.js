import { describe, it, expect } from 'vitest';
import { snapToRoad, STOPS } from './busStops.js';

describe('bus stops', () => {
  const roads = [['secondary', 10, [0, 0, 100, 0]]];
  it('snaps to the kerb on the side of the point, facing the street', () => {
    const s = snapToRoad(roads, 40, 12);
    expect(s.x).toBeCloseTo(40);
    expect(s.z).toBeCloseTo(7.4);
    expect(Math.abs(s.yaw)).toBeCloseTo(Math.PI); // local +z points to -z, the street
    expect(snapToRoad(roads, 40, -12).z).toBeCloseTo(-7.4);
  });
  it('drops points far from streets and ignores footpaths', () => {
    expect(snapToRoad(roads, 40, 120)).toBeNull();
    expect(snapToRoad([['footway', 3, [0, 0, 100, 0]]], 40, 5)).toBeNull();
  });
  it('has the stops from the transport map', () => expect(STOPS.length).toBeGreaterThan(60));
});
