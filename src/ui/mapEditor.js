// Map editor: mark services, shelters and places where people gather by tapping the map.
import { POI_TYPES } from '../game/poi.js';
import { ICON } from './icons.js';

export function createMapEditor({ pois, hud, placement, labels = null }) {
  const btn = document.createElement('button');
  btn.className = 'editbtn btn panel side-btn';
  btn.innerHTML = `${ICON.map}<span class="t">Редактор</span>`;
  btn.title = 'Позначити лікарні, пожежні, поліцію, укриття, магазини, зупинки та інші місця';
  hud.actions.prepend(btn);

  const panel = document.createElement('div');
  panel.className = 'mapedit panel side';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="row head"><b>Редактор карти</b><button class="x" aria-label="Закрити">${ICON.x}</button></div>
    <div class="muted">Обери тип і торкнись карти. Служби виїжджають з найближчої позначеної бази, люди біжать до укриттів і ходять по місцях.</div>
    <div class="kinds">${Object.entries(POI_TYPES).map(([k, t]) => `<button class="small" data-t="${k}" title="${t.hint}">${t.icon} ${t.name} <em data-n="${k}"></em></button>`).join('')}
      <button class="small danger" data-t="erase">✖ Стерти</button></div>
    <div class="row io"><button class="small" data-a="undo">↶ Скасувати</button><button class="small" data-a="export">Експорт</button><button class="small" data-a="import">Імпорт</button><button class="small danger" data-a="clear">Очистити все</button></div>
    <input type="file" accept=".json,application/json" hidden>`;
  hud.root.appendChild(panel);
  const $ = (q) => panel.querySelector(q);
  let tool = null, clearArmed = false;

  function setTool(t) {
    tool = t;
    panel.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    placement.setTargetPicker(t ? pick : null);
    if (t) hud.select(null);
  }
  function pick(p) {
    if (panel.hidden) return setTool(null);
    if (tool === 'erase') return hud.toast(pois.removeNear(p.x, p.z) ? 'Позначку прибрано' : 'Поруч немає позначок');
    const err = pois.add(tool, p.x, p.z);
    hud.toast(err ?? `${POI_TYPES[tool].icon} ${POI_TYPES[tool].name}: додано`);
  }
  function close() { panel.hidden = true; btn.classList.remove('on'); setTool(null); }
  // the player's own pins always show while editing, even if hidden in the marker settings; however the panel
  // gets hidden (closed here, or by another side panel opening), the marker setting applies again
  new MutationObserver(() => { if (panel.hidden) pois.setVisible(labels?.marks.mine ?? true); }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });

  btn.addEventListener('click', () => {
    if (!panel.hidden) return close();
    hud.exclusive(panel);
    panel.hidden = false;
    btn.classList.add('on');
    pois.setVisible(true);
  });
  $('.x').addEventListener('click', close);
  panel.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => setTool(tool === b.dataset.t ? null : b.dataset.t)));

  $('[data-a="undo"]').addEventListener('click', () => hud.toast(pois.undo() ? 'Останню позначку прибрано' : 'Немає що скасовувати'));
  $('[data-a="export"]').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([pois.exportJson()], { type: 'application/json' }));
    a.download = 'podilsk-mista.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  const file = $('input[type=file]');
  $('[data-a="import"]').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    if (f.size > 200_000) return hud.toast('Файл завеликий');
    const err = pois.importJson(await f.text());
    hud.toast(err ?? `Імпортовано: ${pois.list.length} позначок`);
  });
  $('[data-a="clear"]').addEventListener('click', (e) => {
    if (!clearArmed) { clearArmed = true; e.target.textContent = 'Точно очистити?'; return setTimeout(() => { clearArmed = false; e.target.textContent = 'Очистити все'; }, 3000); }
    clearArmed = false;
    e.target.textContent = 'Очистити все';
    pois.clear();
  });

  pois.onChange((list) => {
    for (const k of Object.keys(POI_TYPES)) $(`[data-n="${k}"]`).textContent = list.filter((p) => p.type === k).length || '';
  });
  return { close };
}
