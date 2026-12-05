import { describe, it, expect } from 'vitest';
import { shortName } from './placeSigns.js';

describe('shortName', () => {
  it('keeps short names, drops quotes', () => {
    expect(shortName('shop', 'Краля')).toBe('Краля');
    expect(shortName('food', 'Корчма "Де-Да"')).toBe('Корчма Де-Да');
  });
  it('long official names become what the street calls them', () => {
    expect(shortName('police', 'Подільське районне управління поліції')).toBe('Поліція');
    expect(shortName('school', 'НВК "ЗОШ I - III ст. - ліцей"')).toBe('Школа');
  });
  it('long shop names keep their first words', () => {
    expect(shortName('shop', 'Аптека оптових цін на Соборній')).toBe('Аптека оптових');
  });
});
