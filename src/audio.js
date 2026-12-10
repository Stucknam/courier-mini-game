export class AudioManager {
  constructor() {
    this.context = null;
    this.muted = false;
    this.spinTimers = [];
  }

  unlock() {
    if (!this.context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      this.context = new AudioContextClass();
    }
    if (this.context.state === 'suspended') {
      this.context.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) this.clearSpinTimers();
  }

  tone(frequency, duration, { type = 'sine', volume = 0.04, delay = 0, endFrequency = null } = {}) {
    if (this.muted || !this.context) return;

    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.015, duration / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  collect() {
    this.tone(520, 0.1, { volume: 0.045 });
    this.tone(780, 0.16, { volume: 0.04, delay: 0.075 });
  }

  hit() {
    this.tone(145, 0.24, { type: 'sawtooth', volume: 0.045, endFrequency: 72 });
    this.tone(82, 0.2, { type: 'square', volume: 0.025, delay: 0.025 });
  }

  finish() {
    [523, 659, 784, 1047].forEach((frequency, index) => {
      this.tone(frequency, 0.34, { volume: 0.04, delay: index * 0.1 });
    });
  }

  spin() {
    this.clearSpinTimers();
    for (let index = 0; index < 22; index += 1) {
      const delay = index * 70 + index * index * 5;
      const timer = window.setTimeout(() => {
        this.tone(260 + (index % 2) * 45, 0.035, { type: 'square', volume: 0.012 });
      }, delay);
      this.spinTimers.push(timer);
    }
  }

  prize() {
    this.clearSpinTimers();
    [392, 523, 659, 784].forEach((frequency, index) => {
      this.tone(frequency, 0.3, { volume: 0.035, delay: index * 0.075 });
    });
  }

  clearSpinTimers() {
    this.spinTimers.forEach((timer) => window.clearTimeout(timer));
    this.spinTimers = [];
  }
}
