// Renderer, camera, controls, sky, lighting and post-processing.
import { heightAt } from '../world/height.js';
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { attachTouchGestures } from './touchGestures.js';
import { QUALITY } from '../quality.js';
import { CONFIG } from '../config.js';

const SUN_ELEVATION = 14; // degrees: late-afternoon light, long soft shadows
const SUN_AZIMUTH = 300; // from the south-west: shadows fall away from the default camera, so they read

export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: QUALITY.antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY.pixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.68;
  renderer.shadowMap.enabled = QUALITY.shadowMap > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 2, 30000);
  camera.position.set(500, 700, 900);

  const controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 60;
  // weak devices zoom out less: from afar the whole town is drawn. Past maxZoom only a view from above is allowed,
  // so zooming further out lifts the camera towards a map view
  const MAX_TILT = 1.32, FAR = QUALITY.maxZoom;
  controls.maxDistance = FAR * 2;
  controls.maxPolarAngle = MAX_TILT;
  controls.addEventListener('change', () => {
    const over = (camera.position.distanceTo(controls.target) - FAR) / FAR;
    controls.maxPolarAngle = over <= 0 ? MAX_TILT : THREE.MathUtils.lerp(MAX_TILT, 0.3, Math.min(1, over * 1.5));
  });
  controls.zoomToCursor = true;
  controls.target.set(0, 0, 0);
  const touch = attachTouchGestures(camera, controls, renderer.domElement);

  // sky + image-based lighting from the same sky, so reflections match
  const sky = new Sky();
  sky.scale.setScalar(25000);
  const u = sky.material.uniforms;
  u.turbidity.value = 6;
  u.rayleigh.value = 1.6;
  u.mieCoefficient.value = 0.006;
  u.mieDirectionalG.value = 0.85;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - SUN_ELEVATION), THREE.MathUtils.degToRad(SUN_AZIMUTH));
  u.sunPosition.value.copy(sunDir);
  scene.add(sky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = sky.clone();
  envSky.material = sky.material; // shares uniforms, so the reflections follow the time of day
  envScene.add(envSky);
  let envRT = pmrem.fromScene(envScene, 0.02);
  scene.environment = envRT.texture;
  /** Re-bakes image-based lighting after the sky changed (costly: call rarely). */
  function refreshEnv() {
    const next = pmrem.fromScene(envScene, 0.02);
    scene.environment = next.texture;
    envRT.dispose();
    envRT = next;
  }
  scene.environmentIntensity = 0.35;
  scene.fog = new THREE.FogExp2(0xc9b8a4, 0.00011);

  const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x5a4a32, 0.45);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffd6a8, 4.2);
  const lightDir = sunDir.clone(); // sun by day, moon by night
  sun.castShadow = QUALITY.shadowMap > 0;
  sun.shadow.mapSize.set(Math.max(1, QUALITY.shadowMap), Math.max(1, QUALITY.shadowMap));
  const s = QUALITY.shadowSize;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 10, far: 6000 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);

  // shadows follow what the player looks at; snap to texels to stop shimmering
  const texel = (2 * s) / Math.max(1, QUALITY.shadowMap);
  function updateSun() {
    const t = controls.target;
    const dist = camera.position.distanceTo(t);
    const span = Math.min(Math.max(dist * 0.9, 300), s * 2.5);
    const cam = sun.shadow.camera;
    if (Math.abs(cam.right - span) > span * 0.15) {
      Object.assign(cam, { left: -span, right: span, top: span, bottom: -span });
      cam.updateProjectionMatrix();
    }
    const step = (2 * cam.right) / Math.max(1, QUALITY.shadowMap) || texel;
    const tx = Math.round(t.x / step) * step, tz = Math.round(t.z / step) * step;
    const ty = t.y;
    sun.target.position.set(tx, ty, tz);
    sun.position.set(tx + lightDir.x * 3000, ty + lightDir.y * 3000, tz + lightDir.z * 3000);
  }

  let composer = null, bloom = null;
  if (QUALITY.bloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    // threshold and strength follow the daylight (environment.js): by day sunlit walls and snow would glow
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.4, 0.92);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer?.setSize(innerWidth, innerHeight);
  });

  const lim = CONFIG.mapHalfSize;
  let freeTarget = false; // while following a target the camera may leave the map and the ground
  function update() {
    touch.update();
    controls.update();
    if (!freeTarget) {
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -lim, lim);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -lim, lim);
      // follow the ground with the camera too, so the view (and the point under a finger) does not drift
      const dy = heightAt(controls.target.x, controls.target.z) - controls.target.y;
      controls.target.y += dy;
      camera.position.y += dy;
    }
    // never let the camera dive into a hillside
    const floor = heightAt(camera.position.x, camera.position.z) + 15;
    if (camera.position.y < floor) camera.position.y = floor;
    updateSun();
  }

  // Frame-rate governor: on a slow device drop the resolution step by step, then the shadows;
  // win the resolution back once there is headroom again.
  const maxRatio = Math.min(devicePixelRatio, QUALITY.pixelRatio);
  const minRatio = Math.min(maxRatio, QUALITY.minPixelRatio);
  let ratio = maxRatio, frames = 0, since = performance.now() + 6000, slowRuns = 0; // skip the start-up hitches
  function govern() {
    const now = performance.now(), span = now - since;
    if (span < 0) return;
    frames++;
    if (span < 2000) return;
    const fps = (frames * 1000) / span;
    frames = 0; since = now;
    if (document.hidden || span > 4000) return; // tab was in the background
    let next = ratio;
    if (fps < 27) next = Math.max(minRatio, ratio - 0.15);
    else if (fps > 52 && slowRuns === 0) next = Math.min(maxRatio, ratio + 0.1);
    if (fps < 27 && next === ratio && sun.castShadow) { sun.castShadow = false; renderer.shadowMap.enabled = false; }
    slowRuns = fps < 27 ? slowRuns + 1 : Math.max(0, slowRuns - 1);
    if (Math.abs(next - ratio) > 0.01) {
      ratio = next;
      renderer.setPixelRatio(ratio);
      composer?.setPixelRatio(ratio);
    }
  }

  // the shadow pass costs about a third of a frame: redraw it every other frame (every third on weaker presets)
  renderer.shadowMap.autoUpdate = false;
  const SHADOW_EVERY = QUALITY.name === 'high' ? 2 : 3;
  let frameNo = 0;
  renderer.shadowMap.needsUpdate = true;
  function render() {
    govern();
    if (++frameNo % SHADOW_EVERY === 0) renderer.shadowMap.needsUpdate = true;
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  return { renderer, scene, camera, controls, update, render, quality: () => ({ ratio, shadows: sun.castShadow }), sunDir, lightDir, sky, sun, hemi, bloom, refreshEnv, setFreeTarget: (v) => { freeTarget = v; } };
}
