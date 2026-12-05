// Save / continue: one slot in localStorage. Saved by the button and after every wave;
// on start the player chooses to continue or begin anew.
import { ICON } from './icons.js';
export const SAVE_KEY = 'podilsk-save';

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
  btn.className = 'btn panel side-btn';
  btn.innerHTML = `${ICON.save}<span class="t">Зберегти</span>`;
  btn.title = 'Зберегти гру (між хвилями)';
  btn.addEventListener('click', () => {
    if (game.state.waveActive) return hud.toast('Зберегти можна після відбою тривоги');
    hud.toast(write() ? 'Гру збережено' : 'Не вдалося зберегти');
  });
  hud.actions.prepend(btn);

  game.onChange((s, ev) => {
    if (ev?.type === 'waveEnd' && !s.gameOver) write();
    if (s.gameOver) localStorage.removeItem(SAVE_KEY);
  });

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { saved = null; }
  if (!saved?.state) return;
  const when = new Date(+saved.at || 0).toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' });
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="panel"><h2>Продовжити гру?</h2>
    <p>Збережено ${when}: хвиля ${Math.round(+saved.state.wave) || 0}, засобів ППО/РЕБ ${Array.isArray(saved.units) ? saved.units.length : 0}</p>
    <div class="row"><button class="btn panel primary" data-a="load">Продовжити</button><button class="btn panel" data-a="new">Нова гра</button></div></div>`;
  m.addEventListener('click', (e) => {
    const a = e.target.dataset?.a;
    if (!a) return;
    if (a === 'load') {
      let ok = false;
      try { ok = game.restore(saved); } catch (err) { console.warn('Load failed:', err.message); }
      if (!ok) hud.toast('Збереження пошкоджене');
    }
    if (a === 'new') localStorage.removeItem(SAVE_KEY);
    m.remove();
  });
  document.body.appendChild(m);
}
