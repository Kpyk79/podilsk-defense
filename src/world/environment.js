// Time of day and weather: drives the sky, sun/moon, fog, lit windows, rain/snow and wind,
// and tells the game how well each AD sensor works right now.
import * as THREE from 'three';
import { createSeasons } from './season.js';
import { QUALITY } from '../quality.js';
import { sensorEffect, sunElevation, daylightFromElevation, weatherFromCode } from './conditions.js';

const LAT = 47.7497, LON = 29.5305;
const TZ = 'Europe/Kyiv';
const DAY_FOG = new THREE.Color(0xc9b8a4), GREY_FOG = new THREE.Color(0x8e959b), NIGHT_FOG = new THREE.Color(0x0a0d13);

/** Clock time in Kyiv as fractional hours, and the UTC offset in hours. */
function kyivClock(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(date).map((p) => [p.type, p.value]));
  const clock = +parts.hour + +parts.minute / 60;
  const utc = date.getUTCHours() + date.getUTCMinutes() / 60;
  return { clock, offset: ((clock - utc + 36) % 24) - 12 };
}
const dayOfYear = (d = new Date()) => Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);

/** Current weather in Podilsk from Open-Meteo (free, no key). Only the town's public coordinates are sent. */
export async function fetchWeather() {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}`
    + '&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,visibility&wind_speed_unit=ms';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo: HTTP ${res.status}`);
  const c = (await res.json()).current;
  if (!c) throw new Error('Open-Meteo: no current data');
  return {
    kind: weatherFromCode(c.weather_code), temp: c.temperature_2m, cloud: c.cloud_cover,
    wind: c.wind_speed_10m, windDir: c.wind_direction_10m, visibility: Math.max(100, c.visibility ?? 20000),
  };
}

export const WEATHER_PRESETS = {
  clear: { cloud: 5, visibility: 25000 },
  clouds: { cloud: 90, visibility: 15000 },
  fog: { cloud: 100, visibility: 350 },
  rain: { cloud: 100, visibility: 5000 },
  snow: { cloud: 100, visibility: 2500 },
  storm: { cloud: 100, visibility: 2000 },
};

