/* ============================================================
   ICON CHESS — Obsidian Atelier Web Audio Synthesizer (Phase 5)
   Tactile wooden/stone foley, brass harmonic accents, online
   presence cues, and original 1.1s ICON Studios Sonic Logo.
   Zero external audio assets. Respects master mute & volume.
   ============================================================ */

(function (global) {
  'use strict';

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuf = null;
      this.enabled = true;
      this.volume = 0.75;
      this._logoPlayed = false;
      this._lastTickSec = -1;
    }

    ensure() {
      if (!this.ctx && (global.AudioContext || global.webkitAudioContext)) {
        const AC = global.AudioContext || global.webkitAudioContext;
        try {
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = this.enabled ? this.volume : 0;
          // Gentle soft limiter/compressor so chords never clip on phone speakers
          if (this.ctx.createDynamicsCompressor) {
            const comp = this.ctx.createDynamicsCompressor();
            comp.threshold.value = -12;
            comp.knee.value = 12;
            comp.ratio.value = 4;
            comp.attack.value = 0.005;
            comp.release.value = 0.12;
            this.master.connect(comp);
            comp.connect(this.ctx.destination);
          } else {
            this.master.connect(this.ctx.destination);
          }
          this._buildNoiseBuffer();
        } catch (_) {
          this.ctx = null;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.015);
      }
    }

    _buildNoiseBuffer() {
      if (!this.ctx) return;
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      this.noiseBuf = buf;
    }

    _ready() {
      if (!this.enabled || this.volume <= 0.005) return false;
      this.ensure();
      return !!(this.ctx && this.master);
    }

    // Backwards-compatible tone primitive (now routed through master bus)
    tone(freq, endFreq, duration, type = 'sine', gain = 0.08, delay = 0) {
      if (!this._ready()) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), t + duration);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + duration + 0.03);
    }

    // Filtered noise burst for tactile wood/stone contact transients
    _noise(freq, q, duration, gain = 0.14, delay = 0) {
      if (!this._ready() || !this.noiseBuf) return;
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, t);
      filter.Q.setValueAtTime(q, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + duration + 0.02);
    }

    // Warm harmonic bell/brass note with gentle low-pass rolloff
    _brass(freq, duration, gain = 0.10, delay = 0, cutoff = 1800) {
      if (!this._ready()) return;
      const t = this.ctx.currentTime + delay;
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      oscA.type = 'triangle';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(freq, t);
      oscB.frequency.setValueAtTime(freq * 2, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(260, cutoff * 0.42), t + duration);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      const gB = this.ctx.createGain();
      gB.gain.value = 0.28;

      oscA.connect(filter);
      oscB.connect(gB);
      gB.connect(filter);
      filter.connect(g);
      g.connect(this.master);

      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + duration + 0.04);
      oscB.stop(t + duration + 0.04);
    }

    // Soft tactile button tap
    click() {
      this._noise(1650, 3.2, 0.024, 0.075, 0);
      this.tone(420, 260, 0.032, 'sine', 0.045, 0);
    }

    // Weighted wooden Staunton piece placed on walnut board
    move() {
      this._noise(980, 2.2, 0.042, 0.14, 0);
      this.tone(195, 86, 0.082, 'triangle', 0.22, 0);
      this.tone(390, 185, 0.036, 'sine', 0.07, 0);
    }

    // Crisp stone-on-wood capture strike
    capture() {
      this._noise(1850, 1.9, 0.068, 0.26, 0);
      this._noise(620, 1.6, 0.09, 0.18, 0.012);
      this.tone(240, 68, 0.125, 'triangle', 0.26, 0);
      this.tone(620, 210, 0.055, 'sine', 0.09, 0);
    }

    // Double weighted placement (King then Rook)
    castle() {
      this._noise(920, 2.3, 0.04, 0.13, 0);
      this.tone(185, 82, 0.078, 'triangle', 0.20, 0);
      this._noise(1120, 2.1, 0.042, 0.15, 0.115);
      this.tone(235, 98, 0.086, 'triangle', 0.22, 0.115);
    }

    // Focused brass warning interval
    check() {
      this._noise(1400, 2.5, 0.04, 0.11, 0);
      this._brass(523.25, 0.24, 0.11, 0, 2200);
      this._brass(659.25, 0.30, 0.09, 0.075, 2400);
    }

    // Warm ascending brass transformation flourish
    promote() {
      this._brass(392.00, 0.24, 0.10, 0, 1900);
      this._brass(493.88, 0.26, 0.11, 0.08, 2200);
      this._brass(587.33, 0.34, 0.12, 0.16, 2500);
      this._brass(783.99, 0.44, 0.10, 0.24, 2800);
    }

    // Restrained low muted wooden bump (never harsh)
    error() {
      this._noise(480, 2.8, 0.05, 0.10, 0);
      this.tone(155, 98, 0.11, 'triangle', 0.15, 0);
      this.tone(128, 86, 0.12, 'sine', 0.12, 0.08);
    }

    // Puzzle solved / positive confirmation
    success() {
      this._brass(523.25, 0.22, 0.10, 0, 2000);
      this._brass(659.25, 0.24, 0.11, 0.09, 2200);
      this._brass(783.99, 0.38, 0.12, 0.18, 2500);
    }

    // Resonant low obsidian chord + crisp brass settle
    checkmate() {
      this._noise(1650, 2.0, 0.075, 0.22, 0);
      this.tone(98.0, 65.4, 0.72, 'triangle', 0.24, 0);
      this._brass(293.66, 0.56, 0.12, 0.06, 1700);
      this._brass(440.00, 0.62, 0.11, 0.13, 2100);
      this._brass(587.33, 0.78, 0.12, 0.20, 2400);
    }

    // Warm victorious major cadence
    victory() {
      this._brass(261.63, 0.65, 0.11, 0, 1500);
      this._brass(329.63, 0.52, 0.10, 0.09, 1800);
      this._brass(392.00, 0.56, 0.11, 0.18, 2100);
      this._brass(523.25, 0.85, 0.13, 0.28, 2500);
    }

    // Restrained descending minor settle
    defeat() {
      this._brass(329.63, 0.42, 0.10, 0, 1300);
      this._brass(293.66, 0.46, 0.10, 0.16, 1150);
      this._brass(220.00, 0.68, 0.11, 0.32, 950);
    }

    // Backwards-compatible neutral game-over chime
    gameOver() {
      this._brass(329.63, 0.34, 0.10, 0, 1500);
      this._brass(440.00, 0.40, 0.10, 0.14, 1800);
      this._brass(523.25, 0.52, 0.11, 0.28, 2100);
    }

    // Online presence cues
    opponentJoin() {
      this._brass(440.00, 0.22, 0.09, 0, 1900);
      this._brass(659.25, 0.34, 0.10, 0.09, 2400);
    }

    opponentDisconnect() {
      this._brass(392.00, 0.20, 0.08, 0, 1200);
      this._brass(293.66, 0.32, 0.08, 0.12, 920);
    }

    opponentReconnect() {
      this._brass(329.63, 0.20, 0.08, 0, 1500);
      this._brass(493.88, 0.30, 0.09, 0.10, 2100);
    }

    drawOffer() {
      this._brass(392.00, 0.28, 0.085, 0, 1700);
      this._brass(587.33, 0.32, 0.085, 0.08, 1900);
    }

    // Soft muted wooden clock tick for final 10 seconds (max once per integer second)
    lowClockTick(msRemaining) {
      const sec = Math.ceil(msRemaining / 1000);
      if (sec <= 0 || sec > 10 || sec === this._lastTickSec) return;
      this._lastTickSec = sec;
      this._noise(1900, 4.5, 0.02, 0.07, 0);
      this.tone(720, 520, 0.025, 'sine', 0.032, 0);
    }

    resetClockTick() {
      this._lastTickSec = -1;
    }

    // Original 1.1s ICON Studios Sonic Logo (3-note obsidian swell + brass overtone)
    // Played once per session on first user gesture when `once` is true.
    sonicLogo(once = true) {
      if (once && this._logoPlayed) return;
      if (!this._ready()) return;
      this._logoPlayed = true;
      // 3-bar monolith motif: D3 -> A3 -> D4/F#4 warm brass resolution
      this.tone(73.42, 73.42, 1.05, 'sine', 0.14, 0.0);
      this._brass(146.83, 0.92, 0.10, 0.00, 1100);
      this._brass(220.00, 0.80, 0.10, 0.20, 1600);
      this._brass(293.66, 0.78, 0.11, 0.42, 2200);
      this._brass(369.99, 0.68, 0.08, 0.56, 2400);
    }
  }

  global.IconSound = new SoundFX();
})(window);
