// Picks a graphics preset for the device. Override with ?q=low|high in the URL.
const PRESETS = {
  high: { name: 'high', pixelRatio: 2, shadowMap: 4096, shadowSize: 900, antialias: true, bloom: true, trees: 26000, particles: 6000 },
  low: { name: 'low', pixelRatio: 1.5, shadowMap: 2048, shadowSize: 600, antialias: true, bloom: false, trees: 8000, particles: 2500 },
};

function detect() {
  const forced = new URLSearchParams(location.search).get('q');
  if (forced in PRESETS) return forced;
  const touch = matchMedia('(pointer: coarse)').matches;
  const weak = (navigator.hardwareConcurrency ?? 4) <= 4 || (navigator.deviceMemory ?? 8) <= 4;
  return touch || weak ? 'low' : 'high';
}

export const QUALITY = PRESETS[detect()];
