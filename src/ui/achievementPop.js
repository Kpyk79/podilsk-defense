// "Achievement unlocked" card that slides in at the top; several in a row are shown one after another.
import { ICON } from './icons.js';

const el = (cls, html) => Object.assign(document.createElement('div'), { className: cls, innerHTML: html });

export function createAchievementPop(root) {
  const queue = [];
  let busy = false;
  function next() {
    const a = queue.shift();
    if (!a) { busy = false; return; }
    busy = true;
    const card = el('achpop panel', `<span class="ai">${ICON[a.icon] ?? ''}</span><div><small>Досягнення</small><b>${a.name}</b></div>`);
    card.setAttribute('role', 'status');
    root.appendChild(card);
    setTimeout(() => { card.classList.add('out'); setTimeout(() => { card.remove(); next(); }, 300); }, 3200);
  }
  return (a) => { queue.push(a); if (!busy) next(); };
}
