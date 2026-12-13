// Procedural 3D sound with the Web Audio API: nothing to download, works offline and on phones.
// Browsers only allow audio after a user gesture, so the context starts on the first tap/click/key.

const MUTE_KEY = 'podilsk-muted', SIREN_KEY = 'podilsk-siren-off', SVC_KEY = 'podilsk-svc-sirens-off';

/** Siren pitch over time, [seconds, Hz]: spin-up, then wailing (alert) or a held note (all clear), wind-down. */
export const SIREN_ALERT = [[0, 55], [5, 430], [9, 300], [13, 440], [17, 300], [21, 440], [25, 300], [29, 440], [36, 50]];
export const SIREN_CLEAR = [[0, 55], [5, 415], [18, 420], [25, 50]];

export function createAudio(camera) {
  let ctx = null, master = null, noise = null;
  let muted = localStorage.getItem(MUTE_KEY) === '1';
  let sirenOff = localStorage.getItem(SIREN_KEY) === '1'; // the air-raid siren alone, the rest of the sound stays
  let svcOff = localStorage.getItem(SVC_KEY) === '1', svc = null; // ambulance, fire and police sirens: their own bus, so the switch silences those already on the road
  const engines = new Set();

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return; // very old browser: play silently
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); // keeps many explosions from clipping
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(comp).connect(ctx.destination);
    svc = ctx.createGain();
    svc.gain.value = svcOff ? 0 : 1;
    svc.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    loadSamples();
  }

  // real CC0 recordings (public/sfx, see CREDITS.md); synthesized sounds cover the gap until they load
  const SAMPLES = ['explosion', 'explosion-far', 'shot', 'shahed', 'launch', 'jet', 'quadcopter', 'fpv', 'molniya', 'fire'];
  const buffers = {};
  function loadSamples() {
    for (const name of SAMPLES) {
      fetch(`${import.meta.env.BASE_URL}sfx/${name}.mp3?v=${__BUILD_ID__}`)
        .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
        .then((b) => ctx.decodeAudioData(b))
        .then((buf) => { buffers[name] = buf; })
        .catch((err) => console.warn(`Sound ${name} not loaded, using synth:`, err.message));
    }
  }

  /** One-shot sample through `out`. Returns false if the sample is not loaded yet. */
  function sample(name, out, { gain = 1, rate = 1, offset = 0 } = {}) {
    const buf = buffers[name];
    if (!buf) return false;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    s.connect(g).connect(out);
    s.start(ctx.currentTime, offset);
    return true;
  }
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, init, { passive: true });

  const ready = () => ctx && ctx.state === 'running';

  /** far: fades linearly to silence there instead of the usual endless inverse fall-off. */
  function panner(pos, ref = 80, far = 0) {
    const p = ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = far ? 'linear' : 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1;
    p.maxDistance = far || 8000;
    setPos(p, pos);
    p.connect(master);
    return p;
  }
  function setPos(p, pos) {
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }
    else p.setPosition(pos.x, pos.y, pos.z);
  }
  function noiseSrc() {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.loopStart = Math.random();
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    return s;
  }
  /** Gain envelope: quick attack, exponential decay. */
  function env(peak, attack, decay, t = ctx.currentTime) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  let lastBoom = 0;
  function explosion(pos, power = 1) {
    if (!ready()) return;
    if (power < 0.7 && ctx.currentTime - lastBoom < 0.04) return; // many small blasts at once: one voice is enough
    lastBoom = ctx.currentTime;
    const t = ctx.currentTime, out = panner(pos, 150 * power);
    if (buffers.explosion) {
      // near crack + distant rumble layer for big blasts; lower pitch = heavier warhead
      sample('explosion', out, { gain: 0.9 * Math.min(1.6, power), rate: 1.15 - Math.min(0.45, power * 0.2) + Math.random() * 0.1 });
      if (power > 0.7) sample('explosion-far', out, { gain: 0.8 * power, rate: 0.85 + Math.random() * 0.15 });
      const sub = ctx.createOscillator();
      sub.frequency.setValueAtTime(70, t);
      sub.frequency.exponentialRampToValueAtTime(25, t + 0.4);
      sub.connect(env(0.9 * power, 0.005, 0.5, t)).connect(out);
      sub.start(t);
      sub.stop(t + 0.6);
      return;
    }
    // body: filtered noise whose cutoff falls as the blast rolls away
    const n = noiseSrc();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2500 + 1500 * power, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 1.2 + power);
    const dur = 0.8 + power * 1.4;
    n.connect(lp).connect(env(1.2 * power, 0.005, dur, t)).connect(out);
    n.start(t);
    n.stop(t + dur + 0.1);
    // thump: a falling sine for the low punch
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.5);
    o.connect(env(1.5 * power, 0.005, 0.6, t)).connect(out);
    o.start(t);
    o.stop(t + 0.8);
  }

  let lastShot = 0;
  /** rate: 1 rifle, ~1.15 machine gun, 0.6-0.75 autocannon (heavier, lower). */
  function gunshot(pos, rate = 1, gain = 1) {
    if (!ready()) return;
    const t = ctx.currentTime;
    if (t - lastShot < 0.025) return; // several guns at once: cap the voice count
    lastShot = t;
    const out = panner(pos, 60 / rate);
    if (sample('shot', out, { gain, rate: rate * (0.95 + Math.random() * 0.1) })) return;
    const n = noiseSrc();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + Math.random() * 300;
    bp.Q.value = 0.8;
    n.connect(bp).connect(env(0.9, 0.002, 0.09, t)).connect(out);
    n.start(t);
    n.stop(t + 0.12);
  }

  /** size: 0.5 MANPADS … 1 SAM … 1.5 Patriot */
  function launch(pos, size = 1) {
    if (!ready()) return;
    const t = ctx.currentTime, out = panner(pos, 120 * size);
    if (sample('launch', out, { gain: 0.9 * size, rate: 1.35 - size * 0.35 })) return;
    const n = noiseSrc();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(1800, t + 1.5);
    bp.Q.value = 1.5;
    n.connect(bp).connect(env(1.4, 0.05, 2.5, t)).connect(out);
    n.start(t);
    n.stop(t + 2.7);
  }

  /**
   * Looping engine attached to a moving object. kind: 'shahed', 'interceptor', 'fpv', 'molniya' (props) or 'missile' (jet roar).
   * A big wave has scores of engines: only the MAX_VOICES nearest the camera really play (voices(), every 0.25 s);
   * the rest only keep their position until they come close enough to take a voice.
   */
  function engine(kind, pos) {
    if (!ready() || (kind === 'fire' && !buffers.fire)) return { update() {}, stop() {} };
    const h = {
      kind, pos: { x: pos.x, y: pos.y, z: pos.z }, voice: null,
      update(q) { h.pos.x = q.x; h.pos.y = q.y; h.pos.z = q.z; if (h.voice) setPos(h.voice.out, q); },
      stop() { h.voice?.stop(); h.voice = null; engines.delete(h); },
    };
    engines.add(h);
    voicesDue = 0; // a new engine near the camera is heard at once
    return h;
  }
  const MAX_VOICES = 14;
  let voicesDue = 0;
  function voices(now) {
    if (now < voicesDue) return;
    voicesDue = now + 0.25;
    const c = camera.position, d2 = (h) => (h.pos.x - c.x) ** 2 + (h.pos.y - c.y) ** 2 + (h.pos.z - c.z) ** 2;
    const near = [...engines].sort((a, b) => d2(a) - d2(b));
    near.forEach((h, i) => {
      if (i < MAX_VOICES && !h.voice) h.voice = voice(h.kind, h.pos);
      else if (i >= MAX_VOICES && h.voice) { h.voice.stop(); h.voice = null; }
    });
  }
  /** The sound graph of one engine: { out, stop() } (fades in, fades out). */
  function voice(kind, pos) {
    const out = kind === 'fire' ? panner(pos, 40, 350) : panner(pos, kind === 'missile' ? 120 : 70); // a blaze is heard only with the camera close
    const vol = ctx.createGain();
    vol.gain.value = 0;
    vol.gain.linearRampToValueAtTime(kind === 'missile' ? 0.5 : 0.35, ctx.currentTime + 1);
    vol.connect(out);
    const nodes = [];
    const loopName = { shahed: 'shahed', missile: 'jet', interceptor: 'quadcopter', fpv: 'fpv', molniya: 'molniya', fire: 'fire' }[kind];
    if (buffers[loopName]) {
      const s = ctx.createBufferSource();
      s.buffer = buffers[loopName];
      s.loop = true;
      s.playbackRate.value = (kind === 'interceptor' ? 1.6 : 1) * (0.92 + Math.random() * 0.16);
      s.connect(vol);
      s.start(ctx.currentTime, Math.random() * s.buffer.duration); // desync engines in a swarm
      nodes.push({ start() {}, stop: (t) => s.stop(t) });
    } else if (kind !== 'missile') {
      // two-stroke engine: detuned saws chopped by a fast square LFO, softened by a low-pass
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      const chop = ctx.createGain();
      chop.gain.value = 0.5;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 38 + Math.random() * 8;
      const lfoAmt = ctx.createGain();
      lfoAmt.gain.value = 0.45;
      lfo.connect(lfoAmt).connect(chop.gain);
      for (const f of [92, 93.5]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f * (0.95 + Math.random() * 0.1);
        o.connect(chop);
        nodes.push(o);
      }
      chop.connect(lp).connect(vol);
      nodes.push(lfo);
    } else {
      const n = noiseSrc();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 700;
      bp.Q.value = 0.6;
      n.connect(bp).connect(vol);
      nodes.push(n);
    }
    nodes.forEach((n) => n.start());
    return {
      out,
      stop() {
        const t = ctx.currentTime;
        vol.gain.cancelScheduledValues(t);
        vol.gain.setValueAtTime(vol.gain.value, t);
        vol.gain.linearRampToValueAtTime(0, t + 0.3);
        nodes.forEach((n) => n.stop(t + 0.35));
        setTimeout(() => out.disconnect(), 500); // the panner is the voice's link to the mix
      },
    };
  }

  // Town sirens, like the electromechanical ones on Ukrainian rooftops: the rotor spins up, the pitch wails up and
  // down for the alert or holds steady for the all-clear, then winds down; a slap-back echo off the blocks.
  let townSiren = null;
  function playSiren(points, peak) {
    if (!ready() || sirenOff) return;
    townSiren?.stop();
    const t = ctx.currentTime, end = t + points.at(-1)[0];
    const o = ctx.createOscillator(), o2 = ctx.createOscillator();
    o.type = 'sawtooth'; o2.type = 'square';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.8;
    const mix2 = ctx.createGain(); mix2.gain.value = 0.25; // the second port of the rotor, an octave up
    const g = ctx.createGain();
    o.frequency.setValueAtTime(points[0][1], t); o2.frequency.setValueAtTime(points[0][1] * 2, t); g.gain.setValueAtTime(0, t);
    for (const [dt, f] of points.slice(1)) {
      o.frequency.exponentialRampToValueAtTime(f, t + dt);
      o2.frequency.exponentialRampToValueAtTime(f * 2, t + dt);
      g.gain.linearRampToValueAtTime(peak * Math.min(1, Math.max(0, (f - 50) / 380) ** 1.5), t + dt); // louder as it spins up
    }
    const echo = ctx.createDelay(1); echo.delayTime.value = 0.42;
    const fb = ctx.createGain(); fb.gain.value = 0.3;
    const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 900;
    o.connect(lp); o2.connect(mix2).connect(lp);
    lp.connect(g).connect(master);
    g.connect(echo).connect(dull).connect(fb).connect(echo);
    dull.connect(master);
    for (const x of [o, o2]) { x.start(t); x.stop(end + 0.1); }
    const h = { stop() { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); for (const x of [o, o2]) x.stop(ctx.currentTime + 2); } };
    o.onended = () => { if (townSiren === h) townSiren = null; };
    townSiren = h;
  }

  /** Air-raid alert: ~36 s of wailing. */
  function siren() { playSiren(SIREN_ALERT, 0.2); }

  // emergency vehicle sirens: fm-modulated tones, a few at a time so a big incident does not deafen
  const SIRENS = {
    ambulance: { wave: 'square', lfo: 'square', rate: 0.8, center: 800, depth: 160 }, // two-tone hi-lo
    police: { wave: 'sawtooth', lfo: 'triangle', rate: 3.2, center: 1050, depth: 380 }, // fast yelp
    fire: { wave: 'sawtooth', lfo: 'sine', rate: 0.18, center: 820, depth: 360 }, // slow rising wail
  };
  let sirenCount = 0;
  const MAX_SIRENS = 4;
  function vehicleSiren(type, pos) {
    const cfg = SIRENS[type];
    if (!ready() || !cfg || sirenCount >= MAX_SIRENS) return { update() {}, stop() {} };
    sirenCount++;
    const t = ctx.currentTime;
    const out = panner(pos, 45);
    out.disconnect();
    out.connect(svc);
    const vol = ctx.createGain();
    vol.gain.setValueAtTime(0.0001, t);
    vol.gain.exponentialRampToValueAtTime(0.16, t + 0.4);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const o = ctx.createOscillator();
    o.type = cfg.wave;
    o.frequency.value = cfg.center;
    const lfo = ctx.createOscillator();
    lfo.type = cfg.lfo;
    lfo.frequency.value = cfg.rate * (0.95 + Math.random() * 0.1);
    const depth = ctx.createGain();
    depth.gain.value = cfg.depth;
    lfo.connect(depth).connect(o.frequency);
    o.connect(lp).connect(vol).connect(out);
    o.start(t);
    lfo.start(t);
    let stopped = false;
    return {
      update(p) { setPos(out, p); },
      stop() {
        if (stopped) return;
        stopped = true;
        sirenCount--;
        const now = ctx.currentTime;
        vol.gain.setTargetAtTime(0.0001, now, 0.15);
        o.stop(now + 0.8);
        lfo.stop(now + 0.8);
      },
    };
  }

  /** All clear: the same siren holding one steady note, then winding down. */
  function allClear() { playSiren(SIREN_CLEAR, 0.16); }

  const fwd = camera.position.clone();
  function update() {
    if (!ctx) return;
    voices(ctx.currentTime);
    const l = ctx.listener, p = camera.position;
    const f = camera.getWorldDirection(fwd);
    if (l.positionX) {
      l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
      l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z;
      l.upX.value = camera.up.x; l.upY.value = camera.up.y; l.upZ.value = camera.up.z;
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(f.x, f.y, f.z, camera.up.x, camera.up.y, camera.up.z);
    }
  }

  function setMuted(m) {
    muted = m;
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    init();
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05);
  }

  /** Silences the town siren now (the alert keeps going in the game). */
  const stopSiren = () => { townSiren?.stop(); townSiren = null; };
  function setServiceSirens(on) {
    svcOff = !on;
    localStorage.setItem(SVC_KEY, on ? '0' : '1');
    svc?.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05);
  }
  function setSiren(on) {
    sirenOff = !on;
    localStorage.setItem(SIREN_KEY, on ? '0' : '1');
    if (!on) stopSiren();
  }
  return { explosion, gunshot, launch, engine, siren, stopSiren, setSiren, setServiceSirens, get serviceSirensOn() { return !svcOff; }, vehicleSiren, allClear, update, setMuted, get muted() { return muted; }, get sirenOn() { return !sirenOff; } };
}

/** Stand-in used before audio exists (tests, or if creation fails). */
export const silentAudio = {
  explosion() {}, gunshot() {}, launch() {}, siren() {}, stopSiren() {}, setSiren() {}, allClear() {}, update() {}, setMuted() {}, sirenOn: false,
  engine: () => ({ update() {}, stop() {} }), vehicleSiren: () => ({ update() {}, stop() {} }), muted: true,
};
