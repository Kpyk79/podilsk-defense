// PvP attacker: a drone shop and the "Arsenal" of what was bought. Buying spends the attack budget at once;
// shahed-type drones can be bought with EW protection (a mesh modem, a CRPA antenna) for extra money.
// The arsenal says how many of each go in the next wave (− n +), from which side they come in (the dial: for the
// row picked, or for all at once), and how the wave flies: altitude, spread, launch rate.
import { CONFIG } from '../config.js';
import { ICON } from './icons.js';
import { compass, CLS, COMPASS, CHOICES } from './attackPanel.js';

const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
const KINDS = Object.keys(CONFIG.drones);
const FLIGHT = CHOICES.slice(0, 3); // altitude, spread, launch rate; EW protection is bought per drone instead
const KIT = [
  ['mesh', 'Mesh-зв’язок', 'mesh', 'meshPrice', 'тримає зв’язок з оператором і виправляє курс, коли глушать GNSS'],
  ['crpa', 'Антиглушіння CRPA', 'CRPA', 'crpaPrice', 'антена, яку важче заглушити: менше збивається з курсу'],
];
const linked = (k) => ['drone', 'jet'].includes(CONFIG.drones[k].cls); // only these carry a modem and GNSS (drones.js)
const keyOf = (k, kit) => `${k}|${linked(k) && kit.mesh ? 1 : 0}${linked(k) && kit.crpa ? 1 : 0}`;
const parse = (key) => { const [k, f = '00'] = key.split('|'); return { k, mesh: f[0] === '1', crpa: f[1] === '1' }; };
const priceOf = (key) => {
  const { k, mesh, crpa } = parse(key);
  return Math.round(CONFIG.drones[k].reward * (1 + (mesh ? CONFIG.pvp.meshPrice : 0) + (crpa ? CONFIG.pvp.crpaPrice : 0)));
};
const tags = (key) => { const { mesh, crpa } = parse(key); return [mesh && 'mesh', crpa && 'CRPA'].filter(Boolean); };
const pic = (spec) => `<div class="pic">${spec.cls === 'missile' || spec.cls === 'jet' ? ICON.rocket : ICON.drone}</div>`;
const short = (k) => CONFIG.drones[k].name.replace(/ \(.*\)/, '');

