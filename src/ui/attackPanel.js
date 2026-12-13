// Attack planner: automatic waves, or a manual plan (counts, altitude, approach, spread,
// launch interval, mesh/CRPA share, strike points picked on the map).
import { heightAt } from '../world/height.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { ICON } from './icons.js';

export const COMPASS = ['Пн', 'Пн-Сх', 'Сх', 'Пд-Сх', 'Пд', 'Пд-Зх', 'Зх', 'Пн-Зх'];
export const compass = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

// manual plan in plain words: counts with -/+, the rest as a few named choices
export const CLS = { drone: 'дрон-камікадзе', jet: 'реактивний дрон', missile: 'ракета', fpv: 'FPV, б’є зблизька' };
export const CHOICES = [
  { title: 'Висота польоту', hint: 'для шахедів', set: (v) => ({ altitude: v }), get: (p) => p.altitude, opts: [['Низько', 50], ['Середньо', 140], ['Високо', 800], ['Дуже високо', 2000]] },
  { title: 'Як летять', set: (v) => ({ spread: v }), get: (p) => p.spread, opts: [['Одним потоком', 10], ['Віялом', 60], ['Звідусіль', 180]] },
  { title: 'Темп пусків', set: (v) => ({ interval: v }), get: (p) => p.interval, opts: [['Повільно', 4], ['Звичайно', 1.5], ['Шквал', 0.4]] },
  { title: 'Захист від РЕБ', hint: 'mesh-зв’язок, антиглушіння<span class="nopvp">, транзит</span>', set: (v) => v, get: (p) => p.meshShare,
    opts: [['Немає', { meshShare: 0, crpaShare: 0, transitShare: 0 }], ['Трохи', { meshShare: 0.2, crpaShare: 0.1, transitShare: 0.15 }], ['Багато', { meshShare: 0.5, crpaShare: 0.35, transitShare: 0.3 }]] },
];
const val = (v) => (typeof v === 'object' ? v.meshShare : v);
const nearest = (c, p) => c.opts.reduce((best, o, i) => (Math.abs(val(o[1]) - c.get(p)) < Math.abs(val(c.opts[best][1]) - c.get(p)) ? i : best), 0);
const MAX_TARGETS = 8;

