// All audio is synthesized in-page with WebAudio: gentle plucked music, pads, water, wheels, chimes and UI tones.

import { LAKE } from './world-data.js';
import { clamp, lerp, makeRng, TAU } from './rng.js';

const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];
const CHORDS = [
  { root: 50, tones: [50, 57, 62, 66], bass: 38, melody: [0, 2, 4, 3, 5, 4, 2, 3] },
  { root: 47, tones: [47, 54, 59, 62], bass: 35, melody: [2, 4, 5, 4, 2, 3, 4, 1] },
  { root: 43, tones: [43, 50, 55, 59], bass: 31, melody: [1, 3, 5, 4, 3, 2, 4, 3] },
  { root: 45, tones: [45, 52, 57, 62], bass: 33, melody: [0, 2, 3, 4, 5, 4, 3, 2] },
];

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.muted = false;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;
    this.waterGain = null;
    this.waterFilter = null;
    this.cartGain = null;
    this.cartFilter = null;
    this.cartSource = null;
    this.musicBeat = 0;
    this.musicNext = 0;
    this.musicPaused = false;
    this.waterTimer = 0;
    this.wheelTimer = 0;
    this.cartSpeed = 0;
    this.cartRoad = false;
    this.surfaceKind = 'grass';
    this.rng = makeRng(77421);
    this.lastStepTime = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.62;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 22;
      compressor.ratio.value = 3.2;
      compressor.attack.value = 0.012;
      compressor.release.value = 0.28;
      this.master.connect(compressor);
      compressor.connect(ctx.destination);

      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = 0.24;
      this.musicGain.connect(this.master);
      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = 0.72;
      this.sfxGain.connect(this.master);

      this.noiseBuffer = this._buildNoise(ctx);
      this._buildAmbientLoops();
      this.musicNext = ctx.currentTime + 0.18;
      this.musicBeat = 0;
      this.unlocked = true;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    } catch (error) {
      this.ctx = null;
      this.unlocked = false;
      return false;
    }
  }

  _buildNoise(ctx) {
    const length = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.36 + white * 0.64;
      data[i] = last;
    }
    return buffer;
  }

  _buildAmbientLoops() {
    const ctx = this.ctx;
    // Lake wash: looping filtered noise with a very slow swell.
    const waterSource = ctx.createBufferSource();
    waterSource.buffer = this.noiseBuffer;
    waterSource.loop = true;
    this.waterFilter = ctx.createBiquadFilter();
    this.waterFilter.type = 'bandpass';
    this.waterFilter.frequency.value = 520;
    this.waterFilter.Q.value = 0.65;
    this.waterGain = ctx.createGain();
    this.waterGain.gain.value = 0.0001;
    waterSource.connect(this.waterFilter);
    this.waterFilter.connect(this.waterGain);
    this.waterGain.connect(this.sfxGain);
    waterSource.start();
    this.waterSource = waterSource;

    // Cart roll: low filtered rumble, gain follows speed.
    const cartSource = ctx.createBufferSource();
    cartSource.buffer = this.noiseBuffer;
    cartSource.loop = true;
    cartSource.playbackRate.value = 0.8;
    this.cartFilter = ctx.createBiquadFilter();
    this.cartFilter.type = 'lowpass';
    this.cartFilter.frequency.value = 260;
    this.cartFilter.Q.value = 0.7;
    this.cartGain = ctx.createGain();
    this.cartGain.gain.value = 0.0001;
    cartSource.connect(this.cartFilter);
    this.cartFilter.connect(this.cartGain);
    this.cartGain.connect(this.sfxGain);
    cartSource.start();
    this.cartSource = cartSource;
  }

  _panner(pan = 0) {
    if (!this.ctx.createStereoPanner) return null;
    const p = this.ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    return p;
  }

  _route(node, destination, pan = 0) {
    const panner = this._panner(pan);
    if (panner) {
      node.connect(panner);
      panner.connect(destination);
    } else {
      node.connect(destination);
    }
  }

  _pluck(midi, when, duration = 1.7, volume = 0.12, pan = 0, destination = null, timbre = 'harp') {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const dest = destination ?? this.musicGain;
    const freq = midiToFreq(midi);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), when + 0.014);
    out.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.42), when + 0.18);
    out.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(timbre === 'bell' ? 3600 : 2100, when);
    filter.frequency.exponentialRampToValueAtTime(timbre === 'bell' ? 1500 : 620, when + duration);
    filter.Q.value = 0.9;
    const parts = timbre === 'bell' ? [[1, 0.62], [2.01, 0.22], [3.02, 0.1]] : [[1, 0.68], [2, 0.22], [3, 0.08]];
    for (const [ratio, level] of parts) {
      const osc = ctx.createOscillator();
      osc.type = timbre === 'bell' ? 'sine' : ratio === 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * ratio, when);
      if (timbre !== 'bell' && ratio === 1) osc.detune.setValueAtTime((Math.random() - 0.5) * 4, when);
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g);
      g.connect(filter);
      osc.start(when);
      osc.stop(when + duration + 0.06);
    }
    filter.connect(out);
    this._route(out, dest, pan);
  }

  _pad(tones, when, duration, volume = 0.05) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, when);
    filter.frequency.linearRampToValueAtTime(880, when + duration * 0.45);
    filter.frequency.linearRampToValueAtTime(480, when + duration);
    filter.Q.value = 0.55;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + Math.min(0.8, duration * 0.3));
    gain.gain.setValueAtTime(volume, when + duration * 0.62);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    for (let i = 0; i < tones.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = midiToFreq(tones[i]);
      osc.detune.value = (i - 1.5) * 2.5;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.48 : 0.28;
      osc.connect(g);
      g.connect(filter);
      osc.start(when);
      osc.stop(when + duration + 0.08);
    }
    filter.connect(gain);
    gain.connect(this.musicGain);
  }

  _scheduleMusic() {
    if (!this.ctx || !this.unlocked) return;
    const beatLength = 0.57;
    while (this.musicNext < this.ctx.currentTime + 0.48) {
      const beat = this.musicBeat;
      const chordIndex = Math.floor(beat / 8) % CHORDS.length;
      const inBar = beat % 8;
      const chord = CHORDS[chordIndex];
      const when = this.musicNext;
      if (inBar === 0) {
        this._pad(chord.tones, when, beatLength * 8.4, 0.047);
        this._pluck(chord.bass, when, 2.9, 0.12, -0.08, this.musicGain);
      }
      // Sparse, pentatonic harp figure with rests so the loop breathes.
      if (inBar !== 5 || beat % 16 < 8) {
        const scaleIndex = (chord.melody[inBar] + (beat % 24 === 0 ? 1 : 0)) % SCALE.length;
        const midi = SCALE[scaleIndex];
        const vol = inBar === 0 || inBar === 4 ? 0.105 : 0.078;
        const pan = Math.sin(beat * 1.37) * 0.38;
        this._pluck(midi, when + (inBar % 2 === 1 ? 0.035 : 0), 1.85, vol, pan, this.musicGain);
      }
      // A soft upper fifth every other bar adds shimmer without crowding the mix.
      if (inBar === 2 || inBar === 6) {
        this._pluck(SCALE[(chord.melody[inBar] + 3) % SCALE.length] + 12, when + 0.12, 1.25, 0.035, -Math.sin(beat) * 0.3, this.musicGain, 'bell');
      }
      this.musicBeat += 1;
      this.musicNext += beatLength;
    }
  }

  update(dt, game, camera) {
    if (!this.unlocked || !this.ctx) return;
    this._scheduleMusic();
    const now = this.ctx.currentTime;
    const focus = game.state.mode === 'title' ? { x: game.camera.x, y: game.camera.y } : (game.player?.drivingCart ?? game.player);
    const fx = focus?.x ?? 0;
    const fy = focus?.y ?? 0;
    // Water proximity: heard as a soft wash on the lake shore and in the marsh.
    const dx = (fx - LAKE.x) / (LAKE.rx + 360);
    const dy = (fy - LAKE.y) / (LAKE.ry + 360);
    const lakeNear = clamp(1.28 - Math.hypot(dx, dy), 0, 1);
    const regionId = game.world.regionAt(fx, fy).id;
    const marshNear = regionId === 'marsh' ? 0.34 : 0;
    const waterLevel = clamp(Math.max(lakeNear, marshNear), 0, 1);
    const wave = 0.78 + 0.22 * Math.sin(this.ctx.currentTime * 0.72);
    this.waterGain.gain.setTargetAtTime(Math.max(0.0001, waterLevel * 0.075 * wave), now, 0.35);
    this.waterFilter.frequency.setTargetAtTime(440 + waterLevel * 260 + Math.sin(now * 0.5) * 70, now, 0.4);

    // Cart wheels: continuous rumble plus individual rhythmic clacks.
    const cartLevel = clamp(this.cartSpeed / 465, 0, 1);
    const cartGainTarget = cartLevel > 0.03 ? (0.035 + cartLevel * 0.095) * (this.cartRoad ? 0.88 : 1.0) : 0.0001;
    this.cartGain.gain.setTargetAtTime(cartGainTarget, now, 0.08);
    this.cartFilter.frequency.setTargetAtTime(150 + cartLevel * 420 + (this.cartRoad ? 130 : 0), now, 0.1);
    if (this.cartSource) this.cartSource.playbackRate.setTargetAtTime(0.68 + cartLevel * 0.62, now, 0.12);
    if (cartLevel > 0.12) {
      this.wheelTimer -= dt;
      if (this.wheelTimer <= 0) {
        this.wheelTimer = lerp(0.19, 0.085, cartLevel);
        this._wheelClack(cartLevel, this.cartRoad);
      }
    } else {
      this.wheelTimer = 0;
    }

    // Occasional little water lapping details close to the lake.
    this.waterTimer -= dt;
    if (lakeNear > 0.28 && this.waterTimer <= 0) {
      this.waterTimer = 1.7 + this.rng() * 1.8;
      this._waterLap(lakeNear);
    }

    if (this.musicGain) {
      const target = this.musicPaused ? 0.1 : 0.24;
      this.musicGain.gain.setTargetAtTime(target, now, 0.15);
    }
  }

  _wheelClack(level, road) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const when = ctx.currentTime + 0.005;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.8 + level * 0.55;
    const filter = ctx.createBiquadFilter();
    filter.type = road ? 'bandpass' : 'lowpass';
    filter.frequency.value = road ? 380 + this.rng() * 90 : 170 + this.rng() * 50;
    filter.Q.value = road ? 1.5 : 0.7;
    const gain = ctx.createGain();
    const v = 0.035 + level * 0.055;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(v, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.075);
    src.connect(filter); filter.connect(gain); gain.connect(this.sfxGain);
    src.start(when, this.rng() * 1.2, 0.09);
    // Low wooden body thud.
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(82 + this.rng() * 18, when);
    osc.frequency.exponentialRampToValueAtTime(48, when + 0.07);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, when);
    og.gain.linearRampToValueAtTime(v * 0.9, when + 0.006);
    og.gain.exponentialRampToValueAtTime(0.0001, when + 0.085);
    osc.connect(og); og.connect(this.sfxGain);
    osc.start(when); osc.stop(when + 0.1);
  }

  _waterLap(strength = 0.5) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const when = ctx.currentTime + 0.01;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.55 + this.rng() * 0.25;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(360 + this.rng() * 180, when);
    filter.frequency.linearRampToValueAtTime(190 + this.rng() * 80, when + 0.8);
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    const v = 0.025 + strength * 0.06;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(v, when + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.95);
    src.connect(filter); filter.connect(gain); gain.connect(this.sfxGain);
    src.start(when, this.rng() * 1.1, 1.05);
  }

  setCart(speed, road, surfaceKind = 'road') {
    this.cartSpeed = speed;
    this.cartRoad = Boolean(road);
    this.surfaceKind = surfaceKind;
  }

  footstep(kind = 'grass', sprint = false) {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStepTime < 0.08) return;
    this.lastStepTime = now;
    const ctx = this.ctx;
    const when = now + 0.002;
    const table = {
      grass: [560, 0.75, 0.085], road: [830, 0.9, 0.07], bridge: [650, 1.1, 0.08], pass: [700, 0.9, 0.075],
      snow: [1450, 0.7, 0.09], 'forest-floor': [470, 0.8, 0.085], sand: [690, 0.7, 0.08],
      mud: [280, 1.15, 0.11], 'marsh-boardwalk': [720, 1.4, 0.085], wheat: [620, 0.8, 0.075],
    };
    const [freq, q, baseVol] = table[kind] ?? table.grass;
    const vol = baseVol * (sprint ? 1.18 : 1) * (0.88 + this.rng() * 0.24);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.8 + this.rng() * 0.45;
    const filter = ctx.createBiquadFilter();
    filter.type = kind === 'mud' ? 'lowpass' : 'bandpass';
    filter.frequency.value = freq * (0.9 + this.rng() * 0.2);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + (kind === 'mud' ? 0.13 : 0.085));
    src.connect(filter); filter.connect(gain); gain.connect(this.sfxGain);
    src.start(when, this.rng() * 1.5, 0.16);
  }

  dialogueBlip(pitch = 1) {
    if (!this.ctx || !this.unlocked) return;
    const ctx = this.ctx;
    const when = ctx.currentTime + 0.002;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360 * pitch, when);
    osc.frequency.exponentialRampToValueAtTime(410 * pitch, when + 0.035);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(0.045, when + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.065);
    osc.connect(gain); gain.connect(this.sfxGain);
    osc.start(when); osc.stop(when + 0.08);
  }

  dialogueOpen() {
    this._pluck(74, (this.ctx?.currentTime ?? 0) + 0.01, 0.35, 0.075, 0, this.sfxGain, 'bell');
  }

  dialoguePage() {
    this._pluck(78, (this.ctx?.currentTime ?? 0) + 0.01, 0.22, 0.055, 0.1, this.sfxGain, 'bell');
  }

  dialogueClose() {
    this._pluck(69, (this.ctx?.currentTime ?? 0) + 0.01, 0.3, 0.055, 0, this.sfxGain, 'harp');
  }

  cartStart() {
    if (!this.ctx) return;
    const when = this.ctx.currentTime + 0.01;
    this._pluck(57, when, 0.55, 0.1, 0, this.sfxGain, 'harp');
    this._pluck(64, when + 0.09, 0.7, 0.08, 0.1, this.sfxGain, 'harp');
  }

  cartStop() {
    this._pluck(52, (this.ctx?.currentTime ?? 0) + 0.01, 0.5, 0.075, 0, this.sfxGain, 'harp');
  }

  beaconChime() {
    if (!this.ctx || !this.unlocked) return;
    const ctx = this.ctx;
    const when = ctx.currentTime + 0.03;
    const notes = [74, 81, 78, 76, 86, 81, 86, 90];
    for (let i = 0; i < notes.length; i++) {
      this._pluck(notes[i], when + i * 0.105, 2.6 - i * 0.12, 0.17 - i * 0.008, Math.sin(i * 1.8) * 0.45, this.sfxGain, 'bell');
    }
    // Warm sub swell under the arpeggio.
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(38), when);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(0.14, when + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 2.4);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(when); osc.stop(when + 2.5);
  }

  bellTone(freq = 392) {
    if (!this.ctx || !this.unlocked) return;
    const ctx = this.ctx;
    const when = ctx.currentTime + 0.02;
    for (const [ratio, level, dur] of [[1, 0.2, 2.8], [2.01, 0.12, 2.15], [2.98, 0.075, 1.5], [4.13, 0.04, 0.9]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(level, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(when); osc.stop(when + dur + 0.05);
    }
    this._noiseBurst(when, 0.08, 'bandpass', 1400, 0.055, 2.2, this.sfxGain);
  }

  discoverySting() {
    if (!this.ctx || !this.unlocked) return;
    const when = this.ctx.currentTime + 0.02;
    const notes = [81, 86, 88, 93];
    for (let i = 0; i < notes.length; i++) {
      this._pluck(notes[i], when + i * 0.085, 1.5, 0.085, (i - 1.5) * 0.18, this.sfxGain, 'bell');
    }
  }

  fireworkBurst(index = 0) {
    if (!this.ctx || !this.unlocked) return;
    const ctx = this.ctx;
    const when = ctx.currentTime + 0.02;
    const pan = Math.sin(index * 2.17) * 0.65;
    this._noiseBurst(when, 0.24, 'lowpass', 740, 0.14, 0.7, this.sfxGain, pan);
    for (let i = 0; i < 5; i++) {
      const crackWhen = when + 0.07 + i * 0.035 + this.rng() * 0.02;
      this._noiseBurst(crackWhen, 0.035, 'bandpass', 2200 + this.rng() * 1900, 0.04 + this.rng() * 0.025, 2.2, this.sfxGain, pan + (this.rng() - 0.5) * 0.3);
    }
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(88 + this.rng() * 28, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(0.16, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.24);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(when); osc.stop(when + 0.27);
  }

  _noiseBurst(when, duration, type, frequency, volume, q = 0.8, destination = null, pan = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + Math.min(0.012, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    src.connect(filter); filter.connect(gain);
    this._route(gain, destination ?? this.sfxGain, pan);
    src.start(when, Math.random() * 1.2, duration + 0.04);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.62, this.ctx.currentTime, 0.035);
    }
    return this.muted;
  }

  setMuted(value) {
    this.muted = Boolean(value);
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.62, this.ctx.currentTime, 0.035);
    return this.muted;
  }

  setPaused(paused) {
    this.musicPaused = Boolean(paused);
  }
}
