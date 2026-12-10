// Follow camera + telemetry for one enemy drone/missile or one of our units.
import * as THREE from 'three';
import { compass } from './attackPanel.js';
import { ICON } from './icons.js';
import { picHtml, vsHtml, SENSOR } from './shop.js';

const STATE = { cruise: 'Крейсерський політ', dive: 'Атака (пікірування)', falling: 'Падіння' };

const KEY_ROWS = new Set(['Стан', 'Висота', 'Швидкість', 'До цілі', 'Дальність', 'Збито', 'Набоїв', 'Ракет у пакеті', 'Дронів на базі']);

/** Bar 0..1 under a stat tile. */
const bar = (f) => `<i class="bar"><i style="width:${Math.round(Math.max(0, Math.min(1, f)) * 100)}%"></i></i>`;
const JAM = { gnss: 'GPS / ГНСС', mesh: 'mesh-зв’язок', rf: 'канали FPV' };

/** The changing part of the unit card: status line and three stat tiles. */
function unitLive(r, s) {
  const tone = !r.alive ? 'bad' : /Вогонь|Пуск|Захоплення|Наведення/.test(r.status) ? 'fire' : /Затримка|Збій|неможливі|Передислокація|Перезаряджання|Несправність|вичерпано|закінчились/.test(r.status) ? 'warn' : 'ok';
  const ammo = s.kind === 'gun' ? ['Набоїв', `${r.rounds} / ${s.mag}`, r.rounds / s.mag]
    : s.kind === 'missile' ? ['Ракет', `${r.ammo} / ${s.salvo}`, r.ammo / s.salvo]
      : s.kind === 'drone' ? ['Дронів', `${r.stock} / ${s.stock}`, r.stock / s.stock]
        : ['Глушить', JAM[s.jam] ?? '—', null];
  const reach = r.env?.grounded ? 'не працює' : `${((r.env?.range ?? s.range) / 1000).toLocaleString('uk-UA', { maximumFractionDigits: 1 })} км`;
  const stock = s.kind === 'gun' ? ['запас набоїв', r.reserve] : s.kind === 'missile' ? ['запас ракет', r.spare] : s.kind === 'drone' ? ['запас дронів', r.spare] : null;
  const notes = [...(r.env?.notes ?? []), ...(stock ? [`${stock[0]} ${stock[1]}`] : []), ...(r.misfires || r.failures ? [`відмов: ${r.misfires + r.failures}`] : []), ...(r.breakdowns ? [`поломок: ${r.breakdowns}`] : [])];
  return `<div class="u-status ${tone}">${r.status}</div>
    <div class="tiles">
      <div><b>${s.kind === 'ew' ? '—' : r.kills}</b><span>Збито</span></div>
      <div><b>${ammo[1]}</b><span>${ammo[0]}</span>${ammo[2] == null ? '' : bar(ammo[2])}</div>
      <div><b>${reach}</b><span>Дальність зараз</span>${bar((r.env?.range ?? s.range) / s.range)}</div>
    </div>${notes.length ? `<div class="u-note">${notes.join(' · ')}</div>` : ''}`;
}

