// Time of day and weather controls + what the conditions do to each AD system.
import { CONFIG } from '../config.js';
import { WEATHER_NAMES } from '../world/conditions.js';
import { compass } from './attackPanel.js';
import { PRESETS, QUALITY, setQuality } from '../quality.js';

const fmtHour = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const ICON = { clear: '☀', clouds: '☁', fog: '🌫', rain: '🌧', snow: '❄', storm: '⛈' };

export function createEnvPanel({ environment, hud, labels = null, audio = null }) {
  const btn = document.createElement('button');
  btn.className = 'btn panel side-btn';
  hud.actions.prepend(btn);

  const panel = document.createElement('div');
  panel.className = 'envp panel side';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="row head"><b>Погода і налаштування</b><button class="x" aria-label="Закрити">✕</button></div>
    <details open><summary>Час і погода</summary>
    <div class="lbl">Час доби</div>
    <div class="seg" data-g="time"><button data-v="auto">Реальний (Київ)</button><button data-v="manual">Вручну</button></div>
    <label class="field" data-show="time"><span>Година <output data-o="hour"></output></span><input type="range" min="0" max="23.75" step="0.25" data-i="hour"></label>
    <div class="lbl">Погода</div>
    <div class="seg" data-g="weather"><button data-v="auto">Як зараз у Подільську</button><button data-v="manual">Вручну</button></div>
    <div class="kinds" data-show="weather">${Object.entries(WEATHER_NAMES).map(([k, n]) => `<button class="small" data-kind="${k}">${ICON[k]} ${n}</button>`).join('')}</div>
    <label class="field" data-show="weather"><span>Вітер <output data-o="wind"></output></span><input type="range" min="0" max="25" step="1" data-i="wind"></label>
    <div class="now"></div></details>
    <details><summary>Вплив погоди на ППО</summary><div class="effects"></div></details>
    <details><summary>Налаштування</summary>
    <div class="lbl">Звук</div>
    <div class="seg" data-g="sound"><button data-s="on">Увімкнено</button><button data-s="off">Вимкнено</button></div>
    <div class="lbl">Підписи на карті</div>
    <div class="seg" data-g="labels"><button data-l="on">Показувати</button><button data-l="off">Сховати</button></div>
    <div class="lbl">Графіка</div>
    <div class="seg" data-g="quality">${Object.values(PRESETS).map((q) => `<button data-q="${q.name}" class="${q === QUALITY ? 'on' : ''}">${q.label}</button>`).join('')}</div>
    <div class="note">Низька — для слабких телефонів. Гра перезавантажиться.</div></details>`;
  hud.root.appendChild(panel);
  const $ = (q) => panel.querySelector(q);

  btn.addEventListener('click', () => { const open = panel.hidden; hud.exclusive(panel); panel.hidden = !open; btn.classList.toggle('on', open); render(); });
  $('.x').addEventListener('click', () => { panel.hidden = true; btn.classList.remove('on'); });
  panel.querySelectorAll('[data-g="time"] button').forEach((b) => b.addEventListener('click', () => environment.setTime(b.dataset.v === 'auto', environment.state.hour)));
  panel.querySelectorAll('[data-g="weather"] button').forEach((b) => b.addEventListener('click', () => environment.setWeather(b.dataset.v === 'auto')));
  panel.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => environment.setWeather(false, { kind: b.dataset.kind })));
  const LKEY = 'podilsk-labels';
  const setLabels = (on) => {
    labels?.setVisible(on);
    panel.querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('on', (b.dataset.l === 'on') === on));
    try { localStorage.setItem(LKEY, on ? '1' : '0'); } catch { /* private mode: not remembered */ }
  };
  setLabels(localStorage.getItem(LKEY) !== '0');
  panel.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => setLabels(b.dataset.l === 'on')));
  const setSound = (on) => {
    audio?.setMuted(!on);
    panel.querySelectorAll('[data-s]').forEach((b) => b.classList.toggle('on', (b.dataset.s === 'on') === on));
  };
  setSound(!audio?.muted);
  panel.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => setSound(b.dataset.s === 'on')));
  panel.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.q !== QUALITY.name) setQuality(b.dataset.q); }));
  $('[data-i="hour"]').addEventListener('input', (e) => environment.setTime(false, +e.target.value));
  $('[data-i="wind"]').addEventListener('input', (e) => environment.setWeather(false, { wind: +e.target.value }));

  function render() {
    const s = environment.state, w = s.weather, env = environment.env;
    btn.innerHTML = `${ICON[w.kind]}<span class="t">${fmtHour(s.hour)}</span>`;
    btn.title = 'Погода, час, звук, графіка';
    if (panel.hidden) return;
    for (const [g, auto] of [['time', s.autoTime], ['weather', s.autoWeather]]) {
      panel.querySelectorAll(`[data-g="${g}"] button`).forEach((b) => b.classList.toggle('on', (b.dataset.v === 'auto') === auto));
      panel.querySelectorAll(`[data-show="${g}"]`).forEach((e) => { e.hidden = auto; });
    }
    $('[data-i="hour"]').value = s.hour;
    $('[data-o="hour"]').textContent = fmtHour(s.hour);
    $('[data-i="wind"]').value = w.wind;
    $('[data-o="wind"]').textContent = `${Math.round(w.wind)} м/с`;
    panel.querySelectorAll('[data-kind]').forEach((b) => b.classList.toggle('on', b.dataset.kind === w.kind));
    const phase = env.daylight > 0.8 ? 'день' : env.daylight > 0.1 ? 'сутінки' : 'ніч';
    $('.now').innerHTML = `<b>${fmtHour(s.hour)}</b> (${phase}) · ${ICON[w.kind]} ${WEATHER_NAMES[w.kind]} · ${Math.round(w.temp)}°C<br>
      Вітер ${Math.round(w.wind)} м/с з ${compass(w.windDir)} · видимість ${(w.visibility / 1000).toFixed(1)} км · хмарність ${Math.round(w.cloud)}%<br>
      <span class="muted">Джерело: ${s.source}</span>`;
    $('.effects').innerHTML = Object.values(CONFIG.defenses).filter((d) => d.group === 'ППО').map((d) => {
      const e = environment.effect(d);
      const pct = Math.round((e.range / d.range) * 100);
      const cls = e.grounded || pct < 40 ? 'bad' : pct < 85 ? 'warn' : 'ok';
      return `<div class="eff ${cls}"><span>${d.short}</span><b>${e.grounded ? 'не працює' : `${pct}%`}</b><em>${e.notes.join(', ') || 'без обмежень'}</em></div>`;
    }).join('');
  }
  environment.onChange(render);
  return { render };
}
