// Weapons shop: one button opens a catalogue (a bottom sheet on phones) with a tab per kind of weapon. Each card
// says in plain words what the system is good against, how far it reaches and what it costs. Picking one closes
// the catalogue and the button turns into "placing: …" until it is placed or cancelled.
import { CONFIG } from '../config.js';
import { ICON } from './icons.js';

const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
const CATS = [
  { kind: 'gun', title: 'Гармати', icon: ICON.gun },
  { kind: 'missile', title: 'Ракети', icon: ICON.rocket },
  { kind: 'drone', title: 'Дрони', icon: ICON.drone },
  { kind: 'ew', title: 'РЕБ', icon: ICON.radio },
];
const SENSOR = {
  eye: 'Бачить оком: уночі слабко', thermal: 'Тепловізор: бачить уночі', radar: 'Радар: будь-яка погода',
  ir: 'Теплове наведення', fpv: 'Камера оператора', none: 'Глушить сигнал',
};
const catOf = (spec) => CATS.find((c) => c.kind === spec.kind) ?? CATS[0];
/** Shared with the unit card (follow.js): the weapon's icon tile and its 'good against' tags. */
export const picHtml = (spec) => `<div class="pic"${spec.color ? ` style="color:${spec.color}"` : ''}>${catOf(spec).icon}</div>`;
export const vsHtml = (spec) => `<div class="vs">${(spec.vs ?? []).map((t) => `<span>${t}</span>`).join('')}</div>`;
export { SENSOR };

function card(kind, spec) {
  const c = document.createElement('button');
  c.className = 'item';
  c.dataset.kind = kind;
  c.title = [spec.desc, '', ...(spec.ttx ?? [])].join('\n');
  c.innerHTML = `
    ${picHtml(spec)}
    <div class="name">${spec.name}</div>
    ${vsHtml(spec)}
    <div class="desc">${spec.desc}</div>
    <div class="meta"><span>${SENSOR[spec.sensor] ?? ''}</span><span>${(spec.range / 1000).toLocaleString('uk-UA')} км</span></div>
    <div class="price">${fmt(spec.cost)} ₴</div>`;
  return c;
}

/** onPick(kind | null): start or cancel placing a defence. */
export function createShop({ root, exclusive, onPick }) {
  const btn = document.createElement('button');
  btn.className = 'shopbtn btn panel side-btn';
  root.appendChild(btn);

  const panel = document.createElement('div');
  panel.className = 'shop panel side';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="row head"><b>Магазин озброєння</b><span class="cash"></span><button class="x" aria-label="Закрити">${ICON.x}</button></div>
    <div class="tabs" role="tablist" style="--n:${CATS.length}">${CATS.map((c) => `<button role="tab" data-tab="${c.kind}">${c.icon}<span>${c.title}</span></button>`).join('')}<span class="ink"></span></div>
    <div class="grid"></div>`;
  root.appendChild(panel);
  const grid = panel.querySelector('.grid'), tabs = [...panel.querySelectorAll('[data-tab]')];
  const items = Object.entries(CONFIG.defenses).map(([kind, spec]) => {
    const c = card(kind, spec);
    c.addEventListener('click', () => { close(); onPick(kind); });
    grid.appendChild(c);
    return c;
  });

  function showTab(kind) {
    tabs.forEach((b, i) => { const on = b.dataset.tab === kind; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); if (on) panel.querySelector('.tabs').style.setProperty('--i', i); });
    for (const c of items) c.hidden = catOf(CONFIG.defenses[c.dataset.kind]).kind !== kind;
    grid.scrollTop = 0;
  }
  tabs.forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  showTab(CATS[0].kind);

  function close() { panel.hidden = true; btn.classList.remove('on'); }
  panel.querySelector('.x').addEventListener('click', close);

  let selected = null;
  btn.addEventListener('click', () => {
    if (selected) { onPick(null); return; } // the button cancels placing
    const open = panel.hidden;
    exclusive(panel);
    panel.hidden = !open;
    btn.classList.toggle('on', open);
  });

  function setSelected(kind) {
    selected = kind;
    const spec = CONFIG.defenses[kind];
    btn.classList.toggle('placing', !!kind);
    btn.innerHTML = kind
      ? `${catOf(spec).icon}<span class="t">Ставимо: <b>${spec.name}</b><small>торкнись карти · тут скасувати</small></span>${ICON.x}`
      : `${ICON.cart}<span class="t">Магазин</span>`;
  }
  setSelected(null);

  function setMoney(money) {
    panel.querySelector('.cash').textContent = `${fmt(money)} ₴`;
    for (const c of items) c.classList.toggle('poor', money < CONFIG.defenses[c.dataset.kind].cost);
  }

  return { setSelected, setMoney, close };
}
