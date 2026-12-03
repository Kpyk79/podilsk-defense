// Pure rules: how time of day and weather change what each sensor can do.
// env = { hour, daylight 0..1, kind: clear|clouds|fog|rain|snow|storm, wind m/s, visibility m, cloud 0..100, temp }

export const WEATHER_NAMES = { clear: 'Ясно', clouds: 'Хмарно', fog: 'Туман', rain: 'Дощ', snow: 'Сніг', storm: 'Гроза' };

/** WMO weather code (Open-Meteo) → our weather kind. */
export function weatherFromCode(code) {
  if (code <= 1) return 'clear';
  if (code <= 3) return 'clouds';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  if (code >= 51) return 'rain';
  return 'clouds';
}

/** 0 at night, 1 in full day, smooth through dawn/dusk (sun elevation in degrees). */
export function daylightFromElevation(elev) {
  return Math.min(1, Math.max(0, (elev + 6) / 16));
}

/** Rough sun elevation for Podilsk (47.7°N) by local solar hour and day of year. */
export function sunElevation(hour, dayOfYear = 172) {
  const lat = (47.75 * Math.PI) / 180;
  const decl = ((-23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10))) * Math.PI) / 180;
  const ha = ((hour - 12) * 15 * Math.PI) / 180;
  const s = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  return (Math.asin(s) * 180) / Math.PI;
}

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Effect of the conditions on one AD unit spec.
 * Returns { range (effective metres), grounded (cannot operate), notes: [why it is worse] }.
 */
export function sensorEffect(spec, env) {
  const notes = [];
  let mul = 1;
  const d = env.daylight;
  const wet = env.kind === 'rain' || env.kind === 'storm';
  const visCap = (k) => {
    const cap = (env.visibility * k) / spec.range;
    if (cap < mul) { mul = cap; notes.push(`видимість ${(env.visibility / 1000).toFixed(1)} км`); }
  };
  switch (spec.sensor) {
    case 'eye':
      if (d < 0.9) { mul *= lerp(0.2, 1, d); notes.push(d < 0.2 ? 'ніч: ціль видно лише впритул' : 'сутінки'); }
      if (wet) { mul *= 0.75; notes.push('опади'); }
      if (env.kind === 'snow') { mul *= 0.6; notes.push('сніг'); }
      visCap(1);
      break;
    case 'thermal':
      if (d < 0.5) { mul *= lerp(0.65, 1, d * 2); notes.push('ніч: тепловізор'); }
      if (wet || env.kind === 'snow') { mul *= 0.8; notes.push('опади'); }
      visCap(1.5);
      break;
    case 'ir':
      if (wet || env.kind === 'snow') { mul *= 0.7; notes.push('опади глушать ІЧ-ГСН'); }
      if (env.cloud > 85) { mul *= 0.85; notes.push('щільна хмарність'); }
      visCap(1.3);
      break;
    case 'radar':
      if (env.kind === 'storm') { mul *= 0.85; notes.push('грозові засвітки'); } else if (wet) mul *= 0.95;
      break;
    case 'fpv':
      if (d < 0.5) { mul *= lerp(0.75, 1, d * 2); notes.push('ніч: тепловізійна камера'); }
      if (wet || env.kind === 'snow') { mul *= 0.6; notes.push('опади'); }
      visCap(1.5);
      break;
    default:
      break;
  }
  const grounded = spec.sensor === 'fpv' && (env.wind > 14 || env.kind === 'storm');
  if (grounded) notes.push(env.kind === 'storm' ? 'гроза: дрони не злітають' : `вітер ${Math.round(env.wind)} м/с: дрони не злітають`);
  return { range: spec.range * Math.max(0.05, Math.min(1, mul)), grounded, notes };
}
