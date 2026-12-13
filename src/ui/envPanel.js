// Time of day and weather controls + what the conditions do to each AD system.
import { CONFIG } from '../config.js';
import { WEATHER_NAMES } from '../world/conditions.js';
import { compass } from './attackPanel.js';
import { PRESETS, QUALITY, setQuality } from '../quality.js';
import { ICON } from './icons.js';
import { marksHtml, wireMarks } from './marksUi.js';

const fmtHour = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const wxIcon = (kind, daylight) => (kind === 'clear' && daylight < 0.1 ? ICON.night : ICON[kind]);

export function createEnvPanel({ environment, hud, labels = null, audio = null, tutorial = null, compassLabels = null }) {
  const btn = document.createElement('button');
  btn.className = 'envbtn btn panel side-btn';
  hud.actions.prepend(btn);

  const panel = document.createElement('div');
  panel.className = 'envp panel side';
  panel.hidden = true;
  const sw = (k, title, sub) => `<label class="switch"><span>${title}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" role="switch" data-sw="${k}"><i></i></label>`;
  panel.innerHTML = `
    <div class="row head"><b>Погода і налаштування</b><button class="x" aria-label="Закрити">${ICON.x}</button></div>
    <div class="hero"><div class="hero-ico"></div><div class="hero-main"><b class="hero-time"></b><span class="hero-sub"></span></div><b class="hero-temp"></b></div>
    <div class="chips"></div>
    <div class="tabs" role="tablist">
      <button role="tab" data-tab="weather">Погода</button><button role="tab" data-tab="ad">Вплив на ППО</button><button role="tab" data-tab="set">Налаштування</button><span class="ink"></span>
    </div>
    <section data-pane="weather">
      ${sw('time', 'Реальний час', 'за Києвом')}
      <label class="field" data-show="time"><span>Година <output data-o="hour"></output></span><input type="range" min="0" max="23.75" step="0.25" data-i="hour"></label>
      ${sw('weather', 'Реальна погода', 'як зараз у Подільську')}
      <div class="wx" data-show="weather">${Object.entries(WEATHER_NAMES).map(([k, n]) => `<button data-kind="${k}">${ICON[k]}<span>${n}</span></button>`).join('')}</div>
      <label class="field" data-show="weather"><span>Вітер <output data-o="wind"></output></span><input type="range" min="0" max="25" step="1" data-i="wind"></label>
      <div class="muted src"></div>
    </section>
    <section data-pane="ad" hidden><div class="muted">Наскільки погода зараз зменшує дальність кожної системи.</div><div class="effects"></div></section>
    <section data-pane="set" hidden>
      <div class="grp-h"><span class="gi">${ICON.sound}</span>Звук</div>
      ${sw('sound', 'Звуки гри', 'постріли, вибухи, дрони')}
      ${sw('siren', 'Сирена тривоги', 'на початку й наприкінці атаки')}
      ${sw('svc', 'Сирени служб', 'швидкі, пожежні, поліція')}
      <div class="grp-h"><span class="gi">${ICON.map}</span>Карта</div>
      ${sw('labels', 'Назви на карті', 'вулиці, магазини, зупинки')}
      ${sw('compass', 'Сторони світу', 'Пн, Сх, Пд, Зх у небі')}
      ${labels ? `<details class="marksbox"><summary>Які позначки показувати</summary><div></div></details>` : ''}
      <div class="grp-h"><span class="gi">${ICON.bulb}</span>Підказки</div>
      <button class="switch tutbtn"><span>Показати підказки ще раз<small>крок за кроком: як купити, поставити, атакувати</small></span>${ICON.play}</button>
      <div class="grp-h"><span class="gi">${ICON.monitor}</span>Графіка</div>
      <div class="seg" data-g="quality">${Object.values(PRESETS).map((q) => `<button data-q="${q.name}" class="${q === QUALITY ? 'on' : ''}">${q.label}</button>`).join('')}</div>
      <div class="note">Гра гальмує? Обери «${PRESETS.low.label}». Гра перезапуститься.</div>
    </section>`;
  hud.root.appendChild(panel);
  const $ = (q) => panel.querySelector(q);

  btn.addEventListener('click', () => { const open = panel.hidden; hud.exclusive(panel); panel.hidden = !open; btn.classList.toggle('on', open); render(); });
  $('.x').addEventListener('click', () => { panel.hidden = true; btn.classList.remove('on'); });
  const swi = (k) => $(`[data-sw="${k}"]`);
  swi('time').addEventListener('change', (e) => environment.setTime(e.target.checked, environment.state.hour));
  swi('weather').addEventListener('change', (e) => environment.setWeather(e.target.checked));
  panel.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => environment.setWeather(false, { kind: b.dataset.kind })));
  let tab = 'weather';
  const tabs = [...panel.querySelectorAll('[data-tab]')];
  const showTab = (t) => {
    tab = t;
    tabs.forEach((b, i) => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); if (on) $('.tabs').style.setProperty('--i', i); });
    panel.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== t; });
    render();
  };
  tabs.forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  const LKEY = 'podilsk-labels';
  const setLabels = (on) => {
    labels?.setVisible(on);
    swi('labels').checked = on;
    try { localStorage.setItem(LKEY, on ? '1' : '0'); } catch { /* private mode: not remembered */ }
  };
  setLabels(localStorage.getItem(LKEY) !== '0');
  swi('labels').addEventListener('change', (e) => setLabels(e.target.checked));
  swi('compass').checked = !!compassLabels?.on;
  swi('compass').addEventListener('change', (e) => compassLabels?.set(e.target.checked));
  // drawn on each open, so it shows what was set in the main menu meanwhile
  $('.marksbox')?.addEventListener('toggle', (e) => {
    if (!e.target.open) return;
    const box = e.target.lastElementChild;
    box.innerHTML = marksHtml(labels.marks);
    wireMarks(box, labels);
  });
  const setSound = (on) => { audio?.setMuted(!on); swi('sound').checked = on; };
  setSound(!audio?.muted);
  swi('sound').addEventListener('change', (e) => setSound(e.target.checked));
  swi('siren').checked = !!audio?.sirenOn;
  swi('svc').checked = !!audio?.serviceSirensOn;
  $('.tutbtn').addEventListener('click', () => { panel.hidden = true; btn.classList.remove('on'); tutorial?.replay(); });
  swi('siren').addEventListener('change', (e) => audio?.setSiren(e.target.checked));
  swi('svc').addEventListener('change', (e) => audio?.setServiceSirens(e.target.checked));
  panel.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.q !== QUALITY.name) setQuality(b.dataset.q); }));
  $('[data-i="hour"]').addEventListener('input', (e) => environment.setTime(false, +e.target.value));
  $('[data-i="wind"]').addEventListener('input', (e) => environment.setWeather(false, { wind: +e.target.value }));
  showTab(tab);

  function render() {
    const s = environment.state, w = s.weather, env = environment.env;
    btn.innerHTML = `${wxIcon(w.kind, env.daylight)}<span class="t">${fmtHour(s.hour)}</span>`;
    btn.title = 'Погода, час, звук, графіка';
    if (panel.hidden) return;
    const phase = env.daylight > 0.8 ? 'день' : env.daylight > 0.1 ? 'сутінки' : 'ніч';
    $('.hero-ico').innerHTML = wxIcon(w.kind, env.daylight);
    $('.hero-time').textContent = fmtHour(s.hour);
    $('.hero-sub').textContent = `${WEATHER_NAMES[w.kind]} · ${phase}`;
    $('.hero-temp').textContent = `${Math.round(w.temp)}°`;
    $('.chips').innerHTML = `<span>${ICON.wind}${Math.round(w.wind)} м/с, ${compass(w.windDir)}</span><span>${ICON.eye}${(w.visibility / 1000).toFixed(1)} км</span><span>${ICON.clouds}${Math.round(w.cloud)}%</span>`;
    if (tab === 'weather') {
      for (const [g, auto] of [['time', s.autoTime], ['weather', s.autoWeather]]) {
        swi(g).checked = auto;
        panel.querySelectorAll(`[data-show="${g}"]`).forEach((e) => { e.hidden = auto; });
      }
      $('[data-i="hour"]').value = s.hour;
      $('[data-o="hour"]').textContent = fmtHour(s.hour);
      $('[data-i="wind"]').value = w.wind;
      $('[data-o="wind"]').textContent = `${Math.round(w.wind)} м/с`;
      panel.querySelectorAll('[data-kind]').forEach((b) => b.classList.toggle('on', b.dataset.kind === w.kind));
      $('.src').textContent = `Джерело: ${s.source}`;
    }
    if (tab === 'ad') {
      $('.effects').innerHTML = Object.values(CONFIG.defenses).filter((d) => d.group === 'ППО').map((d) => {
        const e = environment.effect(d);
        const pct = e.grounded ? 0 : Math.round((e.range / d.range) * 100);
        const cls = e.grounded || pct < 40 ? 'bad' : pct < 85 ? 'warn' : 'ok';
        return `<div class="eff ${cls}"><b>${d.short}</b><div class="meter"><i style="width:${pct}%"></i></div><span>${e.grounded ? 'не працює' : `${pct}%`}</span><em>${e.notes.join(', ') || 'без обмежень'}</em></div>`;
      }).join('');
    }
  }
  environment.onChange(render);
  return { render };
}
