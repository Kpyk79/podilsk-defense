// Save / continue: one slot in localStorage. Saved by the button and after every wave;
// the main menu (mainMenu.js) offers to continue it.
import { ICON } from './icons.js';
export const SAVE_KEY = 'podilsk-save';
export const BEST_KEY = 'podilsk-arcade-best';

export function createSaveGame({ game, hud }) {
  const write = () => {
    const snap = game.snapshot();
    if (!snap) return false;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(snap));
      return true;
    } catch (err) {
      console.warn('Save failed:', err.message);
      return false;
    }
  };

  const btn = document.createElement('button');
  btn.className = 'savebtn btn panel side-btn';
  btn.innerHTML = `${ICON.save}<span class="t">Зберегти</span>`;
  btn.title = 'Зберегти гру (між хвилями)';
  btn.addEventListener('click', () => {
    if (game.state.waveActive) return hud.toast('Зберегти можна після відбою тривоги');
    hud.toast(write() ? 'Гру збережено' : 'Не вдалося зберегти');
  });
  hud.actions.prepend(btn);

  game.onChange((s, ev) => {
    if (ev?.type === 'waveEnd' && !s.gameOver) write();
    if (s.gameOver && s.mode !== 'arcade') localStorage.removeItem(SAVE_KEY); // a lost arcade run keeps the defence save
  });
  return { write };
}

/** The saved defence game, or null. */
export function readSave() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s?.state ? s : null; } catch { return null; }
}
export const clearSave = () => localStorage.removeItem(SAVE_KEY);
