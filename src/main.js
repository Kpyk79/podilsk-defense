import * as THREE from 'three';
import { isInstalledApp, showInstallPage } from './ui/installGate.js';
import { createRenderer } from './render/setup.js';
import { createEffects } from './render/effects.js';
import { buildBuildings } from './city/buildings.js';
import { buildTerrain } from './city/terrain.js';
import { buildTrees } from './city/trees.js';
import { buildYards } from './city/yardModels.js';
import { buildParks } from './city/parks.js';
import { withStationSquare, buildStationSquare } from './city/stationSquare.js';
import { isCathedral, buildCathedral } from './city/cathedral.js';
import { isChurch, buildChurch } from './city/church.js';
import { isHall, buildHall } from './city/hall.js';
import { shevchenkoGreens, buildShevchenko } from './city/shevchenko.js';
import { buildPlatforms } from './city/platforms.js';
import { buildBillboards } from './city/billboards.js';
import { buildPlaceSigns } from './city/placeSigns.js';
import { isFireStation, buildFireStation } from './city/fireStation.js';
import { buildStadiums, completeTracks } from './city/stadiums.js';
import { buildBeaches } from './city/beaches.js';
import { buildNewYear } from './city/newYear.js';
import { buildBusStops } from './city/busStops.js';
import { createGame } from './game/game.js';
import { createHud } from './ui/hud.js';
import { createPlacement } from './ui/placement.js';
import { createAudio } from './audio/sound.js';
import { createAttackPanel } from './ui/attackPanel.js';
import { createSaveGame } from './ui/saveGame.js';
import { createMainMenu } from './ui/mainMenu.js';
import { ICON } from './ui/icons.js';
import { createPvp } from './ui/pvpMode.js';
import { liteMaterials } from './render/liteMaterials.js';
import { SEARCH_BEAM } from './render/adModels.js';
import { createFollow } from './ui/follow.js';
import { createCompassRose } from './ui/compassRose.js';
import { createFavorites } from './ui/favorites.js';
import { createMyDefense } from './ui/myDefense.js';
import { createArsenal } from './ui/arsenal.js';
import { createCompassLabels } from './render/compassLabels.js';
import { createTutorial } from './ui/tutorial.js';
import { createAlertMap } from './ui/alertMap.js';
import { createAchievements } from './game/achievements.js';
import { mergeByMaterial } from './render/mergeStatic.js';
import { createAchievementPop } from './ui/achievementPop.js';
import { createEnvPanel } from './ui/envPanel.js';
import { createTargetTable } from './ui/targetTable.js';
import { createFpvPilot } from './ui/fpvPilot.js';
import { buildRoadGraph, ROAD_KINDS } from './city/roads.js';
import { createTraffic } from './city/traffic.js';
import { createBuses } from './city/buses.js';
import { createTrains } from './city/trains.js';
import { createStreetLights } from './city/streetLights.js';
import { createEmergency } from './game/emergency.js';
import { createEnvironment } from './world/environment.js';
import { setHeightGrid, setSurfaceGrid } from './world/height.js';
import { setBridges, footbridgeRoads } from './world/bridges.js';
import { QUALITY } from './quality.js';
import { clearRoads } from './city/roadClear.js';
import { createPois, GATHER } from './game/poi.js';
import { createMapLabels } from './city/mapLabels.js';
import { createStreaming } from './render/streaming.js';
import { createMapEditor } from './ui/mapEditor.js';

const bar = document.getElementById('loading-bar');
const label = document.getElementById('loading-text');
const step = async (pct, text) => {
  bar.style.width = `${pct}%`;
  label.textContent = text;
  // let the browser paint progress; a timeout (not rAF) so loading continues in a background tab
  await new Promise((r) => setTimeout(r, 30));
};

async function loadCity() {
  const res = await fetch(`${import.meta.env.BASE_URL}city.json?v=${__BUILD_ID__}`);
  if (!res.ok) throw new Error(`city.json: HTTP ${res.status}`);
  return res.json();
}

