// Synthesised sound for Golden Hour Cup — no audio files, everything is
// built from oscillators and filtered noise through one WebAudio context.
// The context is created on the first user gesture; screenshot scenes run
// silent, so a headless render never has to touch audio at all.
export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
    this.master = null;
  }

  /** Create (or resume) the audio context. Call from a user gesture. */
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.context.destination);
    } catch {
      this.context = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  /** A short filtered-noise burst, shaped by an envelope. */
  noise({ duration, from, to, type = 'bandpass', gain = 0.4, at = 0 }) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const start = ctx.currentTime + at;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, start);
    if (to !== undefined) filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + duration);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter).connect(envelope).connect(this.master);
    source.start(start);
    source.stop(start + duration);
  }

  /** A pure tone with a pitch slide and an envelope. */
  tone({ frequency, to, duration, type = 'sine', gain = 0.3, at = 0 }) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const start = ctx.currentTime + at;
    const oscillator = ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (to !== undefined) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, to), start + duration);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(envelope).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  /** Boot thump: a low sine drop plus a click of noise. */
  kick(power = 0.5) {
    this.tone({ frequency: 150, to: 55, duration: 0.12, type: 'sine', gain: 0.25 + power * 0.45 });
    this.noise({ duration: 0.06, from: 900, to: 200, gain: 0.12 + power * 0.15 });
  }

  /** A soft pass tap. */
  pass() {
    this.tone({ frequency: 210, to: 120, duration: 0.08, type: 'triangle', gain: 0.2 });
  }

  /** A referee whistle: two sharp blasts, or one long blast at full time. */
  whistle(blasts = 2) {
    for (let i = 0; i < blasts; i += 1) {
      const at = i * 0.28;
      this.tone({ frequency: 2350, duration: 0.22, type: 'square', gain: 0.09, at });
      this.tone({ frequency: 2480, duration: 0.22, type: 'square', gain: 0.06, at });
    }
  }

  /** Crowd roar that swells, holds, then fades — the goal sound. */
  cheer() {
    this.noise({ duration: 2.4, from: 500, to: 1400, type: 'bandpass', gain: 0.5 });
    this.noise({ duration: 1.8, from: 300, to: 900, type: 'lowpass', gain: 0.25, at: 0.1 });
    this.tone({ frequency: 392, duration: 0.5, type: 'sawtooth', gain: 0.05, at: 0.05 });
    this.tone({ frequency: 523, duration: 0.5, type: 'sawtooth', gain: 0.05, at: 0.05 });
  }

  /** A dull thud when the ball hits a post or the woodwork. */
  post() {
    this.tone({ frequency: 320, to: 140, duration: 0.16, type: 'triangle', gain: 0.35 });
    this.noise({ duration: 0.08, from: 1400, to: 500, gain: 0.15 });
  }

  /** A tiny UI click for menu buttons. */
  click() {
    this.tone({ frequency: 660, to: 880, duration: 0.06, type: 'sine', gain: 0.15 });
  }
}
