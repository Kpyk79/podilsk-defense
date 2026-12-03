// HTML overlay: stats, build cards, wave controls, toasts, game-over dialog.
import { CONFIG } from '../config.js';
import { compass } from './attackPanel.js';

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
    <div class="stat"><b data-k="enemies"></b><span>У повітрі</span></div>
    <div class="stat kills"><b data-k="kills"></b><span>Збито</span></div>
    <div class="stat hurt"><b data-k="hurt"></b><span>Загиблі / поранені</span></div>`);
  root.appendChild(stats);
  const val = (k) => stats.querySelector(`[data-k="${k}"]`);
  const fill = stats.querySelector('.fill');

  const HINT_KEY = 'podilsk-hint-closed';
  const hint = el('div', 'hint panel', '<button class="x" aria-label="Закрити підказку">✕</button>Перетягуй карту, щоб рухатись. Колесо або щипок — масштаб. Права кнопка або два пальці — поворот. Обери ППО/РЕБ і торкнись карти. Торкнись дрона чи техніки — стежити й бачити телеметрію.<br><small>Карта © учасники OpenStreetMap, будівлі © Microsoft (ODbL)</small>');
  if (localStorage.getItem(HINT_KEY) !== '1') root.appendChild(hint);
  hint.querySelector('.x').addEventListener('click', () => { hint.remove(); localStorage.setItem(HINT_KEY, '1'); });

  // short feed of what the emergency services and AD are doing
  const feed = el('div', 'feed');
  root.appendChild(feed);
  function log(text) {
    const line = el('div', 'panel', text);
    feed.prepend(line);
    while (feed.children.length > 4) feed.lastChild.remove();
    setTimeout(() => line.remove(), 7000);
  }

  /** Only one side panel (attack, weather) open at a time. */
  function exclusive(panel) {
    for (const p of root.querySelectorAll('.side')) if (p !== panel) p.hidden = true;
    root.querySelectorAll('.side-btn').forEach((b) => b.classList.remove('on'));
  }

  const build = el('div', 'build panel');
  root.appendChild(build);
  const cards = {};
  let selected = null, group = null;
  for (const [kind, spec] of Object.entries(CONFIG.defenses)) {
    if (spec.group !== group) { group = spec.group; build.appendChild(el('div', 'group', group)); }
    const c = el('button', `card${spec.kind === 'ew' ? ' ew' : ''}`, `
      <div class="ico"${spec.color ? ` style="color:${spec.color}"` : ''}>${spec.short}</div>
      <div><div class="ttl">${spec.name}</div>
      <div class="sub"><span class="cost">${fmt(spec.cost)}</span> · ${(spec.range / 1000).toFixed(1)} км</div></div>`);
    c.title = [spec.desc, '', ...spec.ttx].join('\n');
    c.addEventListener('click', () => select(selected === kind ? null : kind));
    build.appendChild(c);
    cards[kind] = c;
  }
  function select(kind) {
    selected = kind;
    for (const [k, c] of Object.entries(cards)) c.classList.toggle('selected', k === kind);
    onSelect(kind);
    if (kind) toast(CONFIG.defenses[kind].desc, 3500);
  }

  const actions = el('div', 'actions');
  const soundBtn = el('button', 'btn panel');
  const speedBtn = el('button', 'btn panel', '×1');
  const waveBtn = el('button', 'btn panel primary', 'Почати хвилю');
  actions.append(soundBtn, speedBtn, waveBtn);
  const soundLabel = () => {
    soundBtn.textContent = audio.muted ? '🔇' : '🔊';
    soundBtn.setAttribute('aria-label', audio.muted ? 'Увімкнути звук' : 'Вимкнути звук');
  };
  soundLabel();
  soundBtn.addEventListener('click', () => { audio.setMuted(!audio.muted); soundLabel(); });
  root.appendChild(actions);
  speedBtn.addEventListener('click', () => game.setSpeed(game.state.speed === 1 ? 2 : game.state.speed === 2 ? 4 : 1));
  waveBtn.addEventListener('click', () => { const err = game.startWave(getPlan()); if (err) toast(err); });

  const toastEl = el('div', 'toast panel');
  root.appendChild(toastEl);
  let toastTimer;
  function toast(text, ms = 2200) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  let shownGameOver = false;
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
    val('hurt').textContent = `${s.killed} / ${s.injured}`;
    fill.style.width = `${safe}%`;
    fill.style.background = safe > 75 ? 'var(--ok)' : safe > 55 ? 'var(--accent)' : 'var(--danger)';
    for (const [k, c] of Object.entries(cards)) c.classList.toggle('poor', s.money < CONFIG.defenses[k].cost);
    waveBtn.disabled = s.waveActive || s.gameOver;
    waveBtn.textContent = s.waveActive ? 'Повітряна тривога…' : `${s.attackMode === 'manual' ? 'Запустити атаку' : 'Почати хвилю'} ${s.wave + 1}`;
    speedBtn.textContent = `×${s.speed}`;
    if (event === 'waveStart') toast(`Хвиля ${s.wave}: ${s.lastPlan.shahed} шахедів, ${s.lastPlan.missile} ракет, захід з ${compass(s.lastPlan.direction)}`, 3500);
    if (event?.type === 'casualties') log(`Влучання в місті: ${event.killed ? `загинуло ${event.killed}, ` : ''}поранено ${event.injured}`);
    if (event?.type === 'sold') toast(event.refund ? `Засіб продано: +${fmt(event.refund)}` : 'Уламки прибрано');
    if (event?.type === 'waveEnd') toast(`Відбій тривоги. Бюджет +${fmt(event.reward)}`, 3000);
    if (s.gameOver && !shownGameOver) {
      shownGameOver = true;
      const m = el('div', 'modal', `<div class="panel"><h2>Місто не втрималось</h2>
        <p>Хвиль відбито: ${Math.max(0, s.wave - 1)} · Збито: ${s.kills} · Зруйновано будинків: ${s.buildingsLost}<br>Загинуло: ${s.killed} · Поранено: ${s.injured}</p>
        <button class="btn panel primary">Спробувати ще</button></div>`);
      m.querySelector('button').addEventListener('click', () => location.reload());
      document.body.appendChild(m);
    }
  });

  return { toast, log, exclusive, select, root, actions, get selected() { return selected; } };
}