/** Relief grid (public/heights.json, made by tools/heights.mjs). The game still runs flat without it. */
async function loadHeights() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}heights.json?v=${__BUILD_ID__}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const g = await res.json();
    const bytes = Uint8Array.from(atob(g.dm), (c) => c.charCodeAt(0));
    const dm = new Int16Array(bytes.buffer);
    if (dm.length !== g.nx * g.nz) throw new Error('bad grid size');
    setHeightGrid({ ...g, h: Float32Array.from(dm, (v) => v / 10) });
    setSurfaceGrid(QUALITY.terrainStep);
  } catch (err) {
    console.warn('No relief data, using flat ground:', err.message);
  }
}

async function start() {
  document.body.classList.toggle('lite', QUALITY.lite); // no frosted glass on weak devices
  await step(5, 'Завантаження карти…');
  const [raw] = await Promise.all([loadCity(), loadHeights()]);
  setBridges(raw.bridges, raw.rails); // before anything is laid on the roads
  const data = { ...raw, roads: footbridgeRoads(raw.roads), buildings: clearRoads(raw.buildings, raw.roads, raw.rails), greens: [...withStationSquare(completeTracks(raw.greens)), ...shevchenkoGreens()] };
  const view = createRenderer(document.getElementById('app'));
  await step(25, 'Будуємо вулиці…');
  const terrain = buildTerrain(data, view.scene);
  await step(45, 'Зводимо будинки…');
  const city = buildBuildings(data, view.scene, { modelled: (b) => isCathedral(b) || isFireStation(b) || isChurch(b) || isHall(b) });
  await step(70, 'Садимо дерева…');
  const yards = buildYards(view.scene, data, city); // before the trees, which keep out of beds and lots
  buildTrees(data, city, view.scene, { avoid: yards.avoid });
  buildParks(data, view.scene);
  buildStationSquare(view.scene, city);
  mergeByMaterial(buildShevchenko(view.scene)); // one draw call per material, not per part
  buildPlatforms(view.scene);
  buildBillboards(view.scene, data.roads, city);
  mergeByMaterial(buildFireStation(view.scene, city.buildings.find((b) => isFireStation([0, '', b.flat]))));
  buildPlaceSigns(view.scene, data.places ?? [], city, data.roads); // after the landmark models: they get no signs
  mergeByMaterial(buildCathedral(view.scene, city.buildings.find((b) => isCathedral([0, 'cathedral', b.flat]))));
  buildChurch(view.scene, city);
  buildHall(view.scene, city);
  buildStadiums(data, view.scene);
  buildBeaches(view.scene, data.water);

  const labels = createMapLabels({ scene: view.scene, data, camera: view.camera, controls: view.controls });
  const compassLabels = createCompassLabels({ scene: view.scene, camera: view.camera, controls: view.controls });
  await step(82, 'Виводимо людей на вулиці…');
  const carGraph = buildRoadGraph(data.roads, ROAD_KINDS.car);
  const walkGraph = buildRoadGraph(data.roads, ROAD_KINDS.walk);
  const buses = createBuses({ scene: view.scene, graph: carGraph });
  const trains = createTrains({ scene: view.scene, rails: data.rails });
  const traffic = createTraffic({ scene: view.scene, carGraph, walkGraph, buses });
  const departures = yards.departures(carGraph);
  traffic.setVenues(data.places ?? []); // people run errands: shops, cafés, banks, offices, the station
  const townShelters = [ // on the siren people run to basements of apartment blocks (3+ floors) and schools
    ...city.buildings.filter((b) => b.isApt && b.wallH >= 8).map((b) => ({ x: b.cx, z: b.cz })),
    ...(data.places ?? []).filter(([k]) => k === 'school').map(([, , x, z]) => ({ x, z })),
  ];
  traffic.setShelters(townShelters);
  const lights = createStreetLights({ scene: view.scene, roads: data.roads, city });
  const newYear = buildNewYear(view.scene, lights.spots);
  const busStops = buildBusStops(view.scene, data.roads).map(({ x, z }) => ({ type: 'stop', x, z })); // the town's real stops
  await step(90, 'Розгортаємо ППО…');
  const audio = createAudio(view.camera);
  const effects = createEffects(view.scene, view.camera, view.renderer, audio);
  const environment = createEnvironment(view, effects);
  environment.init();
  let notify = () => {};
  const emergency = createEmergency({ scene: view.scene, graph: carGraph, effects, audio, onEvent: (t) => notify(t) });
  const game = createGame({ scene: view.scene, city, effects, audio, conditions: environment.effect, traffic, emergency, trains });

  let placement = null, attack = null;
  const hud = createHud(game, { onSelect: (k) => placement?.setKind(k), audio, getPlan: () => attack.plan() });
  createCompassRose({ root: hud.root, camera: view.camera, controls: view.controls });
  createAlertMap({ game, hud });
  createAchievements({ game, onUnlock: createAchievementPop(hud.root) });
  createFavorites({ root: hud.root, camera: view.camera, controls: view.controls, exclusive: hud.exclusive });
  const tutorial = createTutorial({ game });
  const follow = createFollow({ camera: view.camera, controls: view.controls, game, hud, setFreeTarget: view.setFreeTarget, onMove: (u) => placement.startMove(u) });
  createMyDefense({ root: hud.root, exclusive: hud.exclusive, game, toast: hud.toast, onMove: (u) => placement.startMove(u), onPick: (u) => { fpv.stop(); follow.start({ type: 'unit', ref: u }); } });
  placement = createPlacement({ camera: view.camera, dom: view.renderer.domElement, scene: view.scene, game, hud, onPick: follow.pick });
  attack = createAttackPanel({ game, hud, scene: view.scene, placement });
  createEnvPanel({ environment, hud, labels, audio, tutorial, compassLabels });
  const fpv = createFpvPilot({ camera: view.camera, controls: view.controls, game, hud, follow, setFreeTarget: view.setFreeTarget });
  createTargetTable({ game, hud, follow, fpv });
  game.onChange((s, ev) => { // a lost AD unit: say so, with a jump to where it stood
    if (ev?.type === 'unitLost') hud.notice(`Засіб ППО знищено: ${ev.unit.spec.name}`, { label: 'Показати', run: () => { fpv.stop(); follow.start({ type: 'unit', ref: ev.unit }); } }, 8000, () => ev.unit.removed); // wreckage cleared: nothing to show
  });
  const saver = createSaveGame({ game, hud });
  const arsenal = createArsenal({ root: hud.root, exclusive: hud.exclusive, game, toast: hud.toast });
  const pvp = createPvp({ game, hud, effects, city, scene: view.scene, arsenal });
  const openMenu = () => createMainMenu({ game, hud, audio, camera: view.camera, controls: view.controls, labels, compassLabels, pvp: pvp.start, onTutorial: () => tutorial.replay('defense') });
  const menu = openMenu();
  if (pvp.joinFromLink()) menu.close();
  // back to the main menu without reloading: the defence is saved (between waves), then the town is reset
  hud.toMenu = (over = false) => {
    const s = game.state;
    if (!over && s.mode === 'arcade' && s.wave > 0 && !s.gameOver && !confirm('Вийти в меню? Забіг аркади завершиться.')) return;
    if (!over && s.mode !== 'arcade' && s.waveActive && !confirm('Вийти в меню? Хвиля ще триває — гра повернеться до останнього збереження.')) return;
    if (s.mode !== 'arcade' && !s.waveActive && !s.gameOver && s.wave > 0) saver.write();
    follow.stop();
    fpv.stop();
    hud.select(null);
    game.reset();
    openMenu();
  };
  const menuBtn = document.createElement('button');
  menuBtn.className = 'menubtn btn panel';
  menuBtn.title = 'Головне меню';
  menuBtn.setAttribute('aria-label', 'Головне меню');
  menuBtn.innerHTML = ICON.menu;
  menuBtn.addEventListener('click', () => hud.toMenu());
  hud.root.appendChild(menuBtn);
  const pois = createPois({ scene: view.scene });
  createMapEditor({ pois, hud, placement, labels });
  labels.onMarks((m) => pois.setVisible(m.mine));
  pois.onChange((list) => {
    emergency.setBases(list);
    traffic.setHotspots([...list.filter((p) => GATHER.has(p.type)), ...busStops]);
    traffic.setShelters([...townShelters, ...list.filter((p) => p.type === 'shelter')]);
  });
  notify = (t) => hud.log(t);

  if (import.meta.env.DEV) window.__dbg = { labels, view, city, game, effects, audio, follow, environment, traffic, emergency, lights, pois, buses, trains, THREE };

  // compile shaders before the first frame so nothing hitches mid-game
  if (QUALITY.lite) { liteMaterials(view.scene); environment.refreshMaterials(); } // before compiling, so the cheap shaders are warmed up
  view.renderer.compile(view.scene, view.camera);
  await step(100, 'Готово');
  const loading = document.getElementById('loading');
  loading.style.opacity = '0';
  setTimeout(() => loading.remove(), 700);

  const timer = new THREE.Timer();
  timer.connect(document); // pauses cleanly when the tab is hidden
  const shakeOffset = new THREE.Vector3();
  const MAX_STEP = 1 / 60;
  // a PC that cannot keep up plays slower instead of sinking: more steps per frame would make every next frame longer still
  const MAX_STEPS = 8;
  // everything is built: cut the town into streaming tiles
  const streaming = createStreaming({ scene: view.scene, camera: view.camera, controls: view.controls });
  streaming.collect();
  if (import.meta.env.DEV) Object.assign(window.__dbg, { streaming, departures });
  view.renderer.setAnimationLoop((t) => {
    timer.update(t);
    const frame = Math.min(timer.getDelta(), 0.1) * game.state.speed;
    // fixed substeps keep bullets/missiles stable at x4 speed and on slow phones
    const steps = Math.min(Math.ceil(frame / MAX_STEP), MAX_STEPS);
    const dt = Math.min(frame / steps, MAX_STEP);
    for (let i = 0; i < steps; i++) game.update(dt);
    city.drawDebris?.();
    terrain.update(frame);
    environment.update(frame, view.controls.target);
    traffic.update(frame, { daylight: environment.env.daylight, alarmOn: game.state.waveActive, hour: environment.state.hour, view: view.controls.target });
    departures.update(frame, { view: view.controls.target, density: game.state.waveActive ? 0 : traffic.density });
    trains.update(frame);
    labels.update();
    streaming.update();
    const night = 1 - Math.min(1, environment.env.daylight / 0.45);
    lights.update(night);
    SEARCH_BEAM.visible = night > 0.3 && game.state.waveActive; // lit only during an attack
    newYear.update(night);
    view.camera.position.sub(shakeOffset);
    follow.update(Math.min(timer.getDelta(), 0.1));
    view.update();
    fpv.update(Math.min(timer.getDelta(), 0.1)); // after the orbit controls: the nose camera has the last word
    const shake = effects.update(frame);
    shakeOffset.set((Math.random() - 0.5) * shake * 4, (Math.random() - 0.5) * shake * 4, (Math.random() - 0.5) * shake * 4);
    view.camera.position.add(shakeOffset);
    audio.update();
    view.render();
  });
}

// offline play and "install as app" (production only: a service worker would cache dev files)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker failed:', err.message)));
}

// in a browser tab the site is only the install page; the game runs as the installed app
// (dev server: the game runs in the tab; add ?install to preview the install page)
const params = new URLSearchParams(location.search);
if (!isInstalledApp() && (import.meta.env.PROD || params.has('install'))) {
  showInstallPage();
} else {
  start().catch((err) => {
    console.error('Game failed to start:', err);
    label.textContent = 'Не вдалося запустити гру. Онови сторінку.';
  });
}
