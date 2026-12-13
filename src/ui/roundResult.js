// PvP: the round's results over the whole screen at the end of a wave. The card rises in, the rows follow one
// by one and their numbers count up. A tap, the button or 8 s closes it.
const fmt = (n) => Math.round(n).toLocaleString('uk-UA');

/** Shows { title, sub, tone: 'good' | 'bad', rows: [[label, number, unit?]], foot }; returns a close function. */
export function showRoundResult({ title, sub = '', tone = 'good', rows, foot = '' }) {
  const el = document.createElement('div');
  el.className = `roundres ${tone}`;
  el.innerHTML = `<div class="card">
      <small class="sub">${sub}</small><h2>${title}</h2>
      <ul>${rows.map(([label, , unit = ''], i) => `<li style="--i:${i}"><span>${label}</span><b data-i="${i}">0</b>${unit ? `<em>${unit}</em>` : ''}</li>`).join('')}</ul>
      ${foot ? `<p class="foot" style="--i:${rows.length}">${foot}</p>` : ''}
      <button class="btn primary">Далі</button>
    </div>`;
  document.body.appendChild(el);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cells = [...el.querySelectorAll('[data-i]')];
  const t0 = performance.now();
  let raf = 0;
  (function count(now) { // each row starts when it has slid in, then counts up over 0.8 s
    let busy = false;
    cells.forEach((c, i) => {
      const k = still ? 1 : Math.min(1, Math.max(0, (now - t0 - 350 - i * 120) / 800));
      if (k < 1) busy = true;
      c.textContent = fmt(rows[i][1] * (1 - (1 - k) ** 3));
    });
    if (busy) raf = requestAnimationFrame(count);
  })(t0);
  const close = () => {
    if (!el.isConnected) return;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    el.classList.add('out');
    setTimeout(() => el.remove(), still ? 0 : 300);
  };
  const timer = setTimeout(close, 8000);
  el.addEventListener('click', close);
  return close;
}
