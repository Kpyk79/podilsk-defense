// "My AD": a button by the shop that lists every placed weapon with its state and kills; a tap on one flies the
// camera to it and opens its card (follow.js). Each row also has the card's controls: upgrade, repair, move, sell.
import { ICON } from './icons.js';
import { picHtml } from './shop.js';

const money = (n) => n.toLocaleString('uk-UA');

/** onPick(unit): show that unit. onMove(unit): start moving it. toast(text): a short message. */
export function createMyDefense({ root, exclusive, game, onPick, onMove, toast }) {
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
  let selling = null; // the unit whose "sell" was tapped once and waits for the second tap

  function actsHtml(u, i) {
    const up = game.nextUpgrade(u), fix = game.repairCost(u), refund = game.refundOf(u);
    const cash = game.state.money;
    return `<div class="acts">${
      fix !== null ? `<button class="small" data-a="repair" data-i="${i}" title="Швидкий ремонт −${money(fix)}" ${cash < fix ? 'disabled' : ''}>${ICON.wrench}</button>` : ''}${
      u.alive ? `<button class="small" data-a="up" data-i="${i}" title="${up === null ? 'Максимальний рівень' : `Прокачати −${money(up)}`}" ${up === null || cash < up ? 'disabled' : ''}>${ICON.up}${up === null ? '' : `<span>${money(up)}</span>`}</button>` : ''
    }<button class="small" data-a="move" data-i="${i}" title="Перемістити">${ICON.move}</button><button class="small danger${selling === u ? ' on' : ''}" data-a="sell" data-i="${i}" title="${u.alive ? `Продати +${money(refund)}` : 'Прибрати уламки'}">${
      selling === u ? (u.alive ? `+${money(refund)}?` : 'Прибрати?') : ICON.x}</button></div>`;
  }

  function draw() {
    const units = game.units;
    btn.innerHTML = `${ICON.gun}<span class="t">Моє ППО</span>${units.length ? `<b class="n">${units.length}</b>` : ''}`;
    if (panel.hidden) return;
    list.innerHTML = units.length
      ? units.map((u, i) => `<li><button data-i="${i}" class="pick${u.alive ? '' : ' dead'}">${picHtml(u.spec)}<span class="nm">${u.spec.name}${u.level > 1 ? ` · рів. ${u.level}` : ''}<small>${u.status ?? ''}</small></span><b title="Збито">${u.kills}</b></button>${actsHtml(u, i)}</li>`).join('')
      : '<li class="empty">Поки нічого не поставлено. Купи засіб у «Магазині».</li>';
  }

  const close = () => { panel.hidden = true; btn.classList.remove('on'); selling = null; };
  btn.addEventListener('click', () => {
    const open = panel.hidden;
    exclusive(panel);
    panel.hidden = !open;
    btn.classList.toggle('on', open);
    selling = null;
    draw();
  });
  panel.querySelector('.x').addEventListener('click', close);
  list.addEventListener('click', (e) => {
    const el = e.target.closest('[data-i]');
    const u = game.units[+el?.dataset.i];
    if (!u) return;
    const act = el.dataset.a;
    if (!act) { close(); onPick(u); return; }
    if (act === 'move') { close(); onMove(u); return; }
    let err = null;
    if (act === 'sell') {
      if (selling !== u) { selling = u; draw(); return; }
      err = game.sell(u);
      selling = null;
    } else {
      selling = null;
      err = act === 'up' ? game.upgrade(u) : game.repair(u);
    }
    if (err) toast(err);
    draw();
  });

  let shown = -1;
  game.onChange(() => { if (game.units.length !== shown) { shown = game.units.length; draw(); } });
  setInterval(() => { if (!panel.hidden) draw(); }, 1000); // states and kills change during a wave
  draw();
}
