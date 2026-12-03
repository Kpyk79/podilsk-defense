import { describe, it, expect } from 'vitest';
import { weatherFromCode, sensorEffect, sunElevation, daylightFromElevation } from './conditions.js';

const day = { daylight: 1, kind: 'clear', wind: 3, visibility: 20000, cloud: 10 };
const night = { ...day, daylight: 0 };

describe('conditions', () => {
  it('maps WMO codes', () => {
    expect(weatherFromCode(0)).toBe('clear');
    expect(weatherFromCode(3)).toBe('clouds');
    expect(weatherFromCode(45)).toBe('fog');
    expect(weatherFromCode(63)).toBe('rain');
    expect(weatherFromCode(73)).toBe('snow');
    expect(weatherFromCode(95)).toBe('storm');
  });

  it('night blinds naked-eye gunners but not radar', () => {
    expect(sensorEffect({ sensor: 'eye', range: 2000 }, night).range).toBeLessThan(500);
    expect(sensorEffect({ sensor: 'radar', range: 3500 }, night).range).toBe(3500);
  });

  it('fog caps optical range by visibility', () => {
    expect(sensorEffect({ sensor: 'eye', range: 2000 }, { ...day, kind: 'fog', visibility: 300 }).range).toBeCloseTo(300);
  });

  it('strong wind grounds interceptor drones', () => {
    expect(sensorEffect({ sensor: 'fpv', range: 3000 }, { ...day, wind: 16 }).grounded).toBe(true);
    expect(sensorEffect({ sensor: 'fpv', range: 3000 }, day).grounded).toBe(false);
  });

  it('sun is up at noon and down at midnight in summer', () => {
    expect(sunElevation(12)).toBeGreaterThan(60);
    expect(sunElevation(0)).toBeLessThan(-10);
    expect(daylightFromElevation(-20)).toBe(0);
  });
});

import { streetDensity } from '../city/density.js';
describe('street density', () => {
  it('peaks at rush hours and is quiet at night', () => {
    expect(streetDensity(7.5)).toBeGreaterThan(0.9);
    expect(streetDensity(17.5)).toBeGreaterThan(0.9);
    expect(streetDensity(13)).toBeGreaterThan(streetDensity(10.5));
    expect(streetDensity(3)).toBeLessThan(0.12);
    expect(streetDensity(27.5)).toBeCloseTo(streetDensity(3.5));
  });
});