export function createAttackPanel({ game, hud, scene, placement }) {
  const plan = { shahed: 12, geran4: 0, geran5: 0, banderol: 0, missile: 2, fpv: 0, fpvFiber: 0, molniya: 0, altitude: 140, direction: 90, spread: 40, interval: 1.5, meshShare: 0.2, crpaShare: 0.1, transitShare: 0.15, targets: [] };
  const markers = [];

  const btn = document.createElement('button');
  btn.className = 'btn panel side-btn attackbtn';
  btn.innerHTML = `${ICON.rocket}<span class="t">Атака</span>`;
  btn.title = 'Керування атакою: склад, напрямок, цілі';
  hud.actions.prepend(btn);

  const panel = document.createElement('div');
  panel.className = 'attack panel side';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="row head"><b>Керування атакою</b><button class="x" aria-label="Закрити">${ICON.x}</button></div>
    <div class="seg"><button data-mode="auto">Автоматична</button><button data-mode="manual">Ручна</button></div>
    <div class="auto-info"></div>
    <div class="manual">
      <div class="lbl">Хто летить <span class="total"></span></div>
      <div class="roster">${Object.entries(CONFIG.drones).map(([k, d]) => `<div class="unit" data-u="${k}">
        <span class="badge">${d.short}</span><span class="nm">${d.name.replace(/ \(.*\)/, '')}<small>${CLS[d.cls] ?? ''}</small></span>
        <span class="step"><button data-d="-1" aria-label="Менше">−</button><b data-n="${k}"></b><button data-d="1" aria-label="Більше">+</button></span></div>`).join('')}</div>
      <div class="lbl">Звідки заходять</div>
      <div class="dial">${COMPASS.map((c, i) => `<button data-dir="${i * 45}" style="--a:${i * 45}deg">${c}</button>`).join('')}<span class="city">місто</span></div>
      ${CHOICES.map((c, i) => `<div class="lbl">${c.title}${c.hint ? ` <small>${c.hint}</small>` : ''}</div>
        <div class="chips-pick" data-c="${i}">${c.opts.map(([n], j) => `<button data-o="${j}">${n}</button>`).join('')}</div>`).join('')}
      <div class="lbl">Цілі</div>
      <div class="row targets"><span data-t></span>
        <button class="small" data-act="pick">${ICON.target} Позначити на карті</button><button class="small" data-act="clear">Очистити</button></div>
    </div>`;
  hud.root.appendChild(panel);

  const $ = (s) => panel.querySelector(s);
  panel.querySelectorAll('.unit').forEach((row) => {
    const k = row.dataset.u, max = CONFIG.drones[k].max, stepBy = max > 40 ? 2 : 1;
    row.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => {
      plan[k] = Math.max(0, Math.min(max, plan[k] + +b.dataset.d * stepBy));
      refresh();
    }));
  });
  panel.querySelectorAll('[data-dir]').forEach((b) => b.addEventListener('click', () => { plan.direction = +b.dataset.dir; refresh(); }));
  panel.querySelectorAll('[data-c]').forEach((g) => g.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => {
    const c = CHOICES[+g.dataset.c];
    Object.assign(plan, c.set(c.opts[+b.dataset.o][1]));
    refresh();
  })));
  btn.addEventListener('click', () => { const open = panel.hidden; hud.exclusive(panel); panel.hidden = !open; refresh(); });
  $('.x').addEventListener('click', () => { panel.hidden = true; stopPicking(); });
  panel.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { game.setAttackMode(b.dataset.mode); refresh(); }));

  let picking = false;
  function stopPicking() {
    picking = false;
    placement.setTargetPicker(null);
    refresh();
  }
  /** once: the main-screen button marks a single target and switches itself off, so stray taps add nothing. */
  function togglePicking(once = false) {
    if (picking) return stopPicking();
    if (game.state.attackMode !== 'manual') game.setAttackMode('manual'); // marked targets belong to the manual plan
    hud.select(null);
    picking = true;
    placement.setTargetPicker((p) => {
      // a tap on a marked target (its ring is 24 m) takes it off
      const hit = plan.targets.findIndex((t) => Math.hypot(t.x - p.x, t.z - p.z) < 40);
      if (hit >= 0) {
        plan.targets = plan.targets.filter((_, i) => i !== hit);
        scene.remove(markers.splice(hit, 1)[0]);
        if (once) stopPicking(); else refresh();
        return hud.toast(`Ціль видалено · лишилось ${plan.targets.length}`);
      }
      if (plan.targets.length >= MAX_TARGETS) return hud.toast(`Не більше ${MAX_TARGETS} цілей`);
      plan.targets = [...plan.targets, { x: p.x, z: p.z }];
      markers.push(targetMarker(p.x, p.z));
      if (once) { stopPicking(); return hud.toast(`Ціль ${plan.targets.length}/${MAX_TARGETS} позначено. Ще одна — натисни «Цілі» знову`); }
      hud.toast(`Ціль ${plan.targets.length}/${MAX_TARGETS}`);
      refresh();
    });
    hud.toast(once ? 'Торкнися карти, щоб позначити ціль, або на позначену ціль, щоб її видалити' : 'Торкайся карти, щоб позначити цілі; дотик до позначеної — видалити');
    refresh();
  }
  $('[data-act="pick"]').addEventListener('click', () => togglePicking());

  // main-screen shortcut: mark strike targets without opening the planner
  const markBtn = document.createElement('button');
  markBtn.className = 'markbtn btn panel side-btn';
  markBtn.title = 'Позначити цілі на карті';
  markBtn.innerHTML = `${ICON.target}<span class="t">Цілі</span>`;
  markBtn.addEventListener('click', () => togglePicking(true));
  hud.actions.prepend(markBtn);

  $('[data-act="clear"]').addEventListener('click', () => {
    plan.targets = [];
    markers.splice(0).forEach((m) => scene.remove(m));
    refresh();
  });

  function targetMarker(x, z) {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: 0.85, depthWrite: false });
    g.add(new THREE.Mesh(new THREE.RingGeometry(18, 24, 40).rotateX(-Math.PI / 2), m));
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(60, 3).rotateX(-Math.PI / 2), m));
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(3, 60).rotateX(-Math.PI / 2), m));
    g.position.set(x, heightAt(x, z) + 1.5, z);
    g.renderOrder = 6;
    scene.add(g);
    return g;
  }

  function refresh() {
    const manual = game.state.attackMode === 'manual';
    panel.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === game.state.attackMode));
    $('.manual').hidden = !manual;
    $('.auto-info').hidden = manual;
    markers.forEach((m) => { m.visible = manual; });
    let total = 0;
    for (const k of Object.keys(CONFIG.drones)) {
      total += plan[k];
      $(`[data-n="${k}"]`).textContent = plan[k];
      $(`[data-u="${k}"]`).classList.toggle('zero', !plan[k]);
    }
    $('.total').textContent = `· разом ${total}`;
    const dir = Math.round((((plan.direction % 360) + 360) % 360) / 45) % 8 * 45;
    panel.querySelectorAll('[data-dir]').forEach((b) => b.classList.toggle('on', +b.dataset.dir === dir));
    panel.querySelectorAll('[data-c]').forEach((g) => {
      const on = nearest(CHOICES[+g.dataset.c], plan);
      g.querySelectorAll('[data-o]').forEach((b) => b.classList.toggle('on', +b.dataset.o === on));
    });
    $('[data-t]').textContent = plan.targets.length ? `Позначено: ${plan.targets.length}` : 'Будь-які будинки';
    $('[data-act="pick"]').innerHTML = picking ? 'Готово' : `${ICON.target} Позначити на карті`;
    $('[data-act="pick"]').classList.toggle('on', picking);
    const a = CONFIG.autoAttack(game.state.wave + 1);
    $('.auto-info').innerHTML = `Наступна хвиля ${game.state.wave + 1}: ${Object.entries(CONFIG.drones).filter(([k]) => a[k]).map(([k, d]) => `<b>${a[k]}</b> ${d.short}`).join(', ')};
      висота ${a.altitude} м, захід з ${compass(a.direction)}. З кожною хвилею ворог сильніший і хитріший
      (mesh ${Math.round(a.meshShare * 100)}%, CRPA ${Math.round(a.crpaShare * 100)}%, транзит ${Math.round(a.transitShare * 100)}%).`;
    btn.classList.toggle('on', !panel.hidden);
    markBtn.classList.toggle('on', picking);
  }
  game.onChange((s, ev) => { if (ev === 'waveStart' || ev?.type === 'waveEnd') refresh(); });
  refresh();

  return {
    /** Plan for the next wave, or undefined for an automatic one. */
    plan: () => (game.state.attackMode === 'manual' ? { ...plan, targets: [...plan.targets] } : undefined),
  };
}
