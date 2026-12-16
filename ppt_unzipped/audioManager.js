/**
 * THE LIVING PLANET — audioManager.js
 * Web Audio API only. No audio files, no streaming, no CDN.
 * Every sound is synthesised from oscillators and noise buffers.
 *
 * All sound is muted until unlock() is called from a user gesture
 * (browsers block audio until then).
 *
 * API:
 *   unlock()                    → called on START click
 *   toggleMute()                → returns new muted state
 *   play(name, options)         → one-shot
 *   startAmbience(name)         → looping background
 *   stopAmbience(name)
 *   stopAllAmbience()
 *   dispose()
 */

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ready = false;
    this.muted = false;
    this._ambiences = new Map(); // name → { stop() }
    this._masterVolume = 0.3;    // conservative: presenter's voice must dominate
  }

  // ── Setup ─────────────────────────────────────────────

  unlock() {
    if (this.ready) {
      // Some browsers suspend on tab switch; resume silently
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
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this._masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.ready = true;
    } catch (err) {
      console.warn('[AudioManager] unlock failed:', err);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this._masterVolume;
    }
    return this.muted;
  }

  // ── One-shot sounds ───────────────────────────────────

  async play(name, options = {}) {
    if (!this.ready || this.muted) return;
    try {
      switch (name) {
        case 'startRise':      return this._startRise(options);
        case 'flashImpact':    return this._flashImpact();
        case 'exploreReverse': return this._exploreReverse(options);
        case 'disintegration': return this._disintegration(options);
        case 'transition':     return this._transition();
        case 'tapClick':       return this._tapClick();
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
    boomGain.gain.setValueAtTime(0.45, t0);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
    boom.connect(boomGain).connect(this.masterGain);
    boom.start(t0);
    boom.stop(t0 + 0.7);

    // Noise whoosh
    this._noise({
      duration: 0.4,
      gain: 0.18,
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
      gain.gain.exponentialRampToValueAtTime(0.1, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.7);
    });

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

  _tapClick() {
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, t0);
    osc.frequency.exponentialRampToValueAtTime(400, t0 + 0.05);
    gain.gain.setValueAtTime(0.06, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.1);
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

    src.connect(filter).connect(gainNode).connect(this.masterGain);
    src.start(t0);
    src.stop(t0 + duration + 0.05);
  }

  // ── Ambience loops ────────────────────────────────────

  startAmbience(name) {
    if (!this.ready) return;
    if (this._ambiences.has(name)) return; // already running

    try {
      switch (name) {
        case 'forest':
          this._ambiences.set(name, this._makeForestAmbience());
          break;
        case 'wind':
          this._ambiences.set(name, this._makeWindAmbience());
          break;
        case 'water':
          this._ambiences.set(name, this._makeWaterAmbience());
          break;
        default:
          console.warn(`[AudioManager] Unknown ambience: ${name}`);
      }
    } catch (err) {
      console.warn(`[AudioManager] startAmbience("${name}") failed:`, err);
    }
  }

  stopAmbience(name) {
    const handle = this._ambiences.get(name);
    if (!handle) return;
    try { handle.stop(); } catch (e) {}
    this._ambiences.delete(name);
  }

  stopAllAmbience() {
    for (const [, handle] of this._ambiences) {
      try { handle.stop(); } catch (e) {}
    }
    this._ambiences.clear();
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

    const gain = ctx.createGain();
    gain.gain.value = 0.14;

    // Slow breathing LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain).connect(gain.gain);

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start();
    lfo.start();

    // Occasional bird chirps (irregular)
    let chirpTimer = null;
    const scheduleChirp = () => {
      if (!this.ready) return;
      if (!this.muted) this._birdChirp();
      chirpTimer = setTimeout(scheduleChirp, 4000 + Math.random() * 7000);
    };
    chirpTimer = setTimeout(scheduleChirp, 2000 + Math.random() * 3000);

    return {
      stop: () => {
        try { src.stop(); } catch (e) {}
        try { lfo.stop(); } catch (e) {}
        if (chirpTimer) clearTimeout(chirpTimer);
      },
    };
  }

  _birdChirp() {
    const t0 = this.ctx.currentTime;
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
      osc.connect(gain).connect(this.masterGain);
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

    const gain = ctx.createGain();
    gain.gain.value = 0.12;

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start();

    return { stop: () => { try { src.stop(); } catch (e) {} } };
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

    const gain = ctx.createGain();
    gain.gain.value = 0.07;

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start();

    return { stop: () => { try { src.stop(); } catch (e) {} } };
  }

  // ── Cleanup ───────────────────────────────────────────

  dispose() {
    this.stopAllAmbience();
    if (this.ctx) {
      try { this.ctx.close(); } catch (e) {}
      this.ctx = null;
    }
    this.ready = false;
  }
}