// Main menu over the live town: the camera slowly circles Podilsk, the menu is a column on the left, and the item
// under the pointer (or chosen with the arrow keys) shows its details in a card on the right. On a phone the
// column sits at the bottom and the card opens above it for the items that are only information.
import { CONFIG } from '../config.js';
import { PRESETS, QUALITY, setQuality } from '../quality.js';
import { readSave, clearSave, BEST_KEY } from './saveGame.js';
import { leaderboardOn, boardHtml } from './leaderboardUi.js';
import { topScores, enabled as backendOn } from '../net/leaderboard.js';
import { newCode, cleanCode } from '../net/room.js';
import { ICON } from './icons.js';
import { resetTutorial } from './tutorial.js';
import { marksHtml, wireMarks } from './marksUi.js';
import { ACHIEVEMENTS, loadUnlocked } from '../game/achievements.js';

const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
const num = (k) => { try { return Math.round(+localStorage.getItem(k)) || 0; } catch { return 0; } };

const HOW = `<ul class="how">
  <li><b>Купуй ППО і РЕБ</b> у магазині та став на карту: на землю чи на дах.</li>
  <li><b>Хвиля</b> — кнопка внизу праворуч. Дрони й ракети летять на місто, техніка стріляє сама.</li>
  <li><b>Між хвилями</b> переставляй і продавай засоби; торкнись техніки — побачиш її стан.</li>
  <li><b>Камера:</b> перетягуй карту, колесо або щипок — масштаб, права кнопка або два пальці — поворот.</li>
  <li><b>Поразка</b> — коли зруйновано половину міста (в аркаді — ${CONFIG.arcade.losePercent}%).</li></ul>`;