export function createEnvironment(view, effects) {
  const { scene, renderer, sky, sun, hemi, sunDir, lightDir, bloom } = view;
  const seasons = createSeasons(scene);
  const listeners = new Set();
  const state = {
    autoTime: true, hour: 14,
    autoWeather: true, source: 'завантаження…',
    weather: { kind: 'clear', temp: 15, cloud: 10, wind: 3, windDir: 250, visibility: 25000 },
  };
  const env = { daylight: 1, kind: 'clear', wind: 3, visibility: 25000, cloud: 10 };
  let windowMats = null; // collected on first use: materials may still be swapped for cheaper ones after build
  const collectWindows = () => {
    const list = [];
    scene.traverse((o) => { if (o.material?.emissiveMap && !list.includes(o.material)) { o.material.userData.baseEmissive ??= o.material.emissiveIntensity; list.push(o.material); } });
    return list;
  };

  // rain / snow around the camera target
  const N = QUALITY.precip;
  const BOX = 700, TOP = 450;
  const precipPos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) precipPos.set([(Math.random() - 0.5) * BOX, Math.random() * TOP, (Math.random() - 0.5) * BOX], i * 3);
  const precipGeo = new THREE.BufferGeometry();
  precipGeo.setAttribute('position', new THREE.BufferAttribute(precipPos, 3).setUsage(THREE.DynamicDrawUsage));
  const precipMat = new THREE.PointsMaterial({ color: 0xaec4d8, size: 0.9, transparent: true, opacity: 0.55, depthWrite: false });
  const precip = new THREE.Points(precipGeo, precipMat);
  precip.frustumCulled = false;
  precip.visible = false;
  scene.add(precip);
  let precipOn = false;

  // night: a soft light over the centre of the view so the town stays readable (always added: no shader recompiles)
  const glow = new THREE.PointLight(0xd8e2ff, 0, 1, 0);
  scene.add(glow);
  let night = 0;

  let lastLook = '', lastEnvDaylight = -1, weatherTimer = 0, clockTimer = 0, flash = 0;
  const emit = () => listeners.forEach((fn) => fn(state, env));

  async function refreshWeather() {
    try {
      const w = await fetchWeather();
      if (state.autoWeather) { state.weather = w; state.source = 'Open-Meteo, зараз у Подільську'; apply(); }
    } catch (err) {
      console.warn('Weather fetch failed:', err.message);
      if (state.autoWeather) { state.source = 'немає зв’язку з сервісом погоди'; emit(); }
    }
  }

  function solarHour() {
    const { offset } = kyivClock();
    return (((state.hour - offset + LON / 15) % 24) + 24) % 24;
  }

  function apply() {
    const w = state.weather;
    const elev = sunElevation(solarHour(), dayOfYear());
    const az = THREE.MathUtils.degToRad(180 + (solarHour() - 12) * 15); // compass azimuth, 0 = north
    sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elev), Math.PI - az);
    sky.material.uniforms.sunPosition.value.copy(sunDir);
    const daylight = daylightFromElevation(elev);
    const overcast = Math.min(1, w.cloud / 100);
    seasons.apply(w);
    Object.assign(env, { daylight, kind: w.kind, wind: w.wind, visibility: w.visibility, cloud: w.cloud, hour: state.hour, temp: w.temp });

    if (elev > -2) {
      lightDir.copy(sunDir);
      if (lightDir.y < 0.05) lightDir.setY(0.05).normalize();
      const low = THREE.MathUtils.clamp(elev / 25, 0, 1);
      sun.color.setRGB(1, 0.65 + 0.25 * low, 0.45 + 0.4 * low);
      sun.intensity = 4.2 * THREE.MathUtils.clamp((elev + 2) / 12, 0, 1) * (1 - overcast * 0.75);
    } else { // moonlight
      lightDir.set(-sunDir.x, 0.6, -sunDir.z).normalize();
      sun.color.set(0x9fb4ff);
      sun.intensity = 0.6 * (1 - overcast * 0.6);
    }
    night = 1 - daylight;
    hemi.intensity = 0.22 * night + 0.16 * daylight + 0.3 * daylight * (1 - overcast * 0.3) + overcast * 0.12 * daylight;
    renderer.toneMappingExposure = 0.68 + (1 - daylight) * 0.3;
    if (bloom) { // only lights glow: by day nothing lit by the sun crosses the threshold
      bloom.threshold = 0.9 + 2.6 * daylight;
      bloom.strength = 0.45 - 0.3 * daylight;
    }
    scene.environmentIntensity = 0.04 + 0.31 * daylight * (1 - overcast * 0.4);
    const u = sky.material.uniforms;
    u.turbidity.value = 6 + overcast * 12;
    u.rayleigh.value = 1.6 - overcast * 1.2;

    const fogColor = DAY_FOG.clone().lerp(GREY_FOG, overcast).lerp(NIGHT_FOG, 1 - daylight);
    scene.fog.color.copy(fogColor);
    scene.fog.density = THREE.MathUtils.clamp(1.6 / w.visibility, 0.00011, 0.0011);
    // a low overcast hides the sky dome: show the fog colour instead
    sky.visible = overcast < 0.8 && w.kind !== 'fog';
    scene.background = sky.visible ? null : fogColor;

    windowMats ??= collectWindows();
    for (const m of windowMats) m.emissiveIntensity = m.userData.baseEmissive * (0.25 + 3 * (1 - daylight));
    const wet = w.kind === 'rain' || w.kind === 'storm';
    precipOn = wet || w.kind === 'snow';
    precipMat.size = w.kind === 'snow' ? 1.6 : 0.8;
    precipMat.color.set(w.kind === 'snow' ? 0xffffff : 0xaec4d8);
    precipMat.opacity = w.kind === 'snow' ? 0.85 : 0.45;
    const wr = THREE.MathUtils.degToRad(w.windDir + 180); // wind blows *from* windDir
    effects.setWind?.(Math.sin(wr) * w.wind * 0.6, -Math.cos(wr) * w.wind * 0.6);

    if (Math.abs(daylight - lastEnvDaylight) > 0.08 || lastEnvDaylight < 0) { view.refreshEnv(); lastEnvDaylight = daylight; }
    emit();
  }

  function update(dt, target) {
    const dist = view.camera.position.distanceTo(target);
    glow.intensity = 1.4 * night;
    glow.distance = dist * 1.4 + 300;
    glow.position.set(target.x, target.y + dist * 0.45 + 60, target.z);
    clockTimer -= dt;
    if (state.autoTime && clockTimer <= 0) {
      clockTimer = 20;
      const h = kyivClock().clock;
      if (Math.abs(h - state.hour) > 0.05) { state.hour = h; apply(); }
    }
    if (state.autoWeather) {
      weatherTimer -= dt;
      if (weatherTimer <= 0) { weatherTimer = 900; refreshWeather(); }
    }
    // the flakes fill a 700 m box round the view target: from far out it would read as a cloud over one block
    precip.visible = precipOn && view.camera.position.distanceTo(target) < 900;
    if (precip.visible) {
      const w = state.weather;
      const snow = w.kind === 'snow';
      const fall = snow ? 1.4 : 11;
      const wr = THREE.MathUtils.degToRad(w.windDir + 180);
      const wx = Math.sin(wr) * w.wind, wz = -Math.cos(wr) * w.wind;
      precip.position.set(target.x, target.y, target.z);
      for (let i = 0; i < N; i++) {
        const k = i * 3;
        precipPos[k + 1] -= fall * dt;
        precipPos[k] += (wx + (snow ? Math.sin(i + precipPos[k + 1] * 0.05) : 0)) * dt;
        precipPos[k + 2] += wz * dt;
        if (precipPos[k + 1] < 0) precipPos[k + 1] += TOP;
        if (precipPos[k] > BOX / 2) precipPos[k] -= BOX; else if (precipPos[k] < -BOX / 2) precipPos[k] += BOX;
        if (precipPos[k + 2] > BOX / 2) precipPos[k + 2] -= BOX; else if (precipPos[k + 2] < -BOX / 2) precipPos[k + 2] += BOX;
      }
      precipGeo.attributes.position.needsUpdate = true;
    }
    if (state.weather.kind === 'storm') { // lightning
      if (flash <= 0 && Math.random() < dt / 9) flash = 0.25;
      if (flash > 0) { flash -= dt; hemi.intensity += flash > 0.12 ? 2 : -2; if (flash <= 0) apply(); }
    }
  }

  return {
    state, env, update,
    /** Call after materials were swapped (lite presets) so night windows drive the new ones. */
    refreshMaterials: () => { windowMats = null; seasons.refresh(); apply(); },
    effect: (spec) => sensorEffect(spec, env),
    onChange: (fn) => { listeners.add(fn); fn(state, env); },
    setTime(auto, hour) {
      state.autoTime = auto;
      if (!auto && Number.isFinite(hour)) state.hour = ((hour % 24) + 24) % 24;
      clockTimer = 0;
      apply();
    },
    setWeather(auto, patch = {}) {
      state.autoWeather = auto;
      if (auto) { state.source = 'завантаження…'; weatherTimer = 0; } else {
        const kind = patch.kind ?? state.weather.kind;
        state.weather = { ...state.weather, ...(patch.kind ? WEATHER_PRESETS[kind] : {}), ...patch };
        state.source = 'вручну';
      }
      apply();
    },
    init() { state.hour = kyivClock().clock; apply(); },
  };
}
