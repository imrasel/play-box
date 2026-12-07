import type { AudioEngine } from '../core/audio';
import type { WeaponId } from './logic';

// Stand-in gun and blast sounds, made in code. Step 2 replaces them with recorded CC0 sounds;
// every sound goes through this one class, so that swap touches nothing else.
export class BlasterSound {
  private noise: AudioBuffer;
  private out: GainNode;

  constructor(private engine: AudioEngine) {
    const c = engine.ctx;
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.out = c.createGain();
    this.out.gain.value = 0.8;
    this.out.connect(engine.input);
  }

  destroy() {
    this.out.disconnect();
  }

  private get now() {
    return this.engine.ctx.currentTime;
  }

  /** A slice of noise through a filter, with a fast attack and a falling tail. */
  private burst(at: number, seconds: number, level: number, type: BiquadFilterType, freq: number, endFreq = freq, q = 0.8) {
    const c = this.engine.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), at + seconds);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    src.connect(f).connect(g).connect(this.out);
    src.start(at, Math.random() * 1.5, seconds + 0.05);
  }

  /** A pitched drop: the body of a shot or the boom under an explosion. */
  private thump(at: number, from: number, to: number, seconds: number, level: number, type: OscillatorType = 'sine') {
    const c = this.engine.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + seconds);
    const g = c.createGain();
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    o.connect(g).connect(this.out);
    o.start(at);
    o.stop(at + seconds + 0.02);
  }

  shot(weapon: WeaponId) {
    this.engine.resume();
    const t = this.now;
    const v = 0.9 + Math.random() * 0.2;
    if (weapon === 'pistol') {
      this.burst(t, 0.12, 0.7 * v, 'bandpass', 2600, 900, 0.7);
      this.thump(t, 180, 60, 0.09, 0.5);
    } else if (weapon === 'mg') {
      this.burst(t, 0.09, 0.6 * v, 'bandpass', 2000, 700, 0.6);
      this.thump(t, 140, 50, 0.07, 0.55);
    } else if (weapon === 'shotgun') {
      this.burst(t, 0.35, 0.9, 'lowpass', 5000, 400, 0.5);
      this.thump(t, 110, 40, 0.25, 0.8);
      this.pump(t + 0.32);
    } else {
      this.burst(t, 0.6, 0.5, 'bandpass', 600, 2400, 1.2); // whoosh up as it leaves
      this.thump(t, 90, 45, 0.15, 0.6);
    }
    if (weapon !== 'rocket') this.casing(t + 0.28 + Math.random() * 0.1);
  }

  private pump(at: number) {
    this.burst(at, 0.05, 0.35, 'bandpass', 1800, 1800, 3);
    this.burst(at + 0.12, 0.06, 0.4, 'bandpass', 1300, 1300, 3);
  }

  /** Brass hitting the ground: two little metal pings. */
  private casing(at: number) {
    this.thump(at, 4200 + Math.random() * 800, 3800, 0.06, 0.06, 'triangle');
    this.thump(at + 0.07, 5000, 4500, 0.05, 0.035, 'triangle');
  }

  /** A bullet striking a robot's armour. */
  clang() {
    const t = this.now;
    this.burst(t, 0.06, 0.4, 'bandpass', 3200, 2200, 4);
    this.thump(t, 1700 + Math.random() * 600, 1100, 0.12, 0.08, 'square');
  }

  /** Big is 0 for a grenade up to 1 for the boss. */
  explosion(big = 0.3) {
    this.engine.resume();
    const t = this.now;
    const s = 0.7 + big * 1.6;
    this.burst(t, s, 1, 'lowpass', 3000, 120, 0.6);
    this.burst(t, 0.15, 0.6, 'highpass', 2000, 900);
    this.thump(t, 90, 28, s * 0.7, 0.9);
  }

  /** A robot's energy bolt leaving its gun. */
  bolt() {
    const t = this.now;
    this.thump(t, 1400, 300, 0.18, 0.12, 'sawtooth');
  }

  throwGrenade() {
    this.burst(this.now, 0.18, 0.25, 'bandpass', 900, 1600, 1.5);
  }

  /** Picking up a gun: the clack of a magazine going home. */
  reload() {
    const t = this.now;
    this.burst(t, 0.04, 0.5, 'bandpass', 1500, 1500, 4);
    this.burst(t + 0.09, 0.05, 0.6, 'bandpass', 2400, 2400, 5);
  }

  hurt() {
    const t = this.now;
    this.thump(t, 300, 80, 0.3, 0.4, 'square');
  }

  jump() {
    this.burst(this.now, 0.1, 0.12, 'lowpass', 600, 300);
  }
}
