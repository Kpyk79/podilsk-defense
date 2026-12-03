// Attack planner: automatic waves, or a manual plan (counts, altitude, approach, spread,
// launch interval, mesh/CRPA share, strike points picked on the map).
import { heightAt } from '../world/height.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';

const COMPASS = ['Пн', 'Пн-Сх', 'Сх', 'Пд-Сх', 'Пд', 'Пд-Зх', 'Зх', 'Пн-Зх'];
export const compass = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

const FIELDS = [
  { k: 'shahed', label: 'Шахеди', min: 0, max: 80, step: 1, fmt: (v) => v },
  { k: 'missile', label: 'Крилаті ракети', min: 0, max: 30, step: 1, fmt: (v) => v },
  { k: 'altitude', label: 'Висота польоту', min: 30, max: 2000, step: 10, fmt: (v) => `${v} м` },
  { k: 'direction', label: 'Напрямок заходу', min: 0, max: 355, step: 5, fmt: (v) => `${v}° (${compass(v)})` },
  { k: 'spread', label: 'Розкид напрямку', min: 0, max: 180, step: 5, fmt: (v) => `±${v / 2}°` },
  { k: 'interval', label: 'Інтервал пусків', min: 0.2, max: 10, step: 0.1, fmt: (v) => `${(+v).toFixed(1)} с` },
  { k: 'meshShare', label: 'З mesh-модемом', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: 'transitShare', label: 'Транзитом (1,5–5 км)', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: 'crpaShare', label: 'З антиглушінням CRPA', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
];
const MAX_TARGETS = 8;

export function createAttackPanel({ game, hud, scene, placement }) {
  const plan = { shahed: 12, missile: 2, altitude: 140, direction: 90, spread: 40, interval: 1.5, meshShare: 0.2, crpaShare: 0.1, transitShare: 0.15, targets: [] };
  const markers = [];

  const btn = document.createElement('button');
  btn.className = 'btn panel side-btn';
  btn.textContent = 'Атака ⚙';
  hud.actions.prepend(btn);

  const panel = document.createElement('div');
  panel.className = 'attack panel side';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="row head"><b>Керування атакою</b><button class="x" aria-label="Закрити">✕</button></div>
    <div class="seg"><button data-mode="auto">Автоматична</button><button data-mode="manual">Ручна</button></div>
    <div class="auto-info"></div>
    <div class="manual">
      ${FIELDS.map((f) => `<label class="field"><span>${f.label} <output data-o="${f.k}"></output></span>
        <input type="range" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}"></label>`).join('')}
      <div class="row targets"><span>Цілі: <b data-t></b></span>
        <button class="small" data-act="pick">Обрати на карті</button><button class="small" data-act="clear">Очистити</button></div>
    </div>`;
  hud.root.appendChild(panel);

  const $ = (s) => panel.querySelector(s);
  for (const f of FIELDS) {
    const input = $(`input[data-k="${f.k}"]`);
    input.value = plan[f.k];
    input.addEventListener('input', () => { plan[f.k] = +input.value; refresh(); });
  }
  btn.addEventListener('click', () => { const open = panel.hidden; hud.exclusive(panel); panel.hidden = !open; refresh(); });
  $('.x').addEventListener('click', () => { panel.hidden = true; stopPicking(); });
  panel.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { game.setAttackMode(b.dataset.mode); refresh(); }));

  let picking = false;
  function stopPicking() {
    picking = false;
    placement.setTargetPicker(null);
    refresh();
  }
  function togglePicking() {
    if (picking) return stopPicking();
    if (game.state.attackMode !== 'manual') game.setAttackMode('manual'); // marked targets belong to the manual plan
    hud.select(null);
    picking = true;
    placement.setTargetPicker((p) => {
      if (plan.targets.length >= MAX_TARGETS) return hud.toast(`Не більше ${MAX_TARGETS} цілей`);
      plan.targets = [...plan.targets, { x: p.x, z: p.z }];
      markers.push(targetMarker(p.x, p.z));
      hud.toast(`Ціль ${plan.targets.length}/${MAX_TARGETS}`);
      refresh();
    });
    hud.toast('Торкайся карти, щоб позначити цілі');
    refresh();
  }
  $('[data-act="pick"]').addEventListener('click', togglePicking);

  // main-screen shortcut: mark strike targets without opening the planner
  const markBtn = document.createElement('button');
  markBtn.className = 'btn panel side-btn';
  markBtn.title = 'Позначити цілі на карті';
  markBtn.innerHTML = '🎯<span class="t"> Цілі</span>';
  markBtn.addEventListener('click', togglePicking);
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
    for (const f of FIELDS) $(`[data-o="${f.k}"]`).textContent = f.fmt(plan[f.k]);
    $('[data-t]').textContent = plan.targets.length ? plan.targets.length : 'випадкові будинки';
    $('[data-act="pick"]').textContent = picking ? 'Готово' : 'Обрати на карті';
    $('[data-act="pick"]').classList.toggle('on', picking);
    const a = CONFIG.autoAttack(game.state.wave + 1);
    $('.auto-info').innerHTML = `Наступна хвиля ${game.state.wave + 1}: <b>${a.shahed}</b> шахедів, <b>${a.missile}</b> ракет,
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
