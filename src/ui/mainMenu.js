// Main menu over the live town: the camera slowly circles Podilsk, the menu is a column on the left, and the item
// under the pointer (or chosen with the arrow keys) shows its details in a card on the right. On a phone the
// column sits at the bottom and the card opens above it for the items that are only information.
import { CONFIG } from '../config.js';
import { PRESETS, QUALITY, setQuality } from '../quality.js';
import { readSave, clearSave, BEST_KEY } from './saveGame.js';
import { leaderboardOn, boardHtml } from './leaderboardUi.js';
import { topScores } from '../net/leaderboard.js';
import { ICON } from './icons.js';
import { PLACE_NAMES, PLACE_STYLE } from '../city/mapLabels.js';

const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
const HINT_KEY = 'podilsk-hint-closed';
const num = (k) => { try { return Math.round(+localStorage.getItem(k)) || 0; } catch { return 0; } };

const HOW = `<ul class="how">
  <li><b>Купуй ППО і РЕБ</b> у магазині та став на карту: на землю чи на дах.</li>
  <li><b>Хвиля</b> — кнопка внизу праворуч. Дрони й ракети летять на місто, техніка стріляє сама.</li>
  <li><b>Між хвилями</b> переставляй і продавай засоби; торкнись техніки — побачиш її стан.</li>
  <li><b>Камера:</b> перетягуй карту, колесо або щипок — масштаб, права кнопка або два пальці — поворот.</li>
  <li><b>Поразка</b> — коли зруйновано половину міста (в аркаді — ${CONFIG.arcade.losePercent}%).</li></ul>`;

