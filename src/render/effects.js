// Particles (fire, smoke, sparks), flash lights, shockwaves, physical debris and camera shake.
import { heightAt } from '../world/height.js';
import * as THREE from 'three';
import { softDot } from './textures.js';
import { QUALITY } from '../quality.js';
import { silentAudio } from '../audio/sound.js';

const VERT = /* glsl */ `
  attribute vec4 pcolor;
  attribute float psize;
  uniform float scale;
  varying vec4 vColor;
  #include <fog_pars_vertex>
  void main() {
    vColor = pcolor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = psize * scale / -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D map;
  varying vec4 vColor;
  #include <fog_pars_fragment>
  void main() {
    vec4 t = texture2D(map, gl_PointCoord);
    gl_FragColor = vec4(vColor.rgb, vColor.a * t.a);
    if (gl_FragColor.a < 0.01) discard;
    #include <fog_fragment>
  }`;

const DOT = softDot();

class ParticlePool {
  constructor(scene, max, blending) {
    this.max = max;
    this.p = []; // live particle records
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('psize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, scale: { value: 800 } }]),
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending, fog: true,
    });
    // set after merge: merge() would clone the texture and lose the canvas upload
    this.material.uniforms.map.value = DOT;
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = blending === THREE.AdditiveBlending ? 3 : 2;
    scene.add(this.points);
  }
  add(o) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push(o);
  }
  update(dt, wind) {
    const live = [];
    for (const q of this.p) {
      q.age += dt;
      if (q.age >= q.life) continue;
      const k = Math.exp(-q.drag * dt);
      q.vx = q.vx * k + wind.x * dt * q.lift; q.vz = q.vz * k + wind.z * dt * q.lift;
      q.vy = q.vy * k + q.lift * 2.5 * dt - q.grav * 9.81 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.y < 0.3) { q.y = 0.3; q.vy = Math.abs(q.vy) * 0.2; }
      live.push(q);
    }
    this.p = live;
    const n = live.length;
    for (let i = 0; i < n; i++) {
      const q = live[i], t = q.age / q.life;
      this.pos[i * 3] = q.x; this.pos[i * 3 + 1] = q.y; this.pos[i * 3 + 2] = q.z;
      this.col[i * 4] = q.r0 + (q.r1 - q.r0) * t;
      this.col[i * 4 + 1] = q.g0 + (q.g1 - q.g0) * t;
      this.col[i * 4 + 2] = q.b0 + (q.b1 - q.b0) * t;
      this.col[i * 4 + 3] = q.a * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9);
      this.size[i] = q.s0 + (q.s1 - q.s0) * t;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = g.attributes.pcolor.needsUpdate = g.attributes.psize.needsUpdate = true;
  }
}

const C = (hex) => new THREE.Color(hex);
const FIRE0 = C('#fff1c0'), FIRE1 = C('#ff5a10'), SMOKE0 = C('#5a524a'), SMOKE1 = C('#9a948c');
const DARKSMOKE = C('#2a2622'), DUST = C('#a8957a');

