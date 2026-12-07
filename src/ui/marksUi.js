// Marker settings block, shared by the main menu and the in-game settings panel: street names, place pins (all or by
// kind), the player's own places and the size. Changes go straight to the map (mapLabels.setMarks).
import { PLACE_NAMES, PLACE_STYLE } from '../city/mapLabels.js';

const SIZE_LABEL = { small: 'Малі', normal: 'Звичайні', large: 'Великі' };

export function marksHtml(m) {
  return `<div class="marks">
    <label class="mm-row"><span>Назви вулиць</span><input type="checkbox" data-m="streets" ${m.streets ? 'checked' : ''}></label>
    <label class="mm-row"><span>Мої позначки<small>з редактора: укриття, бази служб</small></span><input type="checkbox" data-m="mine" ${m.mine ? 'checked' : ''}></label>
    <label class="mm-row"><span>Позначки місць</span><input type="checkbox" data-m="pins" ${m.pins ? 'checked' : ''}></label>
    <div class="kinds"${m.pins ? '' : ' hidden'}>${Object.entries(PLACE_NAMES).map(([k, t]) => `<button data-kind="${k}" class="${m.hidden.includes(k) ? '' : 'on'}" aria-pressed="${!m.hidden.includes(k)}"><span>${PLACE_STYLE[k][0]}</span>${t}</button>`).join('')}</div>
    <div class="mm-row"><span>Розмір</span><div class="seg">${Object.entries(SIZE_LABEL).map(([k, t]) => `<button data-size="${k}" class="${m.size === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
  </div>`;
}

export function wireMarks(box, labels) {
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
