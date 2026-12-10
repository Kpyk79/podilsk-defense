// Arcade air-alert map, like the alert maps on a phone: Podilsk and the towns around it, a sector showing where the
// next (or current) wave comes from, and how many of each threat to expect. North is up; the map is in km.
import { CONFIG } from '../config.js';
import { ICON } from './icons.js';

const R = 46; // map radius, km
// towns around Podilsk: [name, km east, km south] (approximate)
const TOWNS = [['Балта', 7, -21], ['Кодима', -31, -39], ['Слобідка', -21, -17], ['Ананьїв', 33, 3], ['Чорна', -15, 13], ['Окни', -5, 23]];
// the Moldovan border to the west, roughly
const BORDER = [[-46, -40], [-26, -25], [-23, -15], [-24, 0], [-25, 10], [-28, 25], [-15, 40], [-8, 46]];

const pt = (deg, r) => [Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r];
const f = (n) => n.toFixed(1);

/** SVG path of a ring sector centred on bearing `dir` (0 = north, clockwise), `spread` degrees wide, radii r0..r1. */
export function sector(dir, spread, r0, r1) {
  const w = Math.max(6, Math.min(359, spread)), a = dir - w / 2, b = dir + w / 2, big = w > 180 ? 1 : 0;
  const [p1, p2, p3, p4] = [pt(a, r0), pt(a, r1), pt(b, r1), pt(b, r0)];
  return `M${f(p1[0])} ${f(p1[1])}L${f(p2[0])} ${f(p2[1])}A${r1} ${r1} 0 ${big} 1 ${f(p3[0])} ${f(p3[1])}L${f(p4[0])} ${f(p4[1])}A${r0} ${r0} 0 ${big} 0 ${f(p1[0])} ${f(p1[1])}Z`;
}

/** [[short name, count]] of the threats in a plan, most numerous first. */
export const threatList = (plan, drones) => Object.entries(drones)
  .map(([k, d]) => [d.short, Math.round(plan?.[k] ?? 0)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);

const SIDES = ['півночі', 'північного сходу', 'сходу', 'південного сходу', 'півдня', 'південного заходу', 'заходу', 'північного заходу'];
const side = (deg) => SIDES[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

export function createAlertMap({ game, hud }) {
  const el = document.createElement('div');
  el.className = 'alertmap panel';
  el.hidden = true;
  el.innerHTML = `<div class="am-head"><b></b><button class="x" aria-label="Згорнути карту тривог" aria-expanded="true">${ICON.x}</button></div>
    <svg viewBox="${-R} ${-R} ${2 * R} ${2 * R}" role="img" aria-label="Карта тривог">
      <circle r="${R - 0.5}" class="am-bg"/>
      <circle r="15" class="am-ring"/><circle r="30" class="am-ring"/>
      <polyline class="am-border" points="${BORDER.map((p) => p.join(',')).join(' ')}"/>
      <text class="am-land" x="-40" y="6">МОЛДОВА</text>
      <path class="am-sector"/><g class="am-arrow"><line/><path/></g>
      ${TOWNS.map(([n, x, z]) => `<circle class="am-town" cx="${x}" cy="${z}" r="0.9"/><text class="am-name" x="${x + 1.8}" y="${z + 1.3}">${n}</text>`).join('')}
      <circle class="am-home" r="1.6"/><text class="am-name am-podilsk" x="2.4" y="1.4">Подільськ</text>
    </svg>
    <div class="am-list"></div>`;
  (hud.root.querySelector('.msgs') ?? hud.root).prepend(el); // top of the messages column: they line up under it, never over it
  const $ = (q) => el.querySelector(q);
  $('.x').addEventListener('click', () => {
    const min = el.classList.toggle('min');
    $('.x').setAttribute('aria-expanded', String(!min));
    $('.x').setAttribute('aria-label', min ? 'Розгорнути карту тривог' : 'Згорнути карту тривог');
  });

  let key = '';
  game.onChange((s) => {
    el.hidden = s.mode !== 'arcade' || s.gameOver;
    if (el.hidden) return;
    const k = `${s.waveActive}|${s.wave}|${Math.ceil(s.nextIn)}|${s.enemies}`;
    if (k === key) return;
    key = k;
    const live = s.waveActive, plan = live ? s.lastPlan : game.nextPlan(), wave = live ? s.wave : s.wave + 1;
    el.classList.toggle('live', live);
    $('.am-head b').textContent = live ? `Тривога · хвиля ${wave}` : s.nextIn > 0 ? `Хвиля ${wave} через ${Math.ceil(s.nextIn)} с` : `Очікується хвиля ${wave}`;
    $('.am-sector').setAttribute('d', sector(plan.direction, plan.spread, 12, R - 1));
    const [ax, ay] = pt(plan.direction, R - 4), [bx, by] = pt(plan.direction, 9), [hx, hy] = pt(plan.direction + 14, 15), [gx, gy] = pt(plan.direction - 14, 15);
    $('.am-arrow line').setAttribute('x1', f(ax)); $('.am-arrow line').setAttribute('y1', f(ay));
    $('.am-arrow line').setAttribute('x2', f(bx)); $('.am-arrow line').setAttribute('y2', f(by));
    $('.am-arrow path').setAttribute('d', `M${f(bx)} ${f(by)}L${f(hx)} ${f(hy)}L${f(gx)} ${f(gy)}Z`);
    const list = threatList(plan, CONFIG.drones), total = list.reduce((t, [, n]) => t + n, 0);
    $('.am-list').innerHTML = `<p>Із ${side(plan.direction)}: <b>${total}</b>${live ? ` · у повітрі ${s.enemies}` : ''}</p>
      <ul>${list.map(([n, c]) => `<li><b>${c}</b> ${n}</li>`).join('')}</ul>`;
  });
  return el;
}
