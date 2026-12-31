/* ============================================================
   ICON STUDIOS CHESS — Web Audio Synthesized Tactile SFX
   Supports master volume & mute from Settings.
   ============================================================ */

(function (global) {
  'use strict';

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.volume = 0.75;
    }

    ensure() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    tone(freq, endFreq, duration, type = 'sine', gain = 0.08, delay = 0) {
      if (!this.enabled || this.volume <= 0.01) return;
      this.ensure();
      if (!this.ctx) return;

      const vol = gain * this.volume * 1.25;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    }

    click() {
      this.tone(420, 300, 0.04, 'sine', 0.05);
    }

    move() {
      this.tone(240, 110, 0.085, 'triangle', 0.14);
      this.tone(520, 260, 0.035, 'sine', 0.04);
    }

    capture() {
      this.tone(180, 75, 0.12, 'sawtooth', 0.09);
      this.tone(380, 140, 0.09, 'triangle', 0.12);
    }

    castle() {
      this.tone(220, 120, 0.08, 'triangle', 0.12, 0);
      this.tone(280, 140, 0.08, 'triangle', 0.12, 0.09);
    }

    check() {
      this.tone(580, 440, 0.12, 'triangle', 0.12, 0);
      this.tone(760, 520, 0.16, 'sine', 0.09, 0.07);
    }

    promote() {
      this.tone(440, 660, 0.12, 'triangle', 0.1, 0);
      this.tone(660, 880, 0.18, 'sine', 0.1, 0.09);
    }

    error() {
      this.tone(190, 140, 0.13, 'sawtooth', 0.07, 0);
      this.tone(150, 110, 0.14, 'sawtooth', 0.06, 0.09);
    }

    success() {
      this.tone(523, 523, 0.1, 'triangle', 0.09, 0);
      this.tone(659, 659, 0.12, 'triangle', 0.1, 0.08);
      this.tone(784, 784, 0.22, 'sine', 0.11, 0.16);
    }

    gameOver() {
      this.tone(330, 330, 0.18, 'triangle', 0.1, 0);
      this.tone(440, 440, 0.22, 'triangle', 0.1, 0.14);
      this.tone(554, 554, 0.36, 'sine', 0.11, 0.28);
    }
  }

  global.IconSound = new SoundFX();
})(window);
