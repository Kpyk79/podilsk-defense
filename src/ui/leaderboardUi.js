// Leaderboard views: the list of best arcade results, and the "send my result" form after an arcade run.
import { enabled, topScores, submitScore, placeOf, cleanName, startRun, NAME_KEY } from '../net/leaderboard.js';

const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export { enabled as leaderboardOn, startRun };

/** Ordered list of results; the row with id `mine` is marked. */
export const boardHtml = (rows, mine = null) => (rows.length
  ? `<ol class="board">${rows.map((r) => `<li${r.id === mine ? ' class="me"' : ''}><span class="nm">${esc(r.name)}</span><span class="wv">хв. ${r.wave}</span><b>${fmt(r.score)}</b></li>`).join('')}</ol>`
  : '<p class="muted">Поки що порожньо — будь першим.</p>');

async function fill(box, mine) {
  box.innerHTML = '<p class="muted">Завантаження…</p>';
  try { box.innerHTML = boardHtml(await topScores(20), mine); } catch (err) { box.innerHTML = `<p class="muted">Таблиця недоступна: ${esc(err.message)}</p>`; }
}

/** A modal with the top results (from the start screen). */
export function openBoard() {
  const m = document.createElement('div');
  m.className = 'modal top';
  m.innerHTML = '<div class="panel"><h2>Таблиця лідерів</h2><div class="list"></div><button class="btn panel">Закрити</button></div>';
  m.querySelector('button').addEventListener('click', () => m.remove());
  document.body.appendChild(m);
  fill(m.querySelector('.list'));
}

/** "Send my result" form placed right after `host` (the score line of the arcade game-over window). result: { run (promise of the run ticket), score, wave, kills }. */
export function submitForm(host, result) {
  const box = document.createElement('div');
  box.className = 'sendscore';
  let saved = '';
  try { saved = localStorage.getItem(NAME_KEY) ?? ''; } catch { /* private mode */ }
  box.innerHTML = `<form><input maxlength="20" placeholder="Твій нік" aria-label="Нік для таблиці лідерів" value="${esc(saved)}"><button class="btn panel">У таблицю лідерів</button></form><div class="list"></div>`;
  host.after(box);
  const form = box.querySelector('form'), input = box.querySelector('input'), list = box.querySelector('.list');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = cleanName(input.value);
    if (!name) { input.focus(); return; }
    try { localStorage.setItem(NAME_KEY, name); } catch { /* private mode */ }
    form.querySelector('button').disabled = true;
    try {
      const run = await result.run;
      if (!run) throw new Error('гра почалась без зв’язку з сервером');
      const id = await submitScore({ ...result, run, name });
      const place = await placeOf(result.score).catch(() => null);
      form.outerHTML = `<p class="final">Надіслано${place ? `: <b>${place} місце</b>` : ''}</p>`;
      fill(list, id);
    } catch (err) {
      form.querySelector('button').disabled = false;
      list.innerHTML = `<p class="muted">Не вдалося надіслати: ${esc(err.message)}</p>`;
    }
  });
}
