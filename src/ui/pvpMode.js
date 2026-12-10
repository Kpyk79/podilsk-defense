// PvP (test): one player defends the town, the other sends the waves, each on their own device.
// The defender's page runs the battle; 4 times a second it sends the attacker what flies, what blew up and
// what got damaged. The attacker never sees the AD: their page has none, only the attackers and the ruins.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { planCost, roundBudget } from '../game/pvp.js';
import { joinRoom, cleanCode } from '../net/room.js';
import { enemyModel, screenMarker } from '../render/models.js';
import { MARKER } from '../game/drones.js';

const KINDS = Object.keys(CONFIG.drones);
const R = CONFIG.pvp.rounds;
const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

export function createPvp({ game, hud, effects, city, scene }) {
  let room = null, role = null, code = '', peer = false, ready = false, over = false, flying = false, timer = 0, raf = 0;
  const startWave = game.startWave; // the real one; in PvP the buttons go through the rules below
  const bar = document.createElement('div');
  bar.className = 'pvpbar panel';
  bar.hidden = true;
  (hud.root.querySelector('.msgs') ?? hud.root).appendChild(bar); // top of the messages column (CSS order): nothing lands on it
  const readyBtn = document.createElement('button');
  readyBtn.className = 'btn panel primary pvpready';
  readyBtn.hidden = true;
  hud.actions.appendChild(readyBtn);

  const roleName = (r) => (r === 'defense' ? 'оборона' : 'атака');
  function paint(note = '') {
    const s = game.state, round = Math.min(R, s.wave + (s.waveActive || flying ? 0 : 1));
    const them = !peer ? 'чекаємо суперника…' : s.waveActive || flying ? `хвиля триває · у повітрі ${s.enemies}` : role === 'attack' ? (ready ? 'оборона готова' : 'оборона готується') : ready ? 'ти готовий' : 'атака чекає на тебе';
    bar.innerHTML = `<b>PvP</b> · кімната <b class="code">${code}</b>${peer ? '' : ' <button class="small share">Поділитись</button>'} · ти: ${roleName(role ?? '—')} · раунд ${round}/${R}<br><small>${note || them}${role === 'attack' ? ` · бюджет атаки ${fmt(s.money)}` : ''}</small>`;
    readyBtn.textContent = ready ? 'Чекаємо атаку…' : 'Готовий до хвилі';
    readyBtn.disabled = ready || s.waveActive || !peer || over;
  }

  // --- attacker: ghosts of what flies over the defender's town -------------------------------------------------
  // each ghost is shaped like a drone of drones.js, so the target table and the follow camera work on it
  const ghosts = new Map(), airborne = [];
  const ownDrones = game.drones;
  function showDrones(list) {
    const seen = new Set();
    for (const [id, k, x, y, z, qx, qy, qz, qw, state, hp, dist, transit, label] of list) {
      seen.add(id);
      let g = ghosts.get(id);
      if (!g) {
        const kind = KINDS[k], spec = CONFIG.drones[kind], obj = enemyModel(kind);
        obj.add(screenMarker(...MARKER[spec.cls]));
        obj.position.set(x, y, z);
        scene.add(obj);
        g = { id, kind, spec, obj, pos: obj.position, speed: spec.speed, dir: new THREE.Vector3(0, 0, -1), navState: '—', link: '—',
          to: new THREE.Vector3(), q: new THREE.Quaternion() };
        ghosts.set(id, g);
      }
      g.to.set(x, y, z);
      g.q.set(qx, qy, qz, qw);
      Object.assign(g, { state, hp, transit: !!transit, targetLabel: label, distToTarget: dist < 0 ? null : dist, eta: dist < 0 ? null : dist / g.speed });
      g.dir.set(0, 0, -1).applyQuaternion(g.q); // models face -z
    }
    for (const [id, g] of ghosts) if (!seen.has(id)) { scene.remove(g.obj); g.removed = true; ghosts.delete(id); }
    airborne.length = 0;
    airborne.push(...ghosts.values());
  }
  let last = performance.now();
  function glide(now) { // smooth the 4 Hz updates
    const k = 1 - Math.exp(-Math.min(0.1, (now - last) / 1000) * 8);
    last = now;
    for (const g of ghosts.values()) { g.obj.position.lerp(g.to, k); g.obj.quaternion.slerp(g.q, k); }
    raf = requestAnimationFrame(glide);
  }

  // --- defender: what to tell the attacker ---------------------------------------------------------------------
  const sent = new Float32Array(city.buildings.length);
  let booms = [];
  const explosion = effects.explosion;
  effects.explosion = (pos, power, ...rest) => { if (role === 'defense') booms.push([r1(pos.x), r1(pos.y), r1(pos.z), r2(power ?? 1)]); return explosion(pos, power, ...rest); };
  function snapshot() {
    const s = game.state, dmg = [];
    city.buildings.forEach((b, i) => { if (Math.abs(b.damage - sent[i]) > 0.01) { sent[i] = b.damage; dmg.push([i, r2(b.damage)]); } });
    const d = game.drones.map((o) => [o.id, KINDS.indexOf(o.kind), r1(o.obj.position.x), r1(o.obj.position.y), r1(o.obj.position.z), ...o.obj.quaternion.toArray().map(r2),
      o.state, Math.max(0, o.hp), o.distToTarget != null ? Math.round(o.distToTarget) : -1, o.transit ? 1 : 0, o.targetLabel]);
    const msg = { d, b: dmg, x: booms, s: { wave: s.wave, kills: s.kills, enemies: s.enemies, killed: s.killed, injured: s.injured, popLost: s.popLost } };
    booms = [];
    return msg;
  }

  function finish(winner) {
    if (over) return;
    over = true;
    clearInterval(timer);
    const won = winner === role;
    const m = document.createElement('div');
    m.className = 'modal-bg';
    m.innerHTML = `<div class="modal panel"><h2>${won ? 'Перемога!' : 'Поразка'}</h2><p>${winner === 'defense' ? `Місто вистояло всі ${R} раунди.` : `Зруйновано ${CONFIG.pvp.losePercent}% міста.`}</p><button class="btn primary">У меню</button></div>`;
    m.querySelector('button').addEventListener('click', () => { m.remove(); hud.toMenu?.(true); });
    document.body.appendChild(m);
    paint(won ? 'Ти переміг' : 'Ти програв');
  }

  function on(event, p) {
    const s = game.state;
    if (event === 'hello') {
      peer = true;
      if (!role && p.role) setup(p.role === 'defense' ? 'attack' : 'defense');
      if (role && !p.reply) room.send('hello', { role, reply: true });
      hud.toast('Суперник на зв’язку');
    }
    if (event === 'bye') { peer = false; hud.toast('Суперник вийшов'); }
    if (role === 'defense') {
      if (event === 'wave') {
        const err = s.waveActive || over ? 'Хвиля вже триває' : !ready ? 'Оборона ще не готова' : startWave(p.plan);
        if (err) room.send('refused', { err, cost: planCost(p.plan) });
        else { ready = false; hud.toast('Атака почалась!'); }
      }
    } else if (role === 'attack') {
      if (event === 'ready') { ready = true; hud.toast('Оборона готова: можна запускати хвилю'); }
      if (event === 'refused') { game.mirror({ money: s.money + (p.cost || 0) }); hud.toast(`Хвилю не прийнято: ${p.err}`); }
      if (event === 'tick' || event === 'end') {
        flying = event === 'tick';
        showDrones(p.d ?? []);
        for (const [x, y, z, power] of p.x ?? []) explosion(new THREE.Vector3(x, y, z), power, y < 30);
        for (const [i, dmg] of p.b ?? []) if (city.buildings[i]) game.syncBuilding(city.buildings[i], dmg);
        game.mirror({ ...p.s });
      }
      if (event === 'end') {
        showDrones([]);
        if (p.s.wave < R) { game.mirror({ money: s.money + roundBudget(p.s.wave + 1) }); hud.toast(`Відбій у місті. Бюджет атаки +${fmt(roundBudget(p.s.wave + 1))}`); }
      }
    }
    if (event === 'over') finish(p.winner);
    paint();
  }

  function setup(r) {
    role = r;
    document.body.classList.add('pvp', r === 'defense' ? 'pvp-def' : 'pvp-att');
    game.startPvp(r === 'attack' ? roundBudget(1) : undefined);
    readyBtn.hidden = r !== 'defense';
    if (r === 'defense') {
      game.startWave = () => 'Хвилю запускає суперник. Розстав ППО і натисни «Готовий»';
      timer = setInterval(() => { if (game.state.waveActive) room.send('tick', snapshot()); }, 250);
    } else {
      game.startWave = (plan) => {
        if (over) return 'Гру закінчено';
        if (!peer) return 'Суперник ще не приєднався';
        if (flying) return 'Хвиля ще триває';
        if (!ready) return 'Оборона ще готується';
        if (!plan) return 'Склади хвилю в панелі «Атака» (ручний режим)';
        const cost = planCost(plan);
        if (!cost) return 'Немає жодного засобу атаки';
        if (cost > game.state.money) return `Не вистачає бюджету: хвиля коштує ${fmt(cost)}, є ${fmt(game.state.money)}`;
        room.send('wave', { plan });
        ready = false;
        game.mirror({ money: game.state.money - cost });
        hud.toast(`Хвилю запущено (−${fmt(cost)})`);
        return null;
      };
      raf = requestAnimationFrame(glide);
      game.drones = airborne; // the target table and the follow camera list the attacker's own attackers
    }
    hud.toast(`Ти граєш за ${r === 'defense' ? 'оборону' : 'атаку'}`);
    paint();
  }

  // the room code and a link that joins it at once: the share sheet on phones, the clipboard elsewhere
  bar.addEventListener('click', async (e) => {
    if (!e.target.closest('.share')) return;
    const url = `${location.origin}${location.pathname}?pvp=${code}`;
    const text = `Зіграймо PvP у «Небо над Подільськом»! Код кімнати: ${code}`;
    try {
      if (navigator.share) return await navigator.share({ title: 'Небо над Подільськом · PvP', text, url });
      await navigator.clipboard.writeText(`${text}\n${url}`);
      hud.toast('Код і посилання скопійовано');
    } catch (err) {
      if (err?.name !== 'AbortError') hud.toast(`Код кімнати: ${code}`, 6000); // no clipboard: show it to copy by hand
    }
  });
  readyBtn.addEventListener('click', () => { ready = true; room.send('ready'); paint(); });
  game.onChange((s, ev) => {
    if (!role) return;
    if (role === 'defense' && ev?.type === 'waveEnd') {
      room.send('end', snapshot());
      if (s.wave >= R && !s.gameOver) { room.send('over', { winner: 'defense' }); finish('defense'); }
    }
    if (role === 'defense' && s.gameOver && !over) { room.send('tick', snapshot()); room.send('over', { winner: 'attack' }); finish('attack'); }
    if (ev === 'reset') leave();
    else paint();
  });

  function leave() {
    if (!room && !role) return;
    room?.send('bye');
    room?.close();
    clearInterval(timer);
    cancelAnimationFrame(raf);
    showDrones([]);
    game.startWave = startWave;
    game.drones = ownDrones;
    document.body.classList.remove('pvp', 'pvp-def', 'pvp-att');
    bar.hidden = readyBtn.hidden = true;
    room = role = null; peer = ready = over = flying = false;
  }

  /** host: this page made the room and picked `myRole`; a joiner learns its role from the host's hello. */
  async function start({ code: c, role: myRole = null }) {
    code = c;
    bar.hidden = false;
    paint('підключення…');
    room = joinRoom(code, on, { onClose: () => { hud.toast('Зв’язок із сервером втрачено'); paint('немає зв’язку'); } });
    try { await room.ready; } catch (err) { hud.toast(err.message); paint('немає зв’язку'); return; }
    if (myRole) setup(myRole);
    room.send('hello', { role: myRole });
    paint();
  }
  /** A shared link (?pvp=CODE) joins that room straight away; returns whether it did. */
  function joinFromLink() {
    const c = cleanCode(new URLSearchParams(location.search).get('pvp'));
    if (c.length !== 5) return false;
    history.replaceState(null, '', location.pathname); // a reload should not join again
    start({ code: c });
    return true;
  }
  return { start, joinFromLink };
}
