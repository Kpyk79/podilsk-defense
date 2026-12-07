// Graphics presets. Picked for the device on first run, then remembered; the player can switch in
// «Час і погода → Графіка». Override with ?q=low|medium|high in the URL.
export const PRESETS = {
  high: {
    name: 'high', label: 'Висока', pixelRatio: 2, minPixelRatio: 1, antialias: true, shadowMap: 4096, shadowSize: 900, bloom: true,
    trees: 26000, treeDetail: 1, particles: 6000, cars: 1100, peds: 1800, buses: 40, lamps: 6000, terrainStep: 25,
    flashLights: 6, debris: 500, precip: 9000, drawDistance: 6000, lite: false, parked: 1, maxZoom: 4500,
  },
  medium: {
    name: 'medium', label: 'Середня', pixelRatio: 1.5, minPixelRatio: 0.8, antialias: true, shadowMap: 2048, shadowSize: 600, bloom: false,
    trees: 8000, treeDetail: 0, particles: 2500, cars: 450, peds: 650, buses: 18, lamps: 2500, terrainStep: 40,
    flashLights: 3, debris: 200, precip: 3500, drawDistance: 3500, lite: true, parked: 0.6, maxZoom: 4500,
  },
  // weak phones: no shadows or antialiasing, native-or-lower resolution, a thinner town
  low: {
    name: 'low', label: 'Низька', pixelRatio: 1, minPixelRatio: 0.6, antialias: false, shadowMap: 0, shadowSize: 600, bloom: false,
    trees: 2500, treeDetail: 0, particles: 1000, cars: 160, peds: 200, buses: 8, lamps: 700, terrainStep: 60,
    flashLights: 1, debris: 60, precip: 1000, drawDistance: 2000, lite: true, parked: 0.3, maxZoom: 2500, // parked: share of yard parking stalls with a car
  },
};
const KEY = 'podilsk-quality';

// GPUs that struggle with this scene (old/low-end mobile)
const WEAK_GPU = /Mali-(4|T[0-9]|G(31|51|52|57|68))|Adreno \(TM\) ([1-5]\d\d|6[0-1]\d)|PowerVR|SGX|Apple A(9|10|11)\b|Intel\(R\) HD Graphics [2-5]\d\d\d?\b/i;

function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return (ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || '';
  } catch {
    return '';
  }
}

/** Device class → preset name. Pure, for tests. */
export function pickPreset({ touch, cores = 4, memory = 4, gpu = '' }) {
  if (WEAK_GPU.test(gpu) || memory <= 3 || (touch && cores <= 4)) return 'low';
  if (touch || cores <= 4 || memory <= 4) return 'medium';
  return 'high';
}

function detect() {
  if (typeof location === 'undefined') return 'high'; // tests (node): no browser to look at
  const forced = new URLSearchParams(location.search).get('q');
  if (forced in PRESETS) return forced;
  const saved = localStorage.getItem(KEY);
  if (saved in PRESETS) return saved;
  return pickPreset({
    touch: matchMedia('(pointer: coarse)').matches,
    cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory, gpu: gpuName(),
  });
}

export const QUALITY = PRESETS[detect()];

/** Remembers the choice and reloads (counts of trees, cars etc. are fixed when the town is built). */
export function setQuality(name) {
  if (!(name in PRESETS)) return;
  localStorage.setItem(KEY, name);
  const url = new URL(location.href);
  url.searchParams.delete('q');
  location.replace(url);
}
