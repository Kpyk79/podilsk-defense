// How busy the streets are by clock hour: quiet nights, rush hours at 07:00, 13:00 and 17:00.
const gauss = (h, mu, w) => Math.exp(-(((h - mu) / w) ** 2));

/** 0..1 share of the traffic/pedestrian pool that is out at clock hour `h`. */
export function streetDensity(h) {
  const hour = ((h % 24) + 24) % 24;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const day = smooth(5, 8, hour) * (1 - smooth(20, 23.5, hour));
  const peaks = 0.62 * gauss(hour, 7.5, 1) + 0.38 * gauss(hour, 13, 1.1) + 0.68 * gauss(hour, 17.5, 1.3);
  return Math.min(1, 0.07 + 0.38 * day + peaks);
}
