/**
 * THE LIVING PLANET — audioManager.js
 * Web Audio API only. No audio files, no streaming, no CDN.
 * Every sound is synthesised from oscillators and noise buffers.
 *
 * Signal chain:
 *   one-shots ──────────────┐
 *   ambience env → panner ──┼→ masterGain → limiter → destination
 *
 * - Every ambience fades in/out (0.8 s) — scene switches crossfade.
 * - Ambiences layer (forest + wind + water + bees run together).
 * - setAmbiencePan / setAmbienceLevel place sound in the stereo field.
 * - A -3 dB limiter guarantees no one-shot spikes.
 *
 * API:
 *   unlock() / toggleMute() / play(name, options) / suspend() / resume()
 *   startAmbience(name) / stopAmbience(name, fade) / stopAllAmbience(fade)
 *   setAmbiencePan(name, -1..1) / setAmbienceLevel(name, 0..2)
 *   dispose()
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.limiter = null;
    this.ready = false;
    this.muted = false;
    this._ambiences = new Map(); // name → handle
    this._masterVolume = 0.3;    // presenter's voice must dominate
    this._fade = 0.8;            // default ambience crossfade (seconds)
  }

  // ── Setup ─────────────────────────────────────────────
  unlock() {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) {
        console.warn('[AudioManager] Web Audio API not available.');
        return;
      }
      this.ctx = new Ctx();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this._masterVolume;

      // Safety ceiling — no one-shot may spike past -3 dB
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -3;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.25;

      this.masterGain.connect(this.limiter).connect(this.ctx.destination);
      this.ready = true;
    } catch (err) {
      console.warn('[AudioManager] unlock failed:', err);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      const t0 = this.ctx.currentTime;
      const g = this.masterGain.gain;
      g.cancelScheduledValues(t0);
      g.setValueAtTime(g.value, t0);
      g.linearRampToValueAtTime(this.muted ? 0 : this._masterVolume, t0 + 0.15);
    }
    return this.muted;
  }

  /** Optional per-call stereo placement for one-shots. */
  _out(pan = 0) {
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(this.masterGain);
      return p;
    }
    return this.masterGain;
  }

  _panner() {
    return this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
  }

  // ── One-shot sounds ───────────────────────────────────
  async play(name, options = {}) {
    if (!this.ready || this.muted || !this.ctx || this.ctx.state === 'closed') return;
    // Resume from browser-initiated suspension only while visible. During a
    // tab switch, never queue a burst of stale one-shots for playback later.
    if (this.ctx.state !== 'running') {
      if (typeof document !== 'undefined' && document.hidden) return;
      this.ctx.resume().catch(() => {});
    }
    try {
      switch (name) {
        case 'startRise':      return this._startRise(options);
        case 'flashImpact':    return this._flashImpact();
        case 'exploreReverse': return this._exploreReverse(options);
        case 'disintegration': return this._disintegration(options);
        case 'transition':     return this._transition();
        case 'tapClick':       return this._tapClick();
        case 'roar':           return this._roar();
        case 'growl':          return this._growl();
        case 'step':           return this._step();
        default:
          console.warn(`[AudioManager] Unknown sound: ${name}`);
      }
    } catch (err) {
      console.warn(`[AudioManager] play("${name}") failed:`, err);
    }
  }

  _startRise({ duration = 3 } = {}) {
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(60, t0);
    osc.frequency.exponentialRampToValueAtTime(220, t0 + duration);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, t0);
    filter.frequency.exponentialRampToValueAtTime(2200, t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.22, t0 + duration * 0.9);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(filter).connect(gain).connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
    return Promise.resolve();
  }

  _flashImpact() {
    const t0 = this.ctx.currentTime;
    // Low boom
    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(120, t0);
    boom.frequency.exponentialRampToValueAtTime(40, t0 + 0.5);
    boomGain.gain.setValueAtTime(0.4, t0);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
    boom.connect(boomGain).connect(this.masterGain);
    boom.start(t0);
    boom.stop(t0 + 0.7);
    // Sub-bass rumble — felt more than heard
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(55, t0);
    sub.frequency.exponentialRampToValueAtTime(27, t0 + 1.0);
    subGain.gain.setValueAtTime(0.0001, t0);
    subGain.gain.exponentialRampToValueAtTime(0.3, t0 + 0.06);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
    sub.connect(subGain).connect(this.masterGain);
    sub.start(t0);
    sub.stop(t0 + 1.2);
    // Noise whoosh
    this._noise({
      duration: 0.4,
      gain: 0.16,
      filterFreq: [4000, 400],
      filterType: 'bandpass',
    });
    return Promise.resolve();
  }

  _exploreReverse({ duration = 3 } = {}) {
    this._noise({
      duration,
      gain: 0.22,
      filterFreq: [200, 4000],
      filterType: 'bandpass',
      Q: 2,
      envelope: 'rise',
    });
    return Promise.resolve();
  }

  _disintegration({ duration = 2 } = {}) {
    const t0 = this.ctx.currentTime;
    const notes = [1200, 900, 700, 500, 350];
    notes.forEach((freq, i) => {
      const t = t0 + i * 0.15;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.6, t + 0.5);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.08, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.7);
    });
    // Sub rumble under the collapse
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(48, t0);
    sub.frequency.exponentialRampToValueAtTime(30, t0 + duration);
    subGain.gain.setValueAtTime(0.0001, t0);
    subGain.gain.exponentialRampToValueAtTime(0.22, t0 + 0.25);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration + 0.3);
    sub.connect(subGain).connect(this.masterGain);
    sub.start(t0);
    sub.stop(t0 + duration + 0.4);
    this._noise({
      duration,
      gain: 0.07,
      filterFreq: [3000, 700],
      filterType: 'bandpass',
    });
    return Promise.resolve();
  }

  _transition() {
    this._noise({
      duration: 0.5,
      gain: 0.13,
      filterFreq: [400, 2200],
      filterType: 'bandpass',
    });
    return Promise.resolve();
  }

  /** Soft tactile "thock" — low, short, never piercing. */
  _tapClick() {
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, t0);
    osc.frequency.exponentialRampToValueAtTime(130, t0 + 0.05);
    lp.type = 'lowpass';
    lp.frequency.value = 800;
    gain.gain.setValueAtTime(0.055, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
    osc.connect(lp).connect(gain).connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.11);
    // Tiny contact tick for texture
    this._noise({
      duration: 0.025,
      gain: 0.02,
      filterFreq: [1800, 1200],
      filterType: 'bandpass',
      Q: 1.5,
    });
    return Promise.resolve();
  }

  /** Full T-Rex roar — detuned growl + breath + sub, 2.2 s. */
  _roar() {
    const t0 = this.ctx.currentTime;
    const out = this.masterGain;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(420, t0);
    lp.frequency.exponentialRampToValueAtTime(160, t0 + 2.0);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(0.32, t0 + 0.25);
    env.gain.setValueAtTime(0.32, t0 + 1.5);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2);
    lp.connect(env).connect(out);
    for (const [type, f0, f1, det] of [
      ['sawtooth', 95, 58, 0],
      ['sawtooth', 95, 58, 9],
      ['square', 48, 30, -6],
    ]) {
      const o = this.ctx.createOscillator();
      o.type = type;
      o.detune.value = det;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(f1, t0 + 2.0);
      o.connect(lp);
      o.start(t0);
      o.stop(t0 + 2.3);
    }
    // Breath / rasp
    this._noise({
      duration: 2.0,
      gain: 0.12,
      filterFreq: [900, 250],
      filterType: 'bandpass',
      Q: 1.5,
    });
    // Sub rumble
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(46, t0);
    sub.frequency.exponentialRampToValueAtTime(28, t0 + 2.0);
    sg.gain.setValueAtTime(0.0001, t0);
    sg.gain.exponentialRampToValueAtTime(0.3, t0 + 0.3);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2);
    sub.connect(sg).connect(out);
    sub.start(t0);
    sub.stop(t0 + 2.3);
    return Promise.resolve();
  }

  /** Short low tiger growl — 0.7 s. */
  _growl() {
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t0);
    o.frequency.exponentialRampToValueAtTime(45, t0 + 0.6);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, t0);
    lp.frequency.exponentialRampToValueAtTime(120, t0 + 0.6);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(0.22, t0 + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
    o.connect(lp).connect(env).connect(this.masterGain);
    o.start(t0);
    o.stop(t0 + 0.7);
    this._noise({
      duration: 0.5,
      gain: 0.08,
      filterFreq: [300, 120],
      filterType: 'bandpass',
      Q: 1.2,
    });
    return Promise.resolve();
  }

  /** Soft footstep thud. */
  _step() {
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t0);
    o.frequency.exponentialRampToValueAtTime(60, t0 + 0.09);
    g.gain.setValueAtTime(0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
    o.connect(g).connect(this.masterGain);
    o.start(t0);
    o.stop(t0 + 0.14);
    this._noise({
      duration: 0.05,
      gain: 0.05,
      filterFreq: [500, 250],
      filterType: 'lowpass',
    });
    return Promise.resolve();
  }

  /** Shared filtered-noise burst helper. */
  _noise({
    duration = 0.5,
    gain = 0.15,
    filterFreq = [2000, 200],
    filterType = 'bandpass',
    Q = 1,
    envelope = 'decay',
    pan = 0,
  } = {}) {
    const t0 = this.ctx.currentTime;
    const length = Math.ceil(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = Q;
    filter.frequency.setValueAtTime(Math.max(20, filterFreq[0]), t0);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(20, filterFreq[1]),
      t0 + duration
    );
    const gainNode = this.ctx.createGain();
    if (envelope === 'rise') {
      gainNode.gain.setValueAtTime(0.0001, t0);
      gainNode.gain.exponentialRampToValueAtTime(gain, t0 + duration * 0.95);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    } else {
      gainNode.gain.setValueAtTime(gain, t0);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    }
    src.connect(filter).connect(gainNode).connect(this._out(pan));
    src.start(t0);
    src.stop(t0 + duration + 0.05);
  }

  // ── Ambience loops (layered, crossfaded, spatial) ─────
  startAmbience(name) {
    if (!this.ready) return;
    if (this._ambiences.has(name)) return; // already running
    try {
      let handle = null;
      switch (name) {
        case 'forest': handle = this._makeForestAmbience(); break;
        case 'wind':   handle = this._makeWindAmbience();   break;
        case 'water':  handle = this._makeWaterAmbience();  break;
        case 'bee':    handle = this._makeBeeAmbience();    break;
        default:
          console.warn(`[AudioManager] Unknown ambience: ${name}`);
          return;
      }
      this._ambiences.set(name, handle);
    } catch (err) {
      console.warn(`[AudioManager] startAmbience("${name}") failed:`, err);
    }
  }

  /** Live stereo placement — throttled, safe to call per frame. */
  setAmbiencePan(name, pan) {
    const h = this._ambiences.get(name);
    if (!h || !h.setPan) return;
    const v = Math.max(-1, Math.min(1, pan));
    if (h._pan !== undefined && Math.abs(h._pan - v) < 0.02) return;
    h._pan = v;
    h.setPan(v);
  }

  /** Live level multiplier (0..2) — throttled. */
  setAmbienceLevel(name, level) {
    const h = this._ambiences.get(name);
    if (!h || !h.setLevel) return;
    const v = Math.max(0, Math.min(2, level));
    if (h._level !== undefined && Math.abs(h._level - v) < 0.03) return;
    h._level = v;
    h.setLevel(v);
  }

  stopAmbience(name, fade = this._fade) {
    const handle = this._ambiences.get(name);
    if (!handle) return;
    try { handle.stop(fade); } catch (e) {}
    this._ambiences.delete(name);
  }

  stopAllAmbience(fade = this._fade) {
    for (const [, handle] of this._ambiences) {
      try { handle.stop(fade); } catch (e) {}
    }
    this._ambiences.clear();
  }

  /**
   * Uniform ambience wrapper: fade-in on creation, fade-out on stop,
   * live pan/level. `gain` is a dedicated envelope node so fades never
   * fight tremolo LFOs (those live on a separate series node).
   */
  _wrapAmbience({ sources, gain, panner, base, timers = [] }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(base, t0 + this._fade);
    let stopped = false;
    const handle = {
      setPan(v) {
        if (panner) panner.pan.setTargetAtTime(v, ctx.currentTime, 0.08);
      },
      setLevel(v) {
        if (stopped) return;
        const g = gain.gain;
        g.cancelScheduledValues(ctx.currentTime);
        g.setTargetAtTime(Math.max(0.0001, base * v), ctx.currentTime, 0.15);
      },
      stop(fade = 0.8) {
        if (stopped) return;
        stopped = true;
        for (const t of timers) clearTimeout(t);
        const ts = ctx.currentTime;
        const g = gain.gain;
        g.cancelScheduledValues(ts);
        g.setValueAtTime(Math.max(0.0001, g.value), ts);
        g.linearRampToValueAtTime(0.0001, ts + Math.max(0.01, fade));
        setTimeout(() => {
          for (const s of sources) { try { s.stop(); } catch (e) {} }
          try { gain.disconnect(); } catch (e) {}
          if (panner) { try { panner.disconnect(); } catch (e) {} }
        }, fade * 1000 + 80);
      },
    };
    return handle;
  }

  _makeForestAmbience() {
    const ctx = this.ctx;
    // Pink-ish noise bed (wind through leaves)
    const length = ctx.sampleRate * 8;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460;
      b1 = 0.96300 * b1 + w * 0.2965164;
      b2 = 0.57000 * b2 + w * 1.0526913;
      data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.14;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    // Breathing tremolo on its own node — envelope stays fade-safe
    const trem = ctx.createGain();
    trem.gain.value = 1;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 0.35;
    lfo.connect(lfoGain).connect(trem.gain);
    const env = ctx.createGain();
    const panner = this._panner();
    src.connect(filter).connect(trem).connect(env);
    if (panner) { env.connect(panner); panner.connect(this.masterGain); }
    else { env.connect(this.masterGain); }
    src.start();
    lfo.start();
    // Occasional bird chirps, placed in the same stereo image
    const timers = [];
    const scheduleChirp = () => {
      if (!this.ready) return;
      if (!this.muted) this._birdChirp(panner || this.masterGain);
      timers.length = 0;
      timers.push(setTimeout(scheduleChirp, 4000 + Math.random() * 7000));
    };
    timers.push(setTimeout(scheduleChirp, 2000 + Math.random() * 3000));
    return this._wrapAmbience({
      sources: [src, lfo], gain: env, panner, base: 0.14, timers,
    });
  }

  _birdChirp(dest = null) {
    if (!this.ctx || this.ctx.state !== 'running' ||
        (typeof document !== 'undefined' && document.hidden)) return;
    const t0 = this.ctx.currentTime;
    const out = dest || this._out((Math.random() - 0.5) * 1.1);
    const notes = 2 + Math.floor(Math.random() * 3);
    const baseFreq = 2000 + Math.random() * 1500;
    for (let i = 0; i < notes; i++) {
      const t = t0 + i * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq + Math.random() * 300, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.3, t + 0.05);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.045, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.08);
    }
  }

  _makeWindAmbience() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 6;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.45;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.5;
    // Slow gusts — the filter opens and closes
    const gust = ctx.createOscillator();
    const gustGain = ctx.createGain();
    gust.type = 'sine';
    gust.frequency.value = 0.05;
    gustGain.gain.value = 130;
    gust.connect(gustGain).connect(filter.frequency);
    const env = ctx.createGain();
    const panner = this._panner();
    src.connect(filter).connect(env);
    if (panner) { env.connect(panner); panner.connect(this.masterGain); }
    else { env.connect(this.masterGain); }
    src.start();
    gust.start();
    return this._wrapAmbience({
      sources: [src, gust], gain: env, panner, base: 0.12,
    });
  }

  _makeWaterAmbience() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1500;
    // Gentle lapping swell
    const trem = ctx.createGain();
    trem.gain.value = 1;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.17;
    lfoGain.gain.value = 0.3;
    lfo.connect(lfoGain).connect(trem.gain);
    const env = ctx.createGain();
    const panner = this._panner();
    src.connect(filter).connect(trem).connect(env);
    if (panner) { env.connect(panner); panner.connect(this.masterGain); }
    else { env.connect(this.masterGain); }
    src.start();
    lfo.start();
    return this._wrapAmbience({
      sources: [src, lfo], gain: env, panner, base: 0.07,
    });
  }

  /** Wingbeat buzz — detuned saws, 23 Hz tremolo, live-panned. */
  _makeBeeAmbience() {
    const ctx = this.ctx;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 1.6;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const trem = ctx.createGain();
    trem.gain.value = 1;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 23;
    lfoGain.gain.value = 0.45;
    lfo.connect(lfoGain).connect(trem.gain);
    const sources = [lfo];
    const oscs = [];
    for (const [f, det] of [[178, 0], [183, 7], [220, -5]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(bp);
      o.start();
      sources.push(o);
      oscs.push(o);
    }
    // Slow pitch wander so the buzz feels alive, not static
    const wander = ctx.createOscillator();
    const wanderGain = ctx.createGain();
    wander.type = 'sine';
    wander.frequency.value = 0.6;
    wanderGain.gain.value = 14;
    wander.connect(wanderGain);
    for (const o of oscs) wanderGain.connect(o.frequency);
    wander.start();
    sources.push(wander);
    const env = ctx.createGain();
    const panner = this._panner();
    bp.connect(lp).connect(trem).connect(env);
    if (panner) { env.connect(panner); panner.connect(this.masterGain); }
    else { env.connect(this.masterGain); }
    return this._wrapAmbience({
      sources, gain: env, panner, base: 0.05,
    });
  }

  // ── Visibility (tab switch) ───────────────────────────
  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }
  resume() {
    if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      this.ctx.resume().catch(() => {});
    }
  }

  // ── Cleanup ───────────────────────────────────────────
  dispose() {
    this.stopAllAmbience(0);
    if (this.ctx) {
      try { this.ctx.close(); } catch (e) {}
      this.ctx = null;
    }
    this.ready = false;
  }
}
