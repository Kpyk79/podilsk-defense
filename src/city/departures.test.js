import { it, expect } from 'vitest';

import { frameRect, exitPath } from './yards.js';

// a lot north of a block (u = -z, away from it), row along x; driveway out of the far side to a street at z = -40
const lot = frameRect(0, -10, 0, -1, -2.75, 2.75, -15, 15);
const far = frameRect(0, -12.75, 0, -1, -0.5, 25, -2, 2);

it('leaves the stall into the lane, then along the driveway to the street', () => {
  const pts = exitPath({ x: 8, z: -10, lot, drive: far, s: lot.uz < 0 ? -8 : 8 });
  expect(pts[0]).toEqual([8, -10]);
  expect(pts[1][1]).toBeCloseTo(-15.75); // 3 m past the row, away from the block
  expect(pts.at(-1)[1]).toBeCloseTo(-37.75); // street end of the driveway
  expect(pts.at(-1)[0]).toBeCloseTo(0);
});

it('heads for the end of the row when the driveway leaves from there', () => {
  const side = frameRect(-15, -10, -1, 0, -0.5, 20, -2, 2); // west out of the row's end
  const pts = exitPath({ x: 8, z: -10, lot, drive: side, s: 8 });
  expect(pts[2][0]).toBeLessThan(-15); // past the west end
  expect(pts.at(-1)[0]).toBeCloseTo(-35);
});
