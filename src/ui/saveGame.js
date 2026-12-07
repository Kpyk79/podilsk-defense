// Save / continue: one slot in localStorage. Saved by the button and after every wave;
// on start the player chooses to continue or begin anew.
import { ICON } from './icons.js';
import { leaderboardOn, openBoard } from './leaderboardUi.js';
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
    if (s.gameOver && s.mode !== 'arcade') localStorage.removeItem(SAVE_KEY); // a lost arcade run keeps the defence save
  });

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { saved = null; }
  if (!saved?.state) saved = null;
  const best = Math.round(+localStorage.getItem(BEST_KEY)) || 0;
  const when = saved && new Date(+saved.at || 0).toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' });
  // start screen: carry on the defence, begin it anew, or play an arcade run
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="panel start"><h2>Небо над Подільськом</h2>
    <div class="mode"><b>Оборона</b><p>${saved ? `Збережено ${when}: хвиля ${Math.round(+saved.state.wave) || 0}, засобів ППО/РЕБ ${Array.isArray(saved.units) ? saved.units.length : 0}` : 'Хвиля за хвилею, у своєму темпі; гра зберігається.'}</p>
      <div class="row">${saved ? '<button class="btn panel primary" data-a="load">Продовжити</button>' : ''}<button class="btn panel${saved ? '' : ' primary'}" data-a="new">${saved ? 'Нова гра' : 'Грати'}</button></div></div>
    <div class="mode arcade"><b>Аркада</b><p>Безкінечні хвилі без пауз, комбо за збиття поспіль, прокачка зброї, відсотки на заощадження, штрафи за влучання. ${best ? `Рекорд: <b>${best.toLocaleString('uk-UA')}</b> очок.` : ''}</p>
      <div class="row"><button class="btn panel" data-a="arcade">Грати в аркаду</button>${leaderboardOn() ? '<button class="btn panel" data-a="board">Таблиця лідерів</button>' : ''}</div></div></div>`;
  m.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'board') { openBoard(); return; }
    if (a === 'arcade') { const err = game.startArcade(); if (err) hud.toast(err); }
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