export function createArsenal({ root, exclusive, game, toast }) {
  let owned = {}, sel = {}, cur = null, all = false; // by key "kind|mesh crpa"; the dial sets cur's kind, or every kind when `all`
  let dirs = Object.fromEntries(KINDS.map((k) => [k, 90])), flight = { altitude: 140, spread: 40, interval: 1.5 }, kit = { mesh: false, crpa: false };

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
    <div class="lbl">Захист від РЕБ <small>за доплату, для шахедів і реактивних</small></div>
    <div class="chips-pick kit">${KIT.map(([f, n, , p, hint]) => `<button data-f="${f}" title="${hint}">${n} <small>+${Math.round(CONFIG.pvp[p] * 100)}%</small></button>`).join('')}</div>
    <div class="grid">${KINDS.map((k) => { const d = CONFIG.drones[k]; return `<button class="item" data-k="${k}">
      ${pic(d)}<div class="name">${d.name}</div><div class="desc">${CLS[d.cls] ?? ''}<span data-kit></span></div>
      <div class="meta"><span>${Math.round(d.speed * 3.6)} км/год</span><span data-own></span></div>
      <div class="price"></div></button>`; }).join('')}</div>`;
  const arm = document.createElement('div');
  arm.className = 'mine arsenal panel side atk';
  arm.hidden = true;
  arm.innerHTML = `<div class="row head"><b>Арсенал</b><button class="x" aria-label="Закрити">${ICON.x}</button></div><ul></ul>
    <div class="plan">
      <div class="lbl">Звідки заходять <small data-cur></small></div>
      <div class="chips-pick scope"><button data-all="0">Лише обраним</button><button data-all="1">Усім одразу</button></div>
      <div class="dial">${COMPASS.map((c, i) => `<button data-dir="${i * 45}" style="--a:${i * 45}deg">${c}</button>`).join('')}<span class="city">місто</span></div>
      ${FLIGHT.map((c, i) => `<div class="lbl">${c.title}${c.hint ? ` <small>${c.hint}</small>` : ''}</div>
        <div class="chips-pick" data-c="${i}">${c.opts.map(([n], j) => `<button data-o="${j}">${n}</button>`).join('')}</div>`).join('')}
    </div><p class="sum"></p>`;
  root.append(shop, arm);
  const list = arm.querySelector('ul');
  const ofKind = (o, k) => Object.entries(o).reduce((s, [key, n]) => s + (parse(key).k === k ? n : 0), 0);

  function drawShop() {
    shop.querySelector('.cash').textContent = `${fmt(game.state.money)} ₴`;
    shop.querySelectorAll('.kit [data-f]').forEach((b) => b.classList.toggle('on', kit[b.dataset.f]));
    shop.querySelectorAll('.item').forEach((c) => {
      const k = c.dataset.k, key = keyOf(k, kit), price = priceOf(key), n = ofKind(owned, k);
      c.classList.toggle('poor', game.state.money < price);
      c.querySelector('.price').textContent = `${fmt(price)} ₴`;
      c.querySelector('[data-kit]').textContent = tags(key).length ? ` · ${tags(key).join(' + ')}` : '';
      c.querySelector('[data-own]').textContent = n ? `є ${n}` : '';
    });
  }
  function drawArsenal() {
    const have = Object.keys(owned).filter((key) => owned[key]).sort();
    if (!have.includes(cur)) cur = have.find((key) => sel[key]) ?? have[0] ?? null;
    list.innerHTML = have.length ? have.map((key) => { const { k } = parse(key), d = CONFIG.drones[k]; return `<li data-key="${key}" class="${key === cur ? 'cur' : ''}">
      <button class="pick" title="Обрати напрямок для цих дронів">${pic(d)}<span class="nm">${short(k)}<small>є ${owned[key]}${tags(key).map((t) => ` · ${t}`).join('')}</small></span><span class="dirtag">${compass(dirs[k])}</span></button>
      <span class="step"><button data-d="-1" aria-label="Менше">−</button><b>${sel[key] ?? 0}</b><button data-d="1" aria-label="Більше">+</button></span></li>`; }).join('')
      : '<li class="empty">Арсенал порожній. Купи дрони в «Магазині».</li>';
    arm.querySelector('.plan').hidden = !have.length;
    const kinds = [...new Set(have.map((key) => parse(key).k))], same = kinds.every((k) => dirs[k] === dirs[kinds[0]]);
    arm.querySelector('[data-cur]').textContent = all ? '— для всіх дронів' : cur ? `— ${short(parse(cur).k)}; торкнись рядка, щоб обрати інший` : '';
    arm.querySelectorAll('[data-all]').forEach((b) => b.classList.toggle('on', +b.dataset.all === +all));
    list.querySelectorAll('li.cur').forEach((li) => li.classList.toggle('cur', !all));
    arm.querySelectorAll('[data-dir]').forEach((b) => b.classList.toggle('on', all ? same && +b.dataset.dir === dirs[kinds[0]] : !!cur && +b.dataset.dir === dirs[parse(cur).k]));
    arm.querySelectorAll('[data-c]').forEach((g) => {
      const c = FLIGHT[+g.dataset.c], v = c.get(flight);
      g.querySelectorAll('[data-o]').forEach((b) => b.classList.toggle('on', c.opts[+b.dataset.o][1] === v));
    });
    const go = Object.values(sel).reduce((s, n) => s + n, 0);
    arm.querySelector('.sum').textContent = have.length ? (go ? `У наступній хвилі: ${go}` : 'Обери, скільки полетить у наступній хвилі') : '';
  }
  function draw() {
    const total = Object.values(owned).reduce((s, n) => s + n, 0);
    armBtn.innerHTML = `${ICON.rocket}<span class="t">Арсенал</span>${total ? `<b class="n">${total}</b>` : ''}`;
    drawShop();
    if (!arm.hidden) drawArsenal();
  }

  const toggle = (btn, panel) => () => { const open = panel.hidden; exclusive(panel); panel.hidden = !open; btn.classList.toggle('on', open); draw(); };
  shopBtn.addEventListener('click', toggle(shopBtn, shop));
  armBtn.addEventListener('click', toggle(armBtn, arm));
  shop.querySelector('.x').addEventListener('click', () => { shop.hidden = true; shopBtn.classList.remove('on'); });
  arm.querySelector('.x').addEventListener('click', () => { arm.hidden = true; armBtn.classList.remove('on'); });

  shop.querySelector('.kit').addEventListener('click', (e) => {
    const f = e.target.closest('[data-f]')?.dataset.f;
    if (f) { kit = { ...kit, [f]: !kit[f] }; drawShop(); }
  });
  shop.querySelector('.grid').addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (!k) return;
    const key = keyOf(k, kit), price = priceOf(key);
    if (game.state.money < price) return toast(`Не вистачає бюджету: ${CONFIG.drones[k].short} коштує ${fmt(price)} ₴`);
    owned = { ...owned, [key]: (owned[key] ?? 0) + 1 };
    game.mirror({ money: game.state.money - price }); // the attacker's page mirrors its budget, like the launch did before
    toast(`+1 ${[CONFIG.drones[k].short, ...tags(key)].join(' · ')} в арсеналі`, 1200);
  });
  list.addEventListener('click', (e) => {
    const key = e.target.closest('[data-key]')?.dataset.key;
    if (!key) return;
    const b = e.target.closest('[data-d]');
    if (b) {
      const { k } = parse(key), room = CONFIG.drones[k].max - ofKind(sel, k) + (sel[key] ?? 0); // the cap is per kind
      sel = { ...sel, [key]: Math.max(0, Math.min(owned[key], room, (sel[key] ?? 0) + +b.dataset.d)) };
    }
    cur = key;
    all = false;
    drawArsenal();
  });
  arm.querySelector('.dial').addEventListener('click', (e) => {
    const b = e.target.closest('[data-dir]');
    if (!b || (!cur && !all)) return;
    dirs = all ? Object.fromEntries(KINDS.map((k) => [k, +b.dataset.dir])) : { ...dirs, [parse(cur).k]: +b.dataset.dir };
    drawArsenal();
  });
  arm.querySelector('.scope').addEventListener('click', (e) => {
    const b = e.target.closest('[data-all]');
    if (b) { all = b.dataset.all === '1'; drawArsenal(); }
  });
  arm.querySelectorAll('[data-c]').forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('[data-o]'), c = FLIGHT[+g.dataset.c];
    if (b) { flight = { ...flight, ...c.set(c.opts[+b.dataset.o][1]) }; drawArsenal(); }
  }));

  game.onChange((s, ev) => {
    if (ev === 'reset') { owned = {}; sel = {}; cur = null; }
    draw();
  });
  draw();

  const add = (plan, sign) => {
    const picks = plan.picks ?? {};
    owned = Object.fromEntries(Object.keys({ ...owned, ...picks }).map((key) => [key, Math.max(0, (owned[key] ?? 0) + sign * (picks[key] ?? 0))]));
    sel = Object.fromEntries(Object.entries(sel).map(([key, n]) => [key, Math.min(n, owned[key] ?? 0)]));
    draw();
  };
  return {
    /** The next wave: counts per kind, how many carry mesh / CRPA, each kind's side (the biggest group's is the main one, for the alert map and toasts) and the flight. */
    plan() {
      const counts = Object.fromEntries(KINDS.map((k) => [k, ofKind(sel, k)]));
      const kits = {};
      for (const [key, n] of Object.entries(sel)) {
        const { k, mesh, crpa } = parse(key);
        if (n && linked(k)) kits[k] = { mesh: (kits[k]?.mesh ?? 0) + (mesh ? n : 0), crpa: (kits[k]?.crpa ?? 0) + (crpa ? n : 0) };
      }
      const main = KINDS.reduce((m, k) => (counts[k] > counts[m] ? k : m), KINDS[0]);
      return { ...counts, ...flight, kit: kits, meshShare: 0, crpaShare: 0, picks: { ...sel }, dirs: { ...dirs }, direction: dirs[main] };
    },
    /** The wave left: take its drones out of the arsenal. */
    spend: (plan) => add(plan, -1),
    /** The wave was refused or got no answer: put its drones back. */
    refund: (plan) => add(plan, 1),
  };
}
