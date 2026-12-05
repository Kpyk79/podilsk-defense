// Favourite places: save the current view (where the camera looks from and at) under a name and fly back to it
// with one tap. Kept in localStorage, so they live across games on this device.
import { ICON } from './icons.js';

export const FAV_KEY = 'podilsk-favs';
const isVec = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

/** Reads the saved list; anything malformed (hand-edited storage, older format) is dropped. */
export function loadFavs(storage = localStorage) {
  try {
    const list = JSON.parse(storage.getItem(FAV_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((f) => typeof f?.name === 'string' && isVec(f.p) && isVec(f.t)) : [];
  } catch { return []; }
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function createFavorites({ root, camera, controls, exclusive }) {
  const btn = document.createElement('button');
  btn.className = 'favbtn panel side-btn';
  btn.title = 'Улюблені місця';
  btn.setAttribute('aria-label', 'Улюблені місця');
  btn.innerHTML = ICON.star;
  root.appendChild(btn);

  const panel = document.createElement('div');
  panel.className = 'favs panel side';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="row head"><b>Улюблені місця</b><button class="x" aria-label="Закрити">${ICON.x}</button></div>
    <form class="add"><input maxlength="30" placeholder="Назва, напр. «Вокзал»" aria-label="Назва місця"><button class="btn primary">Зберегти вид</button></form>
    <ul></ul>`;
  root.appendChild(panel);
  const list = panel.querySelector('ul'), input = panel.querySelector('input');

  let favs = loadFavs();
  const save = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch { /* private mode: lives till reload */ } };
  function draw() {
    list.innerHTML = favs.length ? favs.map((f, i) => `<li><button class="go" data-i="${i}">${ICON.star}<span>${esc(f.name)}</span></button><button class="x" data-del="${i}" aria-label="Видалити «${esc(f.name)}»">${ICON.x}</button></li>`).join('')
      : '<li class="empty">Наведи карту на потрібне місце й натисни «Зберегти вид».</li>';
  }
  draw();

  let fly = null; // eases camera position and look-at point to the saved ones over 0.7 s
  function frame(now) {
    if (!fly) return;
    fly.start ??= now;
    const t = Math.min(1, (now - fly.start) / 700), k = 1 - (1 - t) ** 3;
    camera.position.set(...fly.p0.map((v, i) => v + (fly.p[i] - v) * k));
    controls.target.set(...fly.t0.map((v, i) => v + (fly.t[i] - v) * k));
    controls.update();
    if (t < 1) requestAnimationFrame(frame); else fly = null;
  }

  panel.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = input.value.trim() || `Місце ${favs.length + 1}`;
    favs = [...favs, { name, p: camera.position.toArray(), t: controls.target.toArray() }];
    input.value = '';
    save(); draw();
  });
  list.addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]'), go = e.target.closest('.go');
    if (del) { favs = favs.filter((_, i) => i !== +del.dataset.del); save(); draw(); return; }
    if (!go) return;
    const f = favs[+go.dataset.i];
    fly = { p0: camera.position.toArray(), t0: controls.target.toArray(), p: f.p, t: f.t };
    requestAnimationFrame(frame);
    close();
  });

  function close() { panel.hidden = true; btn.classList.remove('on'); }
  panel.querySelector('.x').addEventListener('click', close);
  btn.addEventListener('click', () => {
    const open = panel.hidden;
    exclusive(panel);
    panel.hidden = !open;
    btn.classList.toggle('on', open);
  });
  return { close };
}