export function createEffects(scene, camera, renderer, audio = silentAudio) {
  const max = QUALITY.particles;
  const glow = new ParticlePool(scene, Math.round(max * 0.4), THREE.AdditiveBlending);
  const smoke = new ParticlePool(scene, Math.round(max * 0.6), THREE.NormalBlending);
  const wind = new THREE.Vector3(1.6, 0, 0.8);

  const lights = [];
  for (let i = 0; i < QUALITY.flashLights; i++) {
    const l = new THREE.PointLight('#ffaa55', 0, 400, 1.6);
    l.userData.t = 0;
    scene.add(l);
    lights.push(l);
  }

  const debrisMax = QUALITY.debris;
  const debrisMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: '#5b544c', roughness: 0.95 }), debrisMax);
  debrisMesh.castShadow = true;
  debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debrisMesh.count = 0;
  debrisMesh.frustumCulled = false;
  scene.add(debrisMesh);
  let debris = [];

  const rings = [];
  const fires = [];
  let shake = 0;
  const dummy = new THREE.Object3D();
  const rnd = Math.random;

  function particle(pool, x, y, z, o) {
    const c0 = o.c0 ?? FIRE0, c1 = o.c1 ?? FIRE1;
    pool.add({
      x, y, z, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0, age: 0, life: o.life, drag: o.drag ?? 1, lift: o.lift ?? 0, grav: o.grav ?? 0,
      s0: o.s0, s1: o.s1, a: o.a ?? 1, r0: c0.r, g0: c0.g, b0: c0.b, r1: c1.r, g1: c1.g, b1: c1.b,
    });
  }

  function sphereVel(speed) {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u) * speed * (0.3 + rnd() * 0.7);
    return [Math.cos(th) * s, u * speed * (0.3 + rnd() * 0.7), Math.sin(th) * s];
  }

  function flash(pos, power) {
    const l = lights.reduce((a, b) => (a.userData.t < b.userData.t ? a : b));
    l.position.copy(pos).y += 4;
    l.userData.peak = 300 * power;
    l.userData.t = 1;
    l.distance = 120 + 200 * power;
  }

  /** power: 0.3 small hit … 2 heavy missile */
  function explosion(pos, power = 1, onGround = true) {
    flash(pos, power);
    audio.explosion(pos, power);
    const n = Math.round(40 * power);
    for (let i = 0; i < n; i++) {
      const [vx, vy, vz] = sphereVel(28 * power);
      particle(glow, pos.x, pos.y, pos.z, { vx, vy: vy + (onGround ? 8 : 0), vz, life: 0.5 + rnd() * 0.6, drag: 3, lift: 2, s0: 8 * power, s1: 20 * power, c0: FIRE0, c1: FIRE1 });
    }
    for (let i = 0; i < n * 0.6; i++) {
      const [vx, vy, vz] = sphereVel(60 * power);
      particle(glow, pos.x, pos.y, pos.z, { vx, vy: Math.abs(vy) + 10, vz, life: 0.6 + rnd() * 0.8, drag: 0.6, grav: 1, s0: 1.2, s1: 0.4, c0: C('#ffe9a0'), c1: C('#ff6a00') });
    }
    for (let i = 0; i < n * 0.8; i++) {
      const [vx, vy, vz] = sphereVel(14 * power);
      particle(smoke, pos.x, pos.y, pos.z, { vx, vy: vy + 6, vz, life: 4 + rnd() * 5, drag: 1.2, lift: 1.5, s0: 10 * power, s1: 45 * power, a: 0.75, c0: DARKSMOKE, c1: SMOKE1 });
    }
    if (onGround) {
      for (let i = 0; i < n * 0.5; i++) {
        const a = rnd() * Math.PI * 2, s = 25 * power * (0.5 + rnd());
        particle(smoke, pos.x, 1, pos.z, { vx: Math.cos(a) * s, vy: 2, vz: Math.sin(a) * s, life: 3 + rnd() * 2, drag: 1.5, lift: 0.3, s0: 8, s1: 30 * power, a: 0.6, c0: DUST, c1: SMOKE1 });
      }
      ring(pos, power);
      chunks(pos, Math.round(12 * power), power);
    }
    const d = camera.position.distanceTo(pos);
    shake = Math.max(shake, Math.min(1.5, (power * 250) / (d + 50)));
  }

  function chunks(pos, n, power) {
    for (let i = 0; i < n; i++) {
      if (debris.length >= debrisMax) debris.shift();
      const [vx, vy, vz] = sphereVel(30 * power);
      debris.push({ p: pos.clone().setY(Math.max(1, pos.y)), v: new THREE.Vector3(vx, Math.abs(vy) + 12, vz), r: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6),
        w: new THREE.Vector3(rnd() * 10 - 5, rnd() * 10 - 5, rnd() * 10 - 5), s: 0.4 + rnd() * 1.4 * power, age: 0 });
    }
  }

  /** Dust rolling out from the foot of a collapsing building (radius: its footprint), n puffs. */
  function dust(x, y, z, radius, n) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r = radius * (0.5 + rnd() * 0.6), s = 3 + rnd() * 6;
      particle(smoke, x + Math.cos(a) * r, y + 1 + rnd() * 4, z + Math.sin(a) * r, {
        vx: Math.cos(a) * s, vy: 1 + rnd() * 3, vz: Math.sin(a) * s, life: 5 + rnd() * 6, drag: 0.7, lift: 0.4,
        s0: 5 + radius * 0.3, s1: 16 + radius * 1.2, a: 0.45, c0: DUST, c1: SMOKE1,
      });
    }
  }

  function ring(pos, power) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#fff2d8', transparent: true, opacity: 0.5, depthWrite: false }));
    m.position.set(pos.x, 0.8, pos.z);
    m.userData = { t: 0, max: 60 * power };
    scene.add(m);
    rings.push(m);
  }

  /** Thin smoke/flame trail behind missiles and falling drones. */
  function trail(pos, kind) {
    if (kind === 'missile') {
      particle(smoke, pos.x, pos.y, pos.z, { life: 2.5 + rnd(), drag: 0.5, lift: 0.4, s0: 1.5, s1: 9, a: 0.55, c0: C('#d8d4cc'), c1: C('#b4b0a8') });
      particle(glow, pos.x, pos.y, pos.z, { life: 0.12, s0: 3, s1: 1, c0: C('#fff0c0'), c1: C('#ff8030') });
    } else {
      particle(smoke, pos.x, pos.y, pos.z, { life: 3, drag: 0.6, lift: 0.6, s0: 3, s1: 14, a: 0.8, c0: DARKSMOKE, c1: SMOKE0 });
      particle(glow, pos.x, pos.y, pos.z, { life: 0.25, s0: 4, s1: 2, c0: FIRE0, c1: FIRE1 });
    }
  }

  function muzzleFlash(pos) {
    particle(glow, pos.x, pos.y, pos.z, { life: 0.06, s0: 4, s1: 2, c0: C('#fff4c8'), c1: C('#ffa040') });
  }

  /** Persistent fire+smoke column on a damaged building; returns a handle to tune or stop it. */
  function addFire(x, y, z, intensity, size = 6) {
    const f = { x, y, z, intensity, size, acc: 0 };
    // every blaze crackles; shortcut: at most 8 heard at once (each is three noise sources), raise if a big raid sounds thin
    if (fires.filter((o) => o.sound).length < 8) f.sound = audio.engine('fire', { x, y, z });
    fires.push(f);
    return f;
  }

  function update(dt) {
    glow.update(dt, wind);
    smoke.update(dt, wind);
    const s = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    glow.material.uniforms.scale.value = smoke.material.uniforms.scale.value = s;

    for (const l of lights) {
      if (l.userData.t <= 0) { l.intensity = 0; continue; }
      l.userData.t -= dt * 2.2;
      l.intensity = Math.max(0, l.userData.t) ** 2 * l.userData.peak;
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const m = rings[i];
      m.userData.t += dt;
      const t = m.userData.t / 0.7;
      m.scale.setScalar(1 + t * m.userData.max);
      m.material.opacity = 0.5 * (1 - t);
      if (t >= 1) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); rings.splice(i, 1); }
    }

    for (const f of fires) {
      f.acc += dt * f.intensity * 14;
      while (f.acc > 1) {
        f.acc -= 1;
        const jx = (rnd() - 0.5) * f.size, jz = (rnd() - 0.5) * f.size;
        particle(smoke, f.x + jx, f.y, f.z + jz, { vy: 3, life: 6 + rnd() * 4, drag: 0.4, lift: 1.4, s0: 6, s1: 40, a: 0.6, c0: DARKSMOKE, c1: SMOKE1 });
        if (rnd() < 0.6) particle(glow, f.x + jx, f.y, f.z + jz, { vy: 1.5, life: 0.5 + rnd() * 0.4, drag: 1, lift: 0.6, s0: Math.min(5 * f.intensity + 2, f.size * 0.8 + 1.5), s1: 1, c0: FIRE0, c1: FIRE1 });
      }
    }

    let n = 0;
    debris = debris.filter((d) => (d.age += dt) < 14);
    for (const d of debris) {
      d.g ??= heightAt(d.p.x, d.p.z);
      if (d.p.y > d.g + d.s * 0.5 || d.v.y > 0) {
        d.v.y -= 9.81 * dt;
        d.p.addScaledVector(d.v, dt);
        d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
        if (d.p.y < d.g + d.s * 0.5) { // bounce with friction
          d.p.y = d.g + d.s * 0.5;
          d.v.y = -d.v.y * 0.3; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.5);
          if (Math.abs(d.v.y) < 1.5) d.v.y = 0;
        }
      }
      dummy.position.copy(d.p);
      if (d.age > 11) dummy.position.y -= (d.age - 11) * 0.5; // sink away
      dummy.rotation.copy(d.r);
      dummy.scale.setScalar(d.s);
      dummy.updateMatrix();
      debrisMesh.setMatrixAt(n++, dummy.matrix);
    }
    debrisMesh.count = n;
    debrisMesh.instanceMatrix.needsUpdate = true;

    const out = shake;
    shake = Math.max(0, shake - dt * 2.5);
    return out;
  }

  function removeFire(f) {
    const i = fires.indexOf(f);
    if (i >= 0) fires.splice(i, 1);
    f.sound?.stop();
  }

  return { explosion, trail, muzzleFlash, addFire, removeFire, chunks, dust, update, setWind: (x, z) => wind.set(x, 0, z) };
}
