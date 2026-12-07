// "My AD": a button by the shop that lists every placed weapon with its state and kills; a tap on one flies the
// camera to it and opens its card (follow.js).
import { ICON } from './icons.js';
import { picHtml } from './shop.js';

/** onPick(unit): show that unit. */
export function createMyDefense({ root, exclusive, game, onPick }) {
  const btn = document.createElement('button');
  btn.className = 'minebtn btn panel side-btn';
  btn.title = 'Мої засоби ППО і РЕБ';
  root.appendChild(btn);

  const panel = document.createElement('div');
  panel.className = 'mine panel side';
  panel.hidden = true;
  panel.innerHTML = `<div class="row head"><b>Моє ППО</b><button class="x" aria-label="Закрити">${ICON.x}</button></div><ul></ul>`;
  root.appendChild(panel);
  const list = panel.querySelector('ul');

  function draw() {
    const units = game.units;
    btn.innerHTML = `${ICON.gun}<span class="t">Моє ППО</span>${units.length ? `<b class="n">${units.length}</b>` : ''}`;
    if (panel.hidden) return;
    list.innerHTML = units.length
      ? units.map((u, i) => `<li><button data-i="${i}" class="${u.alive ? '' : 'dead'}">${picHtml(u.spec)}<span class="nm">${u.spec.name}${u.level > 1 ? ` · рів. ${u.level}` : ''}<small>${u.status ?? ''}</small></span><b title="Збито">${u.kills}</b></button></li>`).join('')
      : '<li class="empty">Поки нічого не поставлено. Купи засіб у «Магазині».</li>';
  }

  btn.addEventListener('click', () => {
    const open = panel.hidden;
    exclusive(panel);
    panel.hidden = !open;
    btn.classList.toggle('on', open);
    draw();
  });
  panel.querySelector('.x').addEventListener('click', () => { panel.hidden = true; btn.classList.remove('on'); });
  list.addEventListener('click', (e) => {
    const u = game.units[+e.target.closest('[data-i]')?.dataset.i];
    if (!u) return;
    panel.hidden = true; btn.classList.remove('on');
    onPick(u);
  });

  let shown = -1;
  game.onChange(() => { if (game.units.length !== shown) { shown = game.units.length; draw(); } });
  setInterval(() => { if (!panel.hidden) draw(); }, 1000); // states and kills change during a wave
  draw();
}