export function createMainMenu({ game, hud, audio, camera, controls, labels, compassLabels = null, pvp = null, onTutorial = null }) {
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
        box.innerHTML = `<h3>Аркада</h3><p>Безкінечні хвилі щохвилини, і кожна сильніша за попередню, комбо за збиття поспіль, прокачка зброї, відсотки на заощадження, штрафи за влучання.</p>${best ? `<p>Твій рекорд: <b class="gold">${fmt(best)}</b></p>` : ''}<button class="btn panel primary mm-play" data-play="arcade">Грати в аркаду</button>${leaderboardOn() ? '<div class="top3"><p class="muted">Завантаження лідерів…</p></div>' : ''}`;
        if (!leaderboardOn()) return;
        const rows = await topScores(3).catch(() => null);
        const top = box.querySelector('.top3');
        if (top) top.innerHTML = rows ? `<h4>Лідери</h4>${boardHtml(rows)}` : '';
      } },
    pvp && backendOn() && { id: 'pvp', label: 'PvP', info: true, card: () => `<h3>PvP · тестова версія</h3>
      <p>Двоє гравців, кожен на своєму пристрої. Один обороняє місто, інший складає хвилі атаки зі свого бюджету. Атака не бачить ППО.</p>
      <p>${CONFIG.pvp.rounds} раундів. Атака перемагає, якщо зруйновано ${CONFIG.pvp.losePercent}% міста; оборона — якщо місто вистояло.</p>
      <h4>Створити гру</h4><div class="mm-row"><button class="btn panel primary" data-pvp="defense">Я обороняю</button><button class="btn panel primary" data-pvp="attack">Я атакую</button></div>
      <h4>Приєднатися за кодом</h4><div class="mm-row"><input class="pvpcode" maxlength="5" placeholder="КОД" autocomplete="off"><button class="btn panel" data-pvp="join">Приєднатися</button></div>` },
    leaderboardOn() && { id: 'board', label: 'Таблиця лідерів', info: true,
      card: async (box) => {
        box.innerHTML = '<h3>Таблиця лідерів</h3><p class="muted">Завантаження…</p>';
        const loading = box.lastElementChild;
        const rows = await topScores(20).catch(() => null);
        if (!loading.isConnected) return; // another item's card is up by now: leave it
        loading.outerHTML = rows ? boardHtml(rows) : '<p class="muted">Таблиця зараз недоступна.</p>'; // keeps the title and the close button
      } },
    { id: 'ach', label: 'Досягнення', info: true, card: () => {
      const got = loadUnlocked();
      return `<h3>Досягнення <small class="muted">${got.size} з ${ACHIEVEMENTS.length}</small></h3><ul class="achs">${ACHIEVEMENTS.map((a) => `<li class="${got.has(a.id) ? 'got' : ''}"><span>${ICON[a.icon] ?? ''}</span><b>${a.name}</b><small>${a.desc}</small></li>`).join('')}</ul>`;
    } },
    { id: 'settings', label: 'Налаштування', info: true, card: (box) => settings(box) },
    { id: 'how', label: 'Як грати', info: true, card: () => `<h3>Як грати</h3>${HOW}${onTutorial ? `<button class="btn panel primary mm-play" data-tut>${ICON.play} Пройти навчання</button>
      <p class="muted">Нова оборона з підказками крок за кроком.${saved ? ' Збереження лишиться, доки не відіб’єш першу хвилю.' : ''}</p>` : ''}` },
  ].filter(Boolean);

  list.innerHTML = items.map((it, i) => `<button role="menuitem" data-i="${i}" class="${it.main ? 'main' : ''}${it.gold ? ' gold' : ''}" style="--d:${i * 50}ms"><span>${it.label}</span>${it.sub ? `<small>${it.sub}</small>` : ''}</button>`).join('');
  const buttons = [...list.children];

  let shown = -1, hoverT = 0;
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
    const pv = e.target.closest('[data-pvp]');
    if (pv) {
      const code = pv.dataset.pvp === 'join' ? cleanCode(card.querySelector('.pvpcode').value) : newCode();
      if (code.length !== 5) return hud.toast('Введи код із 5 символів');
      close();
      return pvp({ code, role: pv.dataset.pvp === 'join' ? null : pv.dataset.pvp });
    }
    if (e.target.closest('[data-tut]')) { close(); return onTutorial(); } // the town is fresh in the menu: a new defence, the save untouched
    if (e.target.closest('[data-play]')) return start(items.findIndex((it) => it.id === e.target.closest('[data-play]').dataset.play));
    if (e.target.closest('.mm-close')) { card.hidden = true; shown = -1; buttons.forEach((b) => b.classList.remove('on')); } });

  function settings(box) {
    // the same four groups as the in-game settings (envPanel.js)
    box.innerHTML = `<h3>Налаштування</h3>
      <h4><span class="gi">${ICON.sound}</span>Звук</h4>
      <label class="mm-row"><span>Звуки гри<small>постріли, вибухи, дрони</small></span><input type="checkbox" data-s="sound" ${audio?.muted ? '' : 'checked'}></label>
      <label class="mm-row"><span>Сирена тривоги<small>на початку й наприкінці атаки</small></span><input type="checkbox" data-s="siren" ${audio?.sirenOn ? 'checked' : ''}></label>
      <label class="mm-row"><span>Сирени служб<small>швидкі, пожежні, поліція</small></span><input type="checkbox" data-s="svc" ${audio?.serviceSirensOn ? 'checked' : ''}></label>
      <h4><span class="gi">${ICON.map}</span>Карта</h4>
      ${compassLabels ? `<label class="mm-row"><span>Сторони світу<small>Пн, Сх, Пд, Зх у небі</small></span><input type="checkbox" data-s="compass" ${compassLabels.on ? 'checked' : ''}></label>` : ''}
      ${labels ? `<details class="marksbox"><summary>Які позначки показувати</summary>${marksHtml(labels.marks)}</details>` : ''}
      <h4><span class="gi">${ICON.bulb}</span>Підказки</h4>
      <div class="mm-row"><span>Показати підказки ще раз<small>крок за кроком, у наступній грі</small></span><button class="small" data-s="hint">Показати</button></div>
      <h4><span class="gi">${ICON.monitor}</span>Графіка</h4>
      <div class="mm-row"><div class="seg">${Object.values(PRESETS).map((q) => `<button data-q="${q.name}" class="${q === QUALITY ? 'on' : ''}">${q.label}</button>`).join('')}</div></div>
      <p class="muted">Гра гальмує? Обери «${PRESETS.low.label}». Гра перезапуститься.</p>`;
    box.querySelector('[data-s="sound"]').addEventListener('change', (e) => audio?.setMuted(!e.target.checked));
    box.querySelector('[data-s="siren"]').addEventListener('change', (e) => audio?.setSiren(e.target.checked));
    box.querySelector('[data-s="svc"]').addEventListener('change', (e) => audio?.setServiceSirens(e.target.checked));
    box.querySelector('[data-s="compass"]')?.addEventListener('change', (e) => compassLabels.set(e.target.checked));
    box.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.q !== QUALITY.name) setQuality(b.dataset.q); }));
    if (labels) wireMarks(box, labels);
    box.querySelector('[data-s="hint"]').addEventListener('click', (e) => { resetTutorial(); e.target.textContent = 'Готово ✓'; });
  }

  function close() {
    controls.autoRotate = was.on;
    controls.autoRotateSpeed = was.speed;
    camera.position.copy(was.pos);
    controls.target.copy(was.target);
    controls.update();
    document.body.classList.remove('in-menu');
    removeEventListener('keydown', onKey);
    clearTimeout(hoverT);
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
    // a mouse sweeping across the list (on its way up to the title, say) must not flip the card at every item:
    // the card follows only an item the pointer rests on
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { clearTimeout(hoverT); hoverT = setTimeout(() => show(i), 140); } });
    b.addEventListener('pointerleave', () => clearTimeout(hoverT));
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
