import { describe, it, expect } from 'vitest';
import { layoutYards, rectsOverlap, frameRect, inRect } from './yards.js';

const house = (id, x, z, w = 10, d = 8, isApt = false) => ({
  id, isApt, stall: false, ranges: [{}], cx: x, cz: z,
  flat: [x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2],
});
const cityOf = (buildings) => ({ buildings, near: () => buildings });
const noRail = () => -99;

describe('yards', () => {
  it('rect helpers', () => {
    const r = frameRect(0, 0, 1, 0, -2, 2, -1, 1);
    expect(inRect(r, 1.9, 0.9)).toBe(true);
    expect(inRect(r, 2.1, 0)).toBe(false);
    expect(rectsOverlap(r, frameRect(3, 0, 1, 0, -2, 2, -1, 1))).toBe(true);
    expect(rectsOverlap(r, frameRect(5, 0, 0, 1, -1, 1, -1, 1))).toBe(false);
  });

  it('gives a house a plot with the garden away from the street', () => {
    const road = (x, z) => 3 - Math.abs(z - 30); // a street along z = 30, 6 m wide
    const { plots } = layoutYards(cityOf([house(0, 0, 0)]), road, noRail);
    expect(plots).toHaveLength(1);
    const { rect, garden } = plots[0];
    expect(inRect(rect, 0, 0)).toBe(true);
    expect(garden.cz).toBeLessThan(0); // behind the house, the street is at +z
  });

  it('plots do not overlap neighbours or their houses', () => {
    const hs = [house(0, 0, 0), house(1, 14, 0), house(2, 0, 30)];
    const { plots } = layoutYards(cityOf(hs), () => -99, noRail);
    for (const p of plots) for (const h of hs) if (!inRect(p.rect, h.cx, h.cz)) {
      for (let i = 0; i < 8; i += 2) expect(inRect(p.rect, h.flat[i], h.flat[i + 1])).toBe(false);
    }
    for (let i = 0; i < plots.length; i++) for (let j = i + 1; j < plots.length; j++) expect(rectsOverlap(plots[i].rect, plots[j].rect)).toBe(false);
  });

  it('puts a parking lot and a playground beside an apartment block, off the road', () => {
    const { lots, playgrounds, plots } = layoutYards(cityOf([house(0, 0, 0, 60, 12, true)]), () => -99, noRail);
    expect(lots).toHaveLength(1);
    expect(lots[0].stalls).toBeGreaterThan(10);
    expect(playgrounds).toHaveLength(1);
    expect(plots).toHaveLength(0);
    expect(rectsOverlap(lots[0].rect, playgrounds[0])).toBe(false);
  });

  it('leads a driveway from the lot to the nearest street', () => {
    const street = (x, z) => 3.5 - Math.abs(z - 40); // along z = 40, the block's long side faces it
    const { lots } = layoutYards(cityOf([house(0, 0, 0, 60, 12, true)]), street, noRail);
    const { rect, drive } = lots[0];
    expect(rect.cz).toBeGreaterThan(0); // the lot is on the street side
    expect(drive).not.toBe(null);
    expect(drive.cz + Math.abs(drive.a * drive.uz)).toBeGreaterThan(36.5); // reaches the carriageway
  });

  it('adds benches, a bin site, a drying frame and garages without overlaps', () => {
    const { lots, playgrounds, benches, bins, dryers, garages } = layoutYards(cityOf([house(0, 0, 0, 60, 12, true)]), () => -99, noRail);
    expect(benches.length).toBeGreaterThan(2);
    expect(bins).toHaveLength(1);
    expect(dryers).toHaveLength(1);
    expect(garages).toHaveLength(1); // id 0: every third block
    expect(garages[0].n).toBeGreaterThanOrEqual(3);
    const all = [lots[0].rect, ...playgrounds, ...benches, ...bins, ...dryers, garages[0].rect];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(rectsOverlap(all[i], all[j])).toBe(false);
    // benches by the wall on the side away from the parking
    for (const b of benches) expect(Math.sign(b.cz)).toBe(-Math.sign(lots[0].rect.cz));
  });
});
