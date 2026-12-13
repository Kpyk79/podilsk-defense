// PvP (test): one player defends the town, the other sends the waves, each on their own device.
// The defender's page runs the battle; 10 times a second it sends the attacker what flies, what blew up and
// what got damaged. The attacker never sees the AD: their page has none, only the attackers and the ruins.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { planCost, roundBudget, budgetDue } from '../game/pvp.js';
import { joinRoom, cleanCode } from '../net/room.js';
import { enemyModel, screenMarker } from '../render/models.js';
import { MARKER } from '../game/drones.js';
import { ICON } from './icons.js';
import { showRoundResult } from './roundResult.js';

const KINDS = Object.keys(CONFIG.drones);
const R = CONFIG.pvp.rounds;
const TICK = 100; // ms between the defender's updates of the sky
const PEER_TIMEOUT = 14000; // ms of silence after which the other side counts as gone (it pings every 4 s)
const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

export function createPvp({ game, hud, effects, city, scene, arsenal }) {
  let room = null, role = null, code = '', peer = false, ready = false, over = false, flying = false, timer = 0, raf = 0;
  let shown = '', folded = false; // folded: the status line shrinks to the round
  let tally = { kills: 0, buildingsHit: 0, killed: 0, injured: 0 }; // totals at the end of the previous round
  let up = false, met = false, rejoined = false, verdict = '', lastSeen = 0, beat = 0, pending = 0, pendingPlan = null, granted = 0; // link, handshake of a launched wave, budget paid so far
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
    const them = !up ? 'немає зв’язку, відновлюємо…' : !peer ? (met ? 'суперник поза зв’язком…' : 'чекаємо суперника…') : pending ? 'запуск хвилі…' : s.waveActive || flying ? `хвиля ${s.wave} триває · у повітрі ${s.enemies}` : role === 'attack' ? (ready ? 'оборона готова' : 'оборона готується') : ready ? 'ти готовий' : 'атака чекає на тебе';
    const fold = `<button class="fold" aria-label="${folded ? 'Розгорнути' : 'Згорнути'}">${ICON.up}</button>`;
    const html = folded ? `<b>PvP</b> · раунд ${round}/${R}${role === 'attack' ? ` · ${fmt(s.money)} ₴` : ''}${fold}` : `${fold}<b>PvP</b> · кімната <b class="code">${code}</b>${peer ? '' : ' <button class="small share">Поділитись</button>'} · ти: ${roleName(role ?? '—')} · раунд ${round}/${R}<br><small>${note || them}${role === 'attack' ? ` · бюджет атаки ${fmt(s.money)}` : ''}${role === 'attack' && peer && buffer > 500 ? ` · повільний зв’язок, затримка ${(buffer / 1000).toFixed(1)} с` : ''}</small>`;
    if (html !== shown) bar.innerHTML = shown = html; // the line is repainted on every message: touch the page only when it changed
    readyBtn.textContent = ready ? 'Чекаємо атаку…' : 'Готовий до хвилі';
    readyBtn.disabled = ready || s.waveActive || !peer || !up || over;
  }

  // --- attacker: ghosts of what flies over the defender's town -------------------------------------------------
  // each ghost is shaped like a drone of drones.js, so the target table and the follow camera work on it
  const ghosts = new Map(), airborne = [];
  const ownDrones = game.drones;
  const tmp = new THREE.Vector3();
  // The updates come every TICK ms but not evenly, so ghosts are drawn a little in the past, between two updates
  // stamped with the defender's clock: they glide instead of lurching at each update.
  // The buffer follows the line: the slower and more uneven the updates arrive, the further behind the ghosts are drawn.
  let offset = null; // local clock minus the defender's clock; the smallest seen is the quickest message
  let buffer = 2 * TICK, want = 2 * TICK; // ms behind the defender: now, and what the last seconds of updates ask for
  const lateness = []; // how much later than the quickest one each recent update came
  function clock(n) {
    const d = performance.now() - n;
    offset = offset == null ? d : Math.min(d, offset + 0.5);
    lateness.push(d - offset);
    if (lateness.length > 100) lateness.shift();
    const sorted = [...lateness].sort((a, b) => a - b);
    want = Math.min(1500, Math.max(2 * TICK, sorted[Math.floor(sorted.length * 0.95)] + 1.5 * TICK));
  }
  function showDrones(list, n = 0) {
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
          q: new THREE.Quaternion(), snaps: [] };
        ghosts.set(id, g);
      }
      g.snaps.push({ n, p: new THREE.Vector3(x, y, z) });
      while (g.snaps.length > 2 && n - g.snaps[0].n > 3000) g.snaps.shift(); // history to draw from, as long as the buffer may get
      g.q.set(qx, qy, qz, qw);
      Object.assign(g, { state, hp, transit: !!transit, targetLabel: label, distToTarget: dist < 0 ? null : dist, eta: dist < 0 ? null : dist / g.speed });
      g.dir.set(0, 0, -1).applyQuaternion(g.q); // models face -z
    }
    for (const [id, g] of ghosts) if (!seen.has(id)) { scene.remove(g.obj); g.removed = true; ghosts.delete(id); }
    airborne.length = 0;
    airborne.push(...ghosts.values());
  }
  let last = performance.now();
  function glide(now) {
    const k = 1 - Math.exp(-Math.min(0.1, (now - last) / 1000) * 12), rt = now - (offset ?? 0) - buffer; // rt: the defender's clock to draw
    const dt = Math.min(100, now - last);
    buffer += Math.max(-0.1 * dt, Math.min(0.3 * dt, want - buffer)); // widens when the line gets worse, narrows slowly: the ghosts only slow down or speed up a little meanwhile
    last = now;
    for (const g of ghosts.values()) {
      const s = g.snaps, m = s.length, j = s.findIndex((e) => e.n >= rt);
      if (m === 1 || j === 0) g.obj.position.copy(s[0].p);
      else if (j < 0) { // the updates ran dry: carry on at the last speed, for a second at most
        const a = s[m - 2], b = s[m - 1];
        tmp.copy(b.p).sub(a.p).multiplyScalar(Math.min(rt - b.n, 1000) / (b.n - a.n || 1));
        g.obj.position.copy(b.p).add(tmp);
      } else g.obj.position.lerpVectors(s[j - 1].p, s[j].p, (rt - s[j - 1].n) / (s[j].n - s[j - 1].n || 1));
      g.obj.quaternion.slerp(g.q, k);
    }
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
    const msg = { d, b: dmg, x: booms, s: { wave: s.wave, kills: s.kills, enemies: s.enemies, killed: s.killed, injured: s.injured, popLost: s.popLost, buildingsHit: s.buildingsHit },
      r: ready ? 1 : 0, a: s.waveActive ? 1 : 0, n: Math.round(performance.now()) };
    booms = [];
    return msg;
  }

  /** The round's results over the whole screen; the last round gets the verdict instead. */
  function roundDone(s, foot) {
    const d = Object.fromEntries(Object.keys(tally).map((k) => [k, Math.max(0, (s[k] ?? 0) - tally[k])]));
    tally = Object.fromEntries(Object.keys(tally).map((k) => [k, s[k] ?? 0]));
    if (over || s.gameOver || s.wave >= R) return;
    const def = role === 'defense', held = d.buildingsHit <= d.kills; // more shot down than got through
    showRoundResult({
      sub: `Раунд ${s.wave} з ${R}`,
      title: def ? (held ? 'Місто вистояло' : 'Місто постраждало') : held ? 'Оборона відбилась' : 'Удар вдався',
      tone: held === def ? 'good' : 'bad',
      rows: [['Збито', d.kills], ['Влучань у будинки', d.buildingsHit], ['Загиблих', d.killed], ['Поранених', d.injured], ['Місто ціле', Math.max(0, 100 - (s.popLost / s.popTotal) * 100), '%']],
      foot,
    });
  }

  function finish(winner) {
    if (over) return;
    over = true;
    verdict = winner;
    clearInterval(timer);
    const won = winner === role;
    const m = document.createElement('div');
    m.className = 'modal-bg';
    m.innerHTML = `<div class="modal panel"><h2>${won ? 'Перемога!' : 'Поразка'}</h2><p>${winner === 'defense' ? `Місто вистояло всі ${R} раунди.` : `Зруйновано ${CONFIG.pvp.losePercent}% міста.`}</p><button class="btn primary">У меню</button></div>`;
    m.querySelector('button').addEventListener('click', () => { m.remove(); hud.toMenu?.(true); });
    document.body.appendChild(m);
    paint(won ? 'Ти переміг' : 'Ти програв');
  }

  // --- the link: who is here, what round it is, whether the defence is ready --------------------------------------
  // the defender states these in every tick/end/sync/ping, so a lost message heals itself on the next one
  const settle = () => { clearTimeout(pending); pending = 0; };
  const giveBack = () => { if (pendingPlan) arsenal.refund(pendingPlan); pendingPlan = null; }; // once, whether 'refused' or the timeout comes first
  function setReady(v) { if (v && !ready && !pending) hud.toast('Оборона готова: можна запускати хвилю'); ready = v; }
  const mirror = (patch) => { if (Object.keys(patch).some((k) => game.state[k] !== patch[k])) game.mirror(patch); }; // every mirror wakes the whole HUD: skip it when nothing changed
  function follow({ w, r, a }, sameState = false) { // attacker: the defender's word on the round, its readiness and whether a wave is in the air
    flying = !!a;
    if (a) { settle(); ready = false; } else if (!pending) setReady(!!r);
    if (!sameState) mirror({ wave: w });
    const due = budgetDue(granted, a ? w - 1 : w); // the budget of finished waves, each paid once even if "wave over" was lost
    granted = due.granted;
    if (due.add) { game.mirror({ money: game.state.money + due.add }); hud.toast(`Відбій у місті. Бюджет атаки +${fmt(due.add)}`); }
  }
  function resync() { // defender: the other side (re)joined, tell it everything it may have missed
    sent.fill(0);
    room.send('sync', snapshot());
    if (over) room.send('over', { winner: verdict });
  }
  function heartbeat() {
    if (!room) return;
    if (peer && Date.now() - lastSeen > PEER_TIMEOUT) { peer = false; hud.toast('Суперник втратив зв’язок'); paint(); }
    room.send('ping', role === 'defense' ? { w: game.state.wave, r: ready ? 1 : 0, a: game.state.waveActive ? 1 : 0 } : {});
  }
  function onJoin() {
    up = true;
    if (rejoined) { hud.toast('Зв’язок відновлено'); room.send('hello', { role }); }
    rejoined = true;
    paint();
  }
  function onDrop() { up = false; hud.toast('Зв’язок із сервером втрачено, відновлюємо…'); paint(); }

  function on(event, p) {
    const s = game.state;
    lastSeen = Date.now();
    if (event === 'bye') { peer = false; hud.toast('Суперник вийшов'); }
    else if (event === 'hello') {
      const known = peer; // a hello from a peer we already knew is a re-join
      peer = met = true;
      if (!role && p.role) setup(p.role === 'defense' ? 'attack' : 'defense');
      if (role && !p.reply) room.send('hello', { role, reply: true });
      if (role === 'defense') resync();
      if (!known) hud.toast('Суперник на зв’язку');
    } else if (!peer) { // any sign of life: the other side is back
      peer = met = true;
      hud.toast('Суперник знову на зв’язку');
      if (role === 'defense') resync();
    }
    if (role === 'defense') {
      if (event === 'wave') {
        const err = s.waveActive || over ? 'Хвиля вже триває' : !ready ? 'Оборона ще не готова' : startWave({ ...p.plan, transitShare: 0 }); // no transit in PvP: everything that flies attacks
        if (err) room.send('refused', { err, cost: planCost(p.plan) });
        else { ready = false; room.send('go', { w: game.state.wave }); hud.toast(`Атака почалась! Хвиля ${game.state.wave}/${R}`); }
      }
    } else if (role === 'attack') {
      if (event === 'ready') setReady(true);
      if (event === 'refused') { settle(); giveBack(); hud.toast(`Хвилю не прийнято: ${p.err}. Дрони повернулись в арсенал`); }
      if (event === 'go') pendingPlan = null;
      if (event === 'go') follow({ w: p.w, r: 0, a: 1 });
      if (event === 'ping') follow(p);
      if (event === 'end') setTimeout(() => roundDone(game.state, `Бюджет атаки на наступний раунд: ${fmt(game.state.money)} ₴`)); // after the update below mirrors the totals
      if (event === 'tick' || event === 'end' || event === 'sync') {
        const n = p.n ?? performance.now(); // the defender's clock (an older page sends none)
        clock(n);
        showDrones(p.d ?? [], n);
        for (const [x, y, z, power] of p.x ?? []) explosion(new THREE.Vector3(x, y, z), power, y < 30);
        for (const [i, dmg] of p.b ?? []) if (city.buildings[i]) game.syncBuilding(city.buildings[i], dmg);
        mirror(p.s);
        follow({ w: p.s.wave, r: p.r, a: p.a }, true);
      }
    }
    if (event === 'over') finish(p.winner);
    paint();
  }

  function setup(r) {
    role = r;
    document.body.classList.add('pvp', r === 'defense' ? 'pvp-def' : 'pvp-att');
    game.startPvp(r === 'attack' ? roundBudget(1) : CONFIG.pvp.defenseStart);
    readyBtn.hidden = r !== 'defense';
    if (r === 'defense') {
      game.startWave = () => 'Хвилю запускає суперник. Розстав ППО і натисни «Готовий»';
      timer = setInterval(() => { if (game.state.waveActive) room.send('tick', snapshot()); }, TICK);
    } else {
      game.startWave = (panelPlan) => {
        if (over) return 'Гру закінчено';
        if (!peer) return 'Суперник ще не приєднався';
        if (!up) return 'Немає зв’язку із сервером';
        if (pending) return 'Хвиля вже запускається';
        if (flying) return 'Хвиля ще триває';
        if (!ready) return 'Оборона ще готується';
        const plan = { ...panelPlan, ...arsenal.plan() }; // drones were paid for in the shop; the marked targets come from the planner
        if (!planCost(plan)) return 'Обери в «Арсеналі», скільки дронів полетить';
        if (!room.send('wave', { plan })) return 'Немає зв’язку із сервером';
        ready = false; pendingPlan = plan;
        // the defender answers with 'go' (or 'refused'); no answer in 10 s and the drones come back
        pending = setTimeout(() => { pending = 0; giveBack(); hud.toast('Суперник не відповів: хвилю скасовано, дрони в арсеналі'); paint(); }, 10000);
        arsenal.spend(plan); // after `pending`, so the status line shows the launch
        hud.toast('Хвилю запущено');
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
    if (e.target.closest('.fold')) { folded = !folded; bar.classList.toggle('folded', folded); return paint(); }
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
  addEventListener('pagehide', () => room?.send('bye'));
  game.onChange((s, ev) => {
    if (!role) return;
    if (role === 'defense' && ev?.type === 'waveEnd') {
      room.send('end', snapshot());
      roundDone(s, `Нагорода за раунд: +${fmt(ev.reward)} ₴`);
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
    clearInterval(beat);
    settle();
    cancelAnimationFrame(raf);
    showDrones([]);
    game.startWave = startWave;
    game.drones = ownDrones;
    document.body.classList.remove('pvp', 'pvp-def', 'pvp-att');
    bar.hidden = readyBtn.hidden = true;
    room = role = null; peer = met = up = rejoined = ready = over = flying = false;
    granted = 0; verdict = ''; pendingPlan = null; tally = { kills: 0, buildingsHit: 0, killed: 0, injured: 0 };
    offset = null; lateness.length = 0; buffer = want = 2 * TICK;
  }

  /** host: this page made the room and picked `myRole`; a joiner learns its role from the host's hello. */
  async function start({ code: c, role: myRole = null }) {
    code = c;
    bar.hidden = false;
    paint('підключення…');
    room = joinRoom(code, on, { onJoin, onDrop });
    try { await room.ready; } catch (err) { room.close(); room = null; hud.toast(err.message); paint('немає зв’язку'); return; }
    if (myRole) setup(myRole);
    lastSeen = Date.now();
    beat = setInterval(heartbeat, 4000);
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
