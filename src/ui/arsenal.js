// PvP attacker: a drone shop and the "Arsenal" of what was bought. Buying spends the attack budget at once;
// the arsenal says how many of each go in the next wave (− n +) and from which side each kind comes in.
import { CONFIG } from '../config.js';
import { ICON } from './icons.js';
import { compass, CLS } from './attackPanel.js';

const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
const KINDS = Object.keys(CONFIG.drones);
const DIRS = [0, 45, 90, 135, 180, 225, 270, 315];
const zero = () => Object.fromEntries(KINDS.map((k) => [k, 0]));
const pic = (spec) => `<div class="pic">${spec.cls === 'missile' || spec.cls === 'jet' ? ICON.rocket : ICON.drone}</div>`;

export function createArsenal({ root, exclusive, game, toast }) {
  let owned = zero(), sel = zero(), dirs = Object.fromEntries(KINDS.map((k) => [k, 90]));

  const shopBtn = document.createElement('button');
  shopBtn.className = 'shopbtn btn panel side-btn atk';
  shopBtn.innerHTML = `${ICON.cart}<span class="t">Магазин</span>`;
  const armBtn = document.createElement('button');
  armBtn.className = 'minebtn btn panel side-btn atk';
  armBtn.title = 'Куплені дрони і ракети';
  root.append(shopBtn, armBtn);

  const shop = document.createElement('div');
  shop.className = 'shop panel side atk';
  shop.hidden = true;
  shop.innerHTML = `<div class="row head"><b>Магазин атаки</b><span class="cash"></span><button class="x" aria-label="Закрити">${ICON.x}</button></div>
    <div class="grid">${KINDS.map((k) => { const d = CONFIG.drones[k]; return `<button class="item" data-k="${k}">
      ${pic(d)}<div class="name">${d.name}</div><div class="desc">${CLS[d.cls] ?? ''}</div>
      <div class="meta"><span>${Math.round(d.speed * 3.6)} км/год</span><span data-own></span></div>
      <div class="price">${fmt(d.reward)} ₴</div></button>`; }).join('')}</div>`;
  const arm = document.createElement('div');
  arm.className = 'mine arsenal panel side atk';
  arm.hidden = true;
  arm.innerHTML = `<div class="row head"><b>Арсенал</b><button class="x" aria-label="Закрити">${ICON.x}</button></div><ul></ul><p class="sum"></p>`;
  root.append(shop, arm);
  const list = arm.querySelector('ul');

  function draw() {
    const total = KINDS.reduce((s, k) => s + owned[k], 0), go = KINDS.reduce((s, k) => s + sel[k], 0);
    armBtn.innerHTML = `${ICON.rocket}<span class="t">Арсенал</span>${total ? `<b class="n">${total}</b>` : ''}`;
    shop.querySelector('.cash').textContent = `${fmt(game.state.money)} ₴`;
    shop.querySelectorAll('.item').forEach((c) => {
      const k = c.dataset.k;
      c.classList.toggle('poor', game.state.money < CONFIG.drones[k].reward);
      c.querySelector('[data-own]').textContent = owned[k] ? `є ${owned[k]}` : '';
    });
    if (arm.hidden) return;
    const have = KINDS.filter((k) => owned[k]);
    list.innerHTML = have.length ? have.map((k) => { const d = CONFIG.drones[k]; return `<li data-k="${k}">
      <div class="pick">${pic(d)}<span class="nm">${d.name.replace(/ \(.*\)/, '')}<small>є ${owned[k]}</small></span></div>
      <span class="step"><button data-d="-1" aria-label="Менше">−</button><b>${sel[k]}</b><button data-d="1" aria-label="Більше">+</button></span>
      <select aria-label="Напрямок атаки">${DIRS.map((a) => `<option value="${a}"${a === dirs[k] ? ' selected' : ''}>${compass(a)}</option>`).join('')}</select></li>`; }).join('')
      : '<li class="empty">Арсенал порожній. Купи дрони в «Магазині».</li>';
    arm.querySelector('.sum').textContent = have.length ? (go ? `У наступній хвилі: ${go}` : 'Обери, скільки полетить у наступній хвилі') : '';
  }

  const toggle = (btn, panel) => () => { const open = panel.hidden; exclusive(panel); panel.hidden = !open; btn.classList.toggle('on', open); draw(); };
  shopBtn.addEventListener('click', toggle(shopBtn, shop));
  armBtn.addEventListener('click', toggle(armBtn, arm));
  shop.querySelector('.x').addEventListener('click', () => { shop.hidden = true; shopBtn.classList.remove('on'); });
  arm.querySelector('.x').addEventListener('click', () => { arm.hidden = true; armBtn.classList.remove('on'); });

  shop.querySelector('.grid').addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (!k) return;
    const price = CONFIG.drones[k].reward;
    if (game.state.money < price) return toast(`Не вистачає бюджету: ${CONFIG.drones[k].short} коштує ${fmt(price)} ₴`);
    owned = { ...owned, [k]: owned[k] + 1 };
    game.mirror({ money: game.state.money - price }); // the attacker's page mirrors its budget, like the launch did before
    toast(`+1 ${CONFIG.drones[k].short} в арсеналі`, 1200);
  });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]'), k = b?.closest('[data-k]').dataset.k;
    if (!k) return;
    sel = { ...sel, [k]: Math.max(0, Math.min(owned[k], CONFIG.drones[k].max, sel[k] + +b.dataset.d)) };
    draw();
  });
  list.addEventListener('change', (e) => { const k = e.target.closest('[data-k]')?.dataset.k; if (k) dirs = { ...dirs, [k]: +e.target.value }; });

  game.onChange((s, ev) => {
    if (ev === 'reset') { owned = zero(); sel = zero(); }
    draw();
  });
  draw();

  const add = (plan, sign) => { owned = Object.fromEntries(KINDS.map((k) => [k, owned[k] + sign * (plan[k] || 0)])); sel = Object.fromEntries(KINDS.map((k) => [k, Math.min(sel[k], owned[k])])); draw(); };
  return {
    /** The next wave: the chosen counts, each kind's side, and the biggest group's side as the main one (alert map, toasts). */
    plan() {
      const main = KINDS.reduce((m, k) => (sel[k] > sel[m] ? k : m), KINDS[0]);
      return { ...sel, dirs: { ...dirs }, direction: dirs[main] };
    },
    /** The wave left: take its drones out of the arsenal. */
    spend: (plan) => add(plan, -1),
    /** The wave was refused or got no answer: put its drones back. */
    refund: (plan) => add(plan, 1),
  };
}
