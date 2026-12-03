import { describe, it, expect, vi } from 'vitest';

vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null });
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
const { pickPreset, PRESETS } = await import('./quality.js');

describe('pickPreset', () => {
  it('sends weak phones to low, ordinary phones to medium, strong desktops to high', () => {
    expect(pickPreset({ touch: true, cores: 4, memory: 4 })).toBe('low');
    expect(pickPreset({ touch: true, cores: 8, memory: 2 })).toBe('low');
    expect(pickPreset({ touch: true, cores: 8, memory: 8, gpu: 'Mali-G52 MC2' })).toBe('low');
    expect(pickPreset({ touch: true, cores: 8, memory: 8, gpu: 'Adreno (TM) 740' })).toBe('medium');
    expect(pickPreset({ touch: false, cores: 4, memory: 8 })).toBe('medium');
    expect(pickPreset({ touch: false, cores: 12, memory: 16, gpu: 'NVIDIA GeForce RTX 3060' })).toBe('high');
  });

  it('every preset sets every field and low is the lightest', () => {
    const keys = Object.keys(PRESETS.high);
    for (const p of Object.values(PRESETS)) expect(Object.keys(p)).toEqual(keys);
    for (const k of ['trees', 'particles', 'cars', 'peds', 'buses', 'lamps', 'debris', 'precip', 'shadowMap']) {
      expect(PRESETS.low[k]).toBeLessThanOrEqual(PRESETS.medium[k]);
    }
  });
});
