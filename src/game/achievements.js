// Achievements: goals checked on every game update, unlocked once and remembered on this device.
// `test(s, e, w)` gets the game state, the update's event and what this wave started with (w.hits, w.killed).
import { CONFIG } from '../config.js';

export const ACH_KEY = 'podilsk-achievements';

const waveDone = (e) => e?.type === 'waveEnd';
export const ACHIEVEMENTS = [
  { id: 'first', icon: 'target', name: 'Перше збиття', desc: 'Збий першу ціль', test: (s) => s.kills >= 1 },
  { id: 'kills100', icon: 'rank', name: 'Сотня', desc: 'Збий 100 цілей за одну гру', test: (s) => s.kills >= 100 },
  { id: 'kills500', icon: 'shield', name: 'Небесний щит', desc: 'Збий 500 цілей за одну гру', test: (s) => s.kills >= 500 },
  { id: 'jet', icon: 'plane', name: 'Наздогнав реактивну', desc: 'Збий реактивну Герань', test: (s, e) => e?.type === 'kill' && e.cls === 'jet' },
  { id: 'missile', icon: 'rocket', name: 'Ракетник', desc: 'Збий крилату ракету', test: (s, e) => e?.type === 'kill' && e.cls === 'missile' },
  { id: 'wave5', icon: 'bell', name: 'Перші відбої', desc: 'Відбий 5 хвиль', test: (s, e) => waveDone(e) && s.wave >= 5 },
  { id: 'wave15', icon: 'medal', name: 'Ветеран', desc: 'Відбий 15 хвиль', test: (s, e) => waveDone(e) && s.wave >= 15 },
  { id: 'wave30', icon: 'castle', name: 'Незламне місто', desc: 'Відбий 30 хвиль', test: (s, e) => waveDone(e) && s.wave >= 30 },
  { id: 'clean', icon: 'clear', name: 'Чисте небо', desc: 'Відбий хвилю від 3-ї без жодного влучання в будинок', test: (s, e, w) => waveDone(e) && s.wave >= 3 && s.buildingsHit === w.hits },
  { id: 'nodead', icon: 'heart', name: 'Без жертв', desc: 'Відбий 10 хвиль без жодного загиблого', test: (s, e) => waveDone(e) && s.wave >= 10 && s.killed === 0 },
  { id: 'arsenal', icon: 'gun', name: 'Арсенал', desc: 'Тримай на карті 15 засобів ППО і РЕБ', test: (s, e, w) => w.units >= 15 },
  { id: 'combo', icon: 'flame', name: 'Комбо ×5', desc: 'Аркада: збивай поспіль до множника ×5', test: (s) => s.mode === 'arcade' && s.combo >= CONFIG.arcade.comboMax },
  { id: 'maxed', icon: 'star', name: 'Максимальна прокачка', desc: `Аркада: прокачай засіб до ${CONFIG.arcade.maxLevel} рівня`, test: (s, e) => e?.type === 'upgraded' && e.level >= CONFIG.arcade.maxLevel },
  { id: 'score50k', icon: 'trophy', name: '50 тисяч', desc: 'Аркада: набери 50 000 очок', test: (s) => s.mode === 'arcade' && s.score >= 50000 },
  { id: 'rich', icon: 'coins', name: 'Скарбник', desc: 'Назбирай 100 000 ₴ бюджету', test: (s) => s.money >= 100000 },
];

/** Unlocked ids from storage; anything malformed or unknown is dropped. */
export function loadUnlocked(storage = globalThis.localStorage) {
  let a = null;
  try { a = JSON.parse(storage?.getItem(ACH_KEY)); } catch { a = null; }
  return new Set(Array.isArray(a) ? a.filter((id) => ACHIEVEMENTS.some((x) => x.id === id)) : []);
}

/** Ids newly reached by this update (not yet in `unlocked`). Pure, for tests. */
export const newlyReached = (unlocked, s, e, w) => ACHIEVEMENTS.filter((a) => !unlocked.has(a.id) && a.test(s, e, w)).map((a) => a.id);

/** Watches the game, unlocks and remembers achievements; `onUnlock(achievement)` shows each new one. */
export function createAchievements({ game, onUnlock }) {
  const unlocked = loadUnlocked();
  const w = { hits: 0, units: 0 };
  game.onChange((s, e) => {
    if (e === 'waveStart' || e === 'loaded') w.hits = s.buildingsHit;
    if (e === 'placed' || e?.type === 'sold' || e === 'loaded') w.units = game.units.filter((u) => u.alive).length;
    if (e === 'loaded') return; // a restored game does not unlock anything by itself
    const ids = newlyReached(unlocked, s, e, w);
    if (!ids.length) return;
    ids.forEach((id) => unlocked.add(id));
    try { localStorage.setItem(ACH_KEY, JSON.stringify([...unlocked])); } catch { /* private mode: not remembered */ }
    ids.forEach((id) => onUnlock(ACHIEVEMENTS.find((a) => a.id === id)));
  });
  return { unlocked };
}
