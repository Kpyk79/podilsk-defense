// HTML overlay: stats, weapons shop, wave controls, toasts, game-over dialog.
import { CONFIG } from '../config.js';
import { compass } from './attackPanel.js';
import { ICON } from './icons.js';
import { createShop } from './shop.js';
import { BEST_KEY } from './saveGame.js';
import { leaderboardOn, submitForm, startRun } from './leaderboardUi.js';

const el = (tag, cls, html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.innerHTML = html;
  return e;
};
const fmt = (n) => Math.round(n).toLocaleString('uk-UA');

export function createHud(game, { onSelect, audio, getPlan = () => undefined }) {
  const root = el('div', 'hud');
  document.body.appendChild(root);

  const stats = el('div', 'stats panel', `
    <div class="stat money"><b data-k="money"></b><span>Бюджет</span></div>
    <div class="stat"><b data-k="wave"></b><span>Хвиля</span></div>
    <div class="stat health"><b><span data-k="safe"></span><small data-k="hit"></small></b><span>Місто ціле</span><div class="track"><div class="fill"></div></div></div>
    <div class="stat enemies"><b data-k="enemies"></b><span>У повітрі</span></div>
    <div class="stat kills"><b data-k="kills"></b><span>Збито</span></div>
    <div class="stat score" hidden><b><span data-k="score"></span><small data-k="combo"></small></b><span>Очки</span></div>
    <div class="stat hurt"><b data-k="hurt"></b><span><i class="long">Загиблі / поранені</i><i class="short" title="Загиблі / поранені">Заг. / пор.</i></span></div>`);
  root.appendChild(stats);
  const val = (k) => stats.querySelector(`[data-k="${k}"]`);
  const fill = stats.querySelector('.fill');

  // short feed of what the emergency services and AD are doing
  // messages: top left under the stats, so the middle of the view stays clear
  const msgs = el('div', 'msgs');
  root.appendChild(msgs);
  const feed = el('div', 'feed');
  function log(text) {
    const line = el('div', 'panel', text);
    feed.prepend(line);
    while (feed.children.length > 4) feed.lastChild.remove();
    setTimeout(() => line.remove(), 4000);
  }

  /** Only one side panel (attack, weather) open at a time. */
  function exclusive(panel) {
    for (const p of root.querySelectorAll('.side')) if (p !== panel) p.hidden = true;
    root.querySelectorAll('.side-btn').forEach((b) => b.classList.remove('on'));
  }

  let selected = null;
  const shop = createShop({ root, exclusive, onPick: (kind) => select(kind) });
  function select(kind) {
    selected = kind;
    shop.setSelected(kind);
    onSelect(kind);
    if (kind) toast(CONFIG.defenses[kind].desc, 3500);
  }

  const actions = el('div', 'actions');
  const speedBtn = el('button', 'speedbtn btn panel');
  speedBtn.title = 'Швидкість гри';
  const waveBtn = el('button', 'btn panel primary');
  actions.append(speedBtn, waveBtn);
  root.appendChild(actions);
  speedBtn.addEventListener('click', () => game.setSpeed(game.state.speed === 1 ? 2 : game.state.speed === 2 ? 4 : 1));
  waveBtn.addEventListener('click', () => { const err = game.startWave(getPlan()); if (err) toast(err); });

  // while the alert or all-clear siren sounds, a button over the wave button silences it (the alert itself goes on)
  const hush = el('button', 'hush btn panel', `${ICON.mute}<span>Сирена</span>`);
  hush.title = 'Вимкнути сирену';
  hush.setAttribute('aria-label', 'Вимкнути сирену');
  hush.hidden = true;
  root.appendChild(hush);
  let hushTimer;
  hush.addEventListener('click', () => { audio?.stopSiren?.(); hush.hidden = true; });
  const showHush = (on, ms) => { clearTimeout(hushTimer); hush.hidden = !on; if (on) hushTimer = setTimeout(() => { hush.hidden = true; }, ms); };

  // rebuilding is the player's call: a button between waves while anything is damaged
  const fix = el('button', 'repairbtn btn panel');
  fix.hidden = true;
  root.appendChild(fix);
  fix.addEventListener('click', () => { const err = game.rebuild(); if (err) toast(err); });
  game.onChange((s) => {
    const r = s.waveActive || s.gameOver ? null : game.repairPlan();
    fix.hidden = !r?.all;
    if (fix.hidden) return;
    fix.disabled = !r.list.length;
    fix.innerHTML = `${ICON.wrench}<span>${r.list.length ? `Відбудувати ${r.list.length < r.all ? `${r.list.length} з ${r.all}` : r.all} буд. −${fmt(r.spent)}` : `Відбудова: бракує грошей`}</span>`;
    fix.title = `Пошкоджено будинків: ${r.all}. Гроші з міського бюджету, спершу найдешевші.`;
  });

  const toastEl = el('div', 'toast panel');
  const notes = el('div', 'notes'); // alerts with a button (a lost AD unit): their own stack, so toasts do not replace them
  msgs.append(toastEl, notes, feed);
  /** An alert that stays `ms` (or until `gone()` turns true), with a button { label, run }; at most 3 at a time. */
  function notice(text, action, ms = 8000, gone = () => false) {
    const n = el('div', 'note panel');
    n.textContent = text;
    const b = el('button', 'small');
    b.textContent = action.label;
    b.addEventListener('click', () => { n.remove(); action.run(); });
    n.append(b);
    notes.prepend(n);
    while (notes.children.length > 3) notes.lastChild.remove();
    const end = performance.now() + ms;
    const check = setInterval(() => { if (!n.isConnected || gone() || performance.now() > end) { n.remove(); clearInterval(check); } }, 300);
  }
  let toastTimer;
  function toast(text, ms = 2200) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  let shownGameOver = false, run = null; // run: the arcade run's leaderboard ticket (a promise)
  game.onChange((s, event) => {
    const safe = Math.max(0, 100 - (s.popLost / s.popTotal) * 100);
    val('money').textContent = fmt(s.money);
    val('wave').textContent = s.wave;
    // one house is a tiny share of the town, so show hundredths once anything is hit
    val('safe').textContent = `${safe >= 100 ? '100' : safe > 90 ? safe.toFixed(2) : safe.toFixed(1)}%`;
    val('hit').textContent = s.buildingsHit ? ` · ${s.buildingsHit} буд.` : '';
    val('safe').parentElement.title = `Уражено будівель: ${s.buildingsHit}`;
    val('enemies').textContent = s.enemies;
    val('kills').textContent = s.kills;
    const arc = s.mode === 'arcade';
    root.classList.toggle('arcade', arc);
    val('score').parentElement.parentElement.hidden = !arc;
    val('score').textContent = fmt(s.score);
    val('combo').textContent = s.combo > 1 ? ` ×${s.combo}` : '';
    val('hurt').textContent = `${s.killed} / ${s.injured}`;
    // the bar runs from a whole town to defeat: 50% lost in the defence, CONFIG.arcade.losePercent in the arcade
    const left = Math.max(0, 1 - (100 - safe) / (arc ? CONFIG.arcade.losePercent : CONFIG.losePopulationPercent)) * 100;
    fill.style.width = `${left}%`;
    fill.style.background = left > 50 ? 'var(--ok)' : left > 10 ? 'var(--accent)' : 'var(--danger)';
    shop.setMoney(s.money);
    waveBtn.disabled = s.waveActive || s.gameOver;
    waveBtn.innerHTML = s.waveActive ? `${ICON.alert}<span class="t">Тривога…</span>` : `${ICON.play}<span class="t">${s.attackMode === 'manual' ? 'Атака' : 'Хвиля'} ${s.wave + 1}${s.nextIn > 0 ? ` · ${Math.ceil(s.nextIn)} с` : ''}</span>`;
    waveBtn.title = s.waveActive ? 'Повітряна тривога' : s.attackMode === 'manual' ? 'Запустити заплановану атаку' : 'Почати наступну хвилю';
    speedBtn.innerHTML = `${ICON.ff}<span class="t">×${s.speed}</span>`;
    if (event === 'waveStart') showHush(!audio?.muted, 36000); // as long as the sirens in sound.js
    if (event?.type === 'waveEnd') showHush(!audio?.muted, 25000);
    if (event === 'waveStart') toast(`Хвиля ${s.wave}: ${Object.entries(CONFIG.drones).filter(([k]) => s.lastPlan[k]).map(([k, d]) => `${s.lastPlan[k]} ${d.short}`).join(', ')}; захід з ${compass(s.lastPlan.direction)}`, 3500);
    if (event?.type === 'casualties') log(`Влучання в місті: ${event.killed ? `загинуло ${event.killed}, ` : ''}поранено ${event.injured}`);
    if (event?.type === 'sold') toast(event.refund ? `Засіб продано: +${fmt(event.refund)}` : 'Уламки прибрано');
    if (event?.type === 'waveEnd') toast(`Відбій тривоги. Підвіз: боєзапас поповнено. Бюджет +${fmt(event.reward)}${event.interest ? ` (відсотки +${fmt(event.interest)})` : ''}${event.clean ? ` · без руйнувань +${fmt(event.clean)}` : ''}${event.fines ? ` · штрафи −${fmt(event.fines)}` : ''}`, 4000);
    if (event?.type === 'rebuilt') toast(`Відбудовано ${event.count} буд. −${fmt(event.spent)}${event.left ? ` · ще ${event.left} чекають грошей` : ''}`, 3500);
    if (event?.type === 'adNote') toast(event.text, 3500);
    if (event?.type === 'repaired') toast(`Ремонт прискорено −${fmt(event.cost)}`);
    if (event?.type === 'upgraded') toast(`Засіб прокачано до ${event.level} рівня`);
    if (event === 'mode' && leaderboardOn()) run = startRun().catch(() => null);
    if (event === 'mode') toast(`Аркада: першу хвилю запускаєш сам, далі хвиля щохвилини, і кожна сильніша за попередню. Поразка — коли зруйновано ${CONFIG.arcade.losePercent}% міста`, 4500);
    if (event === 'reset') { shownGameOver = false; run = null; }
    if (s.gameOver && !shownGameOver && s.mode !== 'pvp') { // PvP shows its own result (pvpMode.js)
      shownGameOver = true;
      let best = 0, record = false;
      if (s.mode === 'arcade') {
        best = Math.round(+localStorage.getItem(BEST_KEY)) || 0;
        record = s.score > best;
        if (record) { best = s.score; try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* private mode */ } }
      }
      const m = el('div', 'modal', `<div class="panel"><h2>Місто не втрималось</h2>
        ${s.mode === 'arcade' ? `<p class="final">Очки: <b>${fmt(s.score)}</b> · ${record ? 'новий рекорд!' : `рекорд ${fmt(best)}`}</p>` : ''}
        <p>Хвиль відбито: ${Math.max(0, s.wave - 1)} · Збито: ${s.kills} · Зруйновано будинків: ${s.buildingsLost}<br>Загинуло: ${s.killed} · Поранено: ${s.injured}</p>
        <button class="btn panel primary">Спробувати ще</button></div>`);
      m.querySelector('button').addEventListener('click', () => { m.remove(); if (api.toMenu) api.toMenu(true); else location.reload(); });
      if (s.mode === 'arcade' && s.score > 0 && leaderboardOn()) submitForm(m.querySelector('.final'), { run, score: s.score, wave: s.wave, kills: s.kills });
      document.body.appendChild(m);
    }
  });

  const api = { toast, notice, log, exclusive, select, root, actions, get selected() { return selected; }, toMenu: null }; // toMenu: set by main.js
  return api;
}