export function createMainMenu({ game, hud, audio, camera, controls, labels }) {
  const saved = readSave();
  const el = document.createElement('div');
  el.className = 'mainmenu';
  el.innerHTML = `
    <div class="mm-side">
      <div class="mm-title"><small>ППО · 2026</small><h1>Небо над<br>Подільськом</h1></div>
      <nav class="mm-list" role="menu"></nav>
      <div class="mm-foot">Карта © учасники OpenStreetMap · будівлі © Microsoft</div>
    </div>
    <aside class="mm-card" hidden></aside>`;
  document.body.appendChild(el);
  document.body.classList.add('in-menu');
  const list = el.querySelector('.mm-list'), card = el.querySelector('.mm-card');

  // the camera circles the town while the menu is up
  // the camera drops to a low, close angle over the centre and circles it while the menu is up; it goes back after
  const was = { on: controls.autoRotate, speed: controls.autoRotateSpeed, pos: camera.position.clone(), target: controls.target.clone() };
  controls.target.set(-60, 0, -120); // the station square and the centre
  camera.position.set(-60 + 700, 260, -120 + 520);
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;
  controls.update();

  const when = saved && new Date(+saved.at || 0).toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' });
  const units = Array.isArray(saved?.units) ? saved.units.length : 0;
  const items = [
    saved && { id: 'load', label: 'Продовжити', sub: `Хвиля ${Math.round(+saved.state.wave) || 0} · засобів ${units}`, main: true,
      card: () => `<h3>Продовжити оборону</h3><p>Збережено ${when}.</p><dl><dt>Хвиля</dt><dd>${Math.round(+saved.state.wave) || 0}</dd><dt>Засобів ППО/РЕБ</dt><dd>${units}</dd><dt>Бюджет</dt><dd>${fmt(+saved.state.money || 0)} ₴</dd></dl>` },
    { id: 'new', label: saved ? 'Нова оборона' : 'Грати', sub: saved ? '' : 'Оборона міста хвиля за хвилею', main: !saved,
      card: () => `<h3>Оборона</h3><p>Хвиля за хвилею, у своєму темпі. Гра зберігається після кожного відбою.</p>${saved ? '<p class="warn">Нова гра замінить поточне збереження.</p>' : ''}` },
    { id: 'arcade', label: 'Аркада', gold: true,
      card: async (box) => {
        const best = num(BEST_KEY);
        box.innerHTML = `<h3>Аркада</h3><p>Безкінечні хвилі без пауз, комбо за збиття поспіль, прокачка зброї, відсотки на заощадження, штрафи за влучання.</p>${best ? `<p>Твій рекорд: <b class="gold">${fmt(best)}</b></p>` : ''}<button class="btn panel primary mm-play" data-play="arcade">Грати в аркаду</button>${leaderboardOn() ? '<div class="top3"><p class="muted">Завантаження лідерів…</p></div>' : ''}`;
        if (!leaderboardOn()) return;
        const rows = await topScores(3).catch(() => null);
        const top = box.querySelector('.top3');
        if (top) top.innerHTML = rows ? `<h4>Лідери</h4>${boardHtml(rows)}` : '';
      } },
    leaderboardOn() && { id: 'board', label: 'Таблиця лідерів', info: true,
      card: async (box) => {
        box.innerHTML = '<h3>Таблиця лідерів</h3><p class="muted">Завантаження…</p>';
        const rows = await topScores(20).catch(() => null);
        box.innerHTML = `<h3>Таблиця лідерів</h3>${rows ? boardHtml(rows) : '<p class="muted">Таблиця зараз недоступна.</p>'}`;
      } },
    { id: 'settings', label: 'Налаштування', info: true, card: (box) => settings(box) },
    { id: 'how', label: 'Як грати', info: true, card: () => `<h3>Як грати</h3>${HOW}` },
  ].filter(Boolean);

  list.innerHTML = items.map((it, i) => `<button role="menuitem" data-i="${i}" class="${it.main ? 'main' : ''}${it.gold ? ' gold' : ''}" style="--d:${i * 50}ms"><span>${it.label}</span>${it.sub ? `<small>${it.sub}</small>` : ''}</button>`).join('');
  const buttons = [...list.children];

  let shown = -1;
  function show(i) {
    if (i === shown) return;
    shown = i;
    buttons.forEach((b, k) => b.classList.toggle('on', k === i));
    const it = items[i];
    card.hidden = false;
    card.classList.toggle('info', !!it.info);
    card.innerHTML = '';
    const html = it.card(card);
    if (typeof html === 'string') card.innerHTML = html;
    card.insertAdjacentHTML('afterbegin', `<button class="x mm-close" aria-label="Закрити">${ICON.x}</button>`);
    card.style.animation = 'none'; void card.offsetWidth; card.style.animation = ''; // replay the slide-in
  }
  card.addEventListener('click', (e) => {
    if (e.target.closest('[data-play]')) return start(items.findIndex((it) => it.id === e.target.closest('[data-play]').dataset.play));
    if (e.target.closest('.mm-close')) { card.hidden = true; shown = -1; buttons.forEach((b) => b.classList.remove('on')); } });

  function settings(box) {
    box.innerHTML = `<h3>Налаштування</h3>
      <label class="mm-row"><span>Звук</span><input type="checkbox" data-s="sound" ${audio?.muted ? '' : 'checked'}></label>
      <div class="mm-row"><span>Графіка</span><div class="seg">${Object.values(PRESETS).map((q) => `<button data-q="${q.name}" class="${q === QUALITY ? 'on' : ''}">${q.label}</button>`).join('')}</div></div>
      <p class="muted">Зміна графіки перезавантажить гру.</p>
      <div class="mm-row"><span>Підказка на старті</span><button class="small" data-s="hint">Показати знову</button></div>
      ${labels ? marksHtml(labels.marks) : ''}`;
    box.querySelector('[data-s="sound"]').addEventListener('change', (e) => audio?.setMuted(!e.target.checked));
    box.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.q !== QUALITY.name) setQuality(b.dataset.q); }));
    if (labels) wireMarks(box);
    box.querySelector('[data-s="hint"]').addEventListener('click', (e) => { try { localStorage.removeItem(HINT_KEY); } catch { /* private mode */ } e.target.textContent = 'Буде після перезапуску'; });
  }

  // marker settings: street names, place pins (all or by kind), their size
  const SIZE_LABEL = { small: 'Малі', normal: 'Звичайні', large: 'Великі' };
  function marksHtml(m) {
    return `<h4>Позначки на карті</h4>
      <label class="mm-row"><span>Назви вулиць</span><input type="checkbox" data-m="streets" ${m.streets ? 'checked' : ''}></label>
      <label class="mm-row"><span>Позначки місць</span><input type="checkbox" data-m="pins" ${m.pins ? 'checked' : ''}></label>
      <div class="mm-row"><span>Розмір</span><div class="seg">${Object.entries(SIZE_LABEL).map(([k, t]) => `<button data-size="${k}" class="${m.size === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div class="kinds"${m.pins ? '' : ' hidden'}>${Object.entries(PLACE_NAMES).map(([k, t]) => `<button data-kind="${k}" class="${m.hidden.includes(k) ? '' : 'on'}" aria-pressed="${!m.hidden.includes(k)}"><span>${PLACE_STYLE[k][0]}</span>${t}</button>`).join('')}</div>`;
  }
  function wireMarks(box) {
    box.querySelectorAll('[data-m]').forEach((c) => c.addEventListener('change', () => {
      labels.setMarks({ [c.dataset.m]: c.checked });
      box.querySelector('.kinds').hidden = !labels.marks.pins;
    }));
    box.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => {
      labels.setMarks({ size: b.dataset.size });
      box.querySelectorAll('[data-size]').forEach((x) => x.classList.toggle('on', x === b));
    }));
    box.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.kind, hidden = labels.marks.hidden;
      const next = hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k];
      labels.setMarks({ hidden: next });
      b.classList.toggle('on', !next.includes(k));
      b.setAttribute('aria-pressed', String(!next.includes(k)));
    }));
  }

  function close() {
    controls.autoRotate = was.on;
    controls.autoRotateSpeed = was.speed;
    camera.position.copy(was.pos);
    controls.target.copy(was.target);
    controls.update();
    document.body.classList.remove('in-menu');
    removeEventListener('keydown', onKey);
    el.classList.add('out');
    setTimeout(() => el.remove(), 350);
  }

  // touch: the arcade item first opens its card (with the rules and a play button); with a mouse it plays at once
  const act = (i) => (items[i].info || (items[i].id === 'arcade' && matchMedia('(hover: none)').matches) ? show(i) : start(i));
  function start(i) {
    const it = items[i];
    if (it.id === 'load') {
      let ok = false;
      try { ok = game.restore(saved); } catch (err) { console.warn('Load failed:', err.message); }
      if (!ok) hud.toast('Збереження пошкоджене');
    }
    if (it.id === 'new') clearSave();
    if (it.id === 'arcade') game.startArcade();
    close();
  }

  buttons.forEach((b, i) => {
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(i); });
    b.addEventListener('focus', () => show(i));
    b.addEventListener('click', () => act(i));
  });
  function onKey(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const i = ((shown < 0 ? -1 : shown) + (e.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length;
    buttons[i].focus();
  }
  addEventListener('keydown', onKey);
  if (matchMedia('(hover: hover) and (min-width: 901px) and (min-height: 521px)').matches) show(0); // the side card fits beside the column
  return { close };
}