export function createFollow({ camera, controls, game, hud, setFreeTarget = () => {}, onMove = () => {} }) {
  const panel = document.createElement('div');
  panel.className = 'telemetry panel';
  panel.hidden = true;
  panel.innerHTML = `<div class="row head"><b data-title></b><button class="small more-btn" aria-expanded="false"></button><button class="x" aria-label="Перестати стежити">${ICON.x}</button></div>
    <div class="ucard" hidden><div class="u-top"></div><div class="live"></div><details class="ttx"><summary>Технічні характеристики</summary><ul></ul></details></div>
    <div class="row unit-actions" hidden><button class="small repair" data-act="repair" hidden></button><button class="small up" data-act="up" hidden></button><button class="small" data-act="move">Перемістити</button><button class="small danger" data-act="sell"></button></div><dl></dl>`;
  hud.root.appendChild(panel);
  const title = panel.querySelector('[data-title]');
  const dl = panel.querySelector('dl');
  panel.querySelector('.x').addEventListener('click', () => stop());
  // on a phone the full card covers half the map: show the key rows, the rest on demand
  const moreBtn = panel.querySelector('.more-btn');
  const setCompact = (on) => {
    panel.classList.toggle('compact', on);
    moreBtn.textContent = on ? 'Більше ▾' : 'Менше ▴';
    moreBtn.setAttribute('aria-expanded', String(!on));
  };
  setCompact(matchMedia('(max-width: 900px)').matches);
  moreBtn.addEventListener('click', () => setCompact(!panel.classList.contains('compact')));
  const actions = panel.querySelector('.unit-actions');
  const unitBox = panel.querySelector('.ucard'), live = unitBox.querySelector('.live');
  const sellBtn = actions.querySelector('[data-act="sell"]');
  const upBtn = actions.querySelector('[data-act="up"]');
  const repairBtn = actions.querySelector('[data-act="repair"]');
  repairBtn.addEventListener('click', () => { if (sel?.type === 'unit') { const err = game.repair(sel.ref); if (err) hud.toast(err); render(); } });
  upBtn.addEventListener('click', () => { if (sel?.type === 'unit') { const err = game.upgrade(sel.ref); if (err) hud.toast(err); render(); } });
  actions.querySelector('[data-act="move"]').addEventListener('click', () => { if (sel?.type === 'unit') onMove(sel.ref); });
  sellBtn.addEventListener('click', () => {
    if (sel?.type !== 'unit') return;
    if (!sellBtn.dataset.confirm) { sellBtn.dataset.confirm = '1'; sellBtn.textContent = 'Точно прибрати?'; return; }
    const err = game.sell(sel.ref);
    if (err) hud.toast(err); else stop();
  });

  let sel = null, lostAt = 0, uiTimer = 0, since = 0;
  const p = new THREE.Vector3(), diff = new THREE.Vector3();

  const posOf = (s, out) => (s.type === 'drone' ? out.copy(s.ref.pos) : out.set(s.ref.x, s.ref.y + 3, s.ref.z));

  function start(target) {
    sel = target;
    lostAt = 0;
    since = 0;
    setFreeTarget(true);
    const unit = target.type === 'unit';
    actions.hidden = unitBox.hidden = !unit;
    dl.hidden = moreBtn.hidden = unit;
    panel.classList.toggle('is-unit', unit);
    if (unit) { // the parts that do not change: icon, what it is good against, specs
      const s = target.ref.spec;
      unitBox.querySelector('.u-top').innerHTML = `${picHtml(s)}<div>${vsHtml(s)}<small>${SENSOR[s.sensor] ?? ''}</small></div>`;
      unitBox.querySelector('.ttx ul').innerHTML = s.ttx.map((t) => `<li>${t}</li>`).join('');
    }
    delete sellBtn.dataset.confirm;
    panel.hidden = false;
    render();
  }
  function stop() {
    sel = null;
    panel.hidden = true;
    setFreeTarget(false);
  }

  /** Nearest drone or unit to a screen point (client px), within `radius` px. */
  function pick(clientX, clientY, rect, radius = 36) {
    let best = null, bd = radius;
    const test = (type, ref, pos) => {
      const v = pos.clone().project(camera);
      if (v.z > 1) return;
      const d = Math.hypot((v.x + 1) / 2 * rect.width + rect.left - clientX, (1 - v.y) / 2 * rect.height + rect.top - clientY);
      if (d < bd) { bd = d; best = { type, ref }; }
    };
    for (const d of game.drones) if (d.state !== 'falling') test('drone', d, d.pos);
    for (const u of game.units) test('unit', u, new THREE.Vector3(u.x, u.y + 3, u.z));
    if (best) start(best);
    return !!best;
  }

  function rows(list) {
    dl.innerHTML = list.map(([k, v]) => { const c = KEY_ROWS.has(k) ? '' : ' class="more"'; return `<dt${c}>${k}</dt><dd${c}>${v}</dd>`; }).join('');
  }

  function render() {
    if (!sel) return;
    const r = sel.ref;
    if (sel.type === 'drone') {
      title.textContent = `${r.spec.name} #${r.id}`;
      const heading = (Math.atan2(r.dir.x, -r.dir.z) * 180) / Math.PI;
      const h = (heading + 360) % 360;
      rows([
        ['Стан', r.removed ? 'Вибув' : STATE[r.state] ?? r.state],
        ['Висота', `${Math.round(r.pos.y)} м`],
        ['Швидкість', `${Math.round(r.speed * 3.6)} км/год`],
        ['Курс', `${Math.round(h)}° (${compass(h)})`],
        ['Міцність', `${Math.max(0, r.hp)} / ${r.spec.hp}`],
        ['Навігація', r.navState],
        ['Зв’язок', r.link],
        ['Антиглушіння', r.spec.nav !== 'gnss' ? '—' : r.crpa ? 'CRPA' : 'немає'],
        ['Ціль', r.targetLabel],
        ['Ризик для міста', r.risk != null ? (r.risk > 0.5 ? 'під ціллю забудова' : r.risk > 0.2 ? 'середній' : 'низький') : '—'],
        ['До цілі', r.distToTarget != null ? `${(r.distToTarget / 1000).toFixed(2)} км` : '—'],
      ]);
    } else {
      title.textContent = `${r.spec.name} #${r.id}${r.level > 1 ? ` · рів. ${r.level}` : ''}`;
      const s = r.spec;
      actions.hidden = false;
      // the next level's price
      const up = game.nextUpgrade(r);
      const fixCost = game.repairCost(r); // a broken unit: the crew fixes it for free, slowly, or the player pays
      repairBtn.hidden = fixCost === null;
      if (fixCost !== null) { repairBtn.textContent = `Швидкий ремонт −${fixCost.toLocaleString('uk-UA')}`; repairBtn.disabled = game.state.money < fixCost; }
      upBtn.hidden = !r.alive;
      upBtn.textContent = up === null ? 'Макс. рівень' : `Прокачати −${up.toLocaleString('uk-UA')}`;
      upBtn.disabled = up === null || game.state.money < up;
      if (!sellBtn.dataset.confirm) {
        const refund = game.refundOf(r);
        sellBtn.textContent = r.alive ? `Продати +${refund.toLocaleString('uk-UA')}` : 'Прибрати уламки';
      }
      live.innerHTML = unitLive(r, s);
    }
  }

  function update(dt) {
    if (!sel) return;
    const r = sel.ref;
    const gone = sel.type === 'drone' ? r.removed : r.removed;
    if (gone && !lostAt) { lostAt = performance.now(); render(); }
    if (lostAt && performance.now() - lostAt > 2500) return stop();
    if (!r.removed) {
      posOf(sel, p);
      // move target and camera together so the player's zoom/orbit is kept; glide over for a moment, then lock
      // on (a smoothed chase trails a 250 m/s missile by ~30 m, pushing it off the centre of the screen)
      since += dt;
      diff.subVectors(p, controls.target).multiplyScalar(since < 0.6 ? 1 - Math.exp(-8 * dt) : 1);
      controls.target.add(diff);
      camera.position.add(diff);
    }
    uiTimer -= dt;
    if (uiTimer <= 0) { uiTimer = 0.2; render(); }
  }

  addEventListener('keydown', (e) => { if (e.key === 'Escape') stop(); });
  return { pick, start, stop, update, get active() { return sel; } };
}
