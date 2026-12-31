// The sound of the game, all of it computed. On the snow it follows the
// physics: the wind the speed, the hiss the edges, the scrape the ice. In a
// flight there is almost silence, and then the blow. Audio starts at the first
// press, as browsers require, and sleeps while the page is hidden.

import type { LandId } from '../core/lands.ts';
import { clamp, createRng } from '../core/math.ts';
import { Music } from './music.ts';

export interface SoundSetting { on: boolean; volume: number }
export const VOLUMES = 5;

/** The ear hears loudness roughly as a power of the gain. */
const loudness = (s: SoundSetting): number => (s.on ? (s.volume / VOLUMES) ** 1.6 : 0);
/** The music stays under everything else. */
const MUSIC = 0.55;

interface Loop { filter: BiquadFilterNode; gain: GainNode }
export interface Going { speed: number; slip: number; edge: number; ice: number; air: boolean; down: boolean; brake: boolean }

export class Sound {
  ctx: AudioContext | null = null;
  private effects: GainNode | null = null;
  private setting: SoundSetting = { on: true, volume: 4 };
  private tune: SoundSetting = { on: true, volume: 3 };
  private music: Music | null = null;
  private wind: Loop | null = null;
  private hiss: Loop | null = null;
  private scrape: Loop | null = null;
  private noise: AudioBuffer | null = null;

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  configure(effects: SoundSetting, music: SoundSetting): void {
    this.setting = effects;
    this.tune = music;
    if (this.music) this.music.volume = loudness(music) * MUSIC;
    if (this.ctx && this.effects) this.effects.gain.setTargetAtTime(loudness(effects), this.ctx.currentTime, 0.03);
  }

  /** Call from a press: browsers allow sound only then. */
  unlock(): void {
    if (!this.ctx) {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return;
      try {
        this.ctx = new Context({ latencyHint: 'interactive' });
      } catch {
        return; // no audio device
      }
      this.build(this.ctx);
    }
    if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
  }

  private build(ctx: AudioContext): void {
    this.effects = ctx.createGain();
    this.effects.gain.value = loudness(this.setting);
    this.effects.connect(ctx.destination);
    const n = ctx.sampleRate * 2;
    const rng = createRng(3);
    const [low, white] = [ctx.createBuffer(1, n, ctx.sampleRate), ctx.createBuffer(1, n, ctx.sampleRate)];
    const [a, b] = [low.getChannelData(0), white.getChannelData(0)];
    let z = 0;
    for (let i = 0; i < n; i++) {
      const v = rng() * 2 - 1;
      z = 0.96 * z + v * 0.2;
      a[i] = z;
      b[i] = v;
    }
    // The seam of the loop must not click.
    const seam = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < seam; i++) a[n - seam + i] = a[n - seam + i]! * (1 - i / seam) + a[i]! * (i / seam);
    this.noise = white;
    const loop = (buffer: AudioBuffer, type: BiquadFilterType, f: number, q = 0.7): Loop => {
      const s = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      s.buffer = buffer;
      s.loop = true;
      filter.type = type;
      filter.frequency.value = f;
      filter.Q.value = q;
      gain.gain.value = 0;
      s.connect(filter).connect(gain).connect(this.effects!);
      s.start();
      return { filter, gain };
    };
    this.wind = loop(low, 'bandpass', 300, 0.6);
    this.hiss = loop(white, 'bandpass', 2400, 0.6);
    this.scrape = loop(white, 'bandpass', 5200, 2.5);
  }

  /** Every frame of a ride; null: nobody rides. */
  frame(g: Going | null): void {
    const { ctx, wind, hiss, scrape } = this;
    if (!ctx || !wind || !hiss || !scrape) return;
    const t = ctx.currentTime;
    const set = (l: Loop, gain: number, f: number, soft: number): void => {
      l.gain.gain.setTargetAtTime(gain, t, soft);
      l.filter.frequency.setTargetAtTime(f, t, soft);
    };
    if (!g) {
      for (const l of [wind, hiss, scrape]) l.gain.gain.setTargetAtTime(0, t, 0.12);
      return;
    }
    const v = g.speed;
    const gust = 0.85 + 0.15 * Math.sin(performance.now() / 610) + 0.1 * Math.sin(performance.now() / 233);
    // In the air it becomes quiet: that is how one hears the height.
    set(wind, clamp((v / 30) ** 2 * 0.58, 0, 0.8) * gust * (g.air ? 0.38 : 1), 170 + v * 26, g.air ? 0.12 : 0.08);
    const ground = g.air ? 0 : 1;
    const cut = clamp(g.slip * 0.09 + g.edge * v * 0.008 + (g.brake ? Math.min(v, 14) * 0.02 : 0), 0, 0.42);
    const lying = g.down ? clamp(v * 0.03, 0, 0.3) : 0;
    set(hiss, ground * (clamp(v * 0.0035, 0, 0.1) + cut * (1 - g.ice * 0.7) + lying), 1500 + v * 45 + g.slip * 120, 0.035);
    // Ice under the edge: a dry rattle.
    const rattle = 0.7 + 0.3 * Math.sin(performance.now() / 11) * Math.sin(performance.now() / 17);
    set(scrape, ground * g.ice * (0.02 + cut * 0.75) * clamp(v / 8, 0, 1) * rattle, 3600 + v * 90, 0.025);
  }

  /** One soft tone; `to`: slides to another pitch. */
  ping(f: number, volume: number, length: number, type: OscillatorType = 'sine', delay = 0, to = 0): void {
    const { ctx, effects } = this;
    if (!ctx || !effects || !this.setting.on || ctx.state === 'closed') return;
    const o = ctx.createOscillator();
    const v = ctx.createGain();
    const t = ctx.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(volume, t + 0.003);
    v.gain.exponentialRampToValueAtTime(1e-4, t + length);
    o.connect(v).connect(effects);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  /** A short breath of noise. */
  puff(f: number, volume: number, length: number, delay = 0): void {
    const { ctx, effects, noise } = this;
    if (!ctx || !effects || !noise || !this.setting.on) return;
    const s = ctx.createBufferSource();
    const q = ctx.createBiquadFilter();
    const v = ctx.createGain();
    const t = ctx.currentTime + delay;
    s.buffer = noise;
    q.type = 'bandpass';
    q.frequency.value = f;
    q.Q.value = 0.7;
    v.gain.setValueAtTime(volume, t);
    v.gain.exponentialRampToValueAtTime(1e-4, t + length);
    s.connect(q).connect(v).connect(effects);
    s.start(t, Math.random());
    s.stop(t + length + 0.02);
  }

  /** A long horn that is blown: a note grows, holds and lets go. */
  private blow(f: number, at: number, length: number, volume: number, from = f): void {
    const { ctx, effects } = this;
    if (!ctx || !effects || !this.setting.on) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const q = ctx.createBiquadFilter();
    const v = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.09, length * 0.3));
    q.type = 'lowpass';
    q.Q.value = 1.2;
    q.frequency.setValueAtTime(f * 1.4, t);
    q.frequency.linearRampToValueAtTime(f * 4.2, t + length * 0.35);
    q.frequency.linearRampToValueAtTime(f * 1.6, t + length);
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(volume, t + Math.min(0.12, length * 0.3));
    v.gain.setValueAtTime(volume, t + length * 0.7);
    v.gain.linearRampToValueAtTime(0, t + length);
    o.connect(q).connect(v).connect(effects);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  /** The countdown: every land has its own voice. It takes as long as the three beats. */
  start(land: LandId): void {
    if (land === 'karpaty') {
      // A trembita: only the notes that a pipe without holes has.
      const f = 116.5;
      for (const [n, at, long] of [[2, 0, 0.5], [3, 0.5, 0.28], [4, 0.78, 0.75], [3, 1.53, 0.2], [4, 1.73, 0.18], [5, 1.91, 0.75]] as const) this.blow(f * n, at, long, 0.22, f * (n - 0.3));
    } else if (land === 'alps') {
      const f = 87.3;
      for (const [n, at, long] of [[4, 0, 0.62], [5, 0.7, 0.62], [6, 1.4, 0.5], [8, 2, 0.8]] as const) this.blow(f * n, at, long, 0.18);
      for (let i = 0; i < 4; i++) this.ping(1180 + (i % 2) * 260, 0.03, 0.5, 'triangle', 0.1 + i * 0.45);
    } else if (land === 'japan') {
      for (const [at, k] of [[0, 1], [0.7, 1], [1.4, 1], [1.75, 0.6], [2.1, 1.3]] as const) {
        this.ping(95, 0.27 * k, 0.5, 'sine', at, 58);
        this.puff(300, 0.12 * k, 0.12, at);
      }
    } else {
      // Far away somebody's dogs are impatient too.
      for (const [f, at, long] of [[392, 0, 0.75], [466, 0.55, 0.9], [440, 1.3, 0.95]] as const) this.blow(f, at, long, 0.1, f * 0.72);
    }
  }

  beat(last: boolean): void {
    this.ping(last ? 880 : 440, last ? 0.12 : 0.08, last ? 0.5 : 0.16, 'triangle');
  }

  hop(): void {
    this.puff(1500, 0.3, 0.16);
  }

  /** The skis touch the snow again. `how`: 0 a hop .. 1 as hard as the legs stand. */
  land(how: number, clean: boolean): void {
    const k = clamp(how, 0.1, 1);
    this.ping(130, 0.6 * k, 0.26, 'sine', 0, 48);
    this.puff(520, 0.6 * k, 0.28);
    this.puff(3000, 0.12 * k, 0.3, 0.02);
    if (clean) this.ping(1320, 0.05, 0.5, 'sine', 0.05);
  }

  /** Down in the snow: a soft, long, slightly silly tumble. */
  fall(why: string): void {
    if (why === 'tree') {
      this.ping(210, 0.35, 0.12, 'triangle', 0, 120);
      // Snow comes down from the branches a moment later.
      this.puff(2400, 0.22, 0.7, 0.32);
    } else if (why === 'stone' || why === 'rock') this.ping(320, 0.25, 0.09, 'square', 0, 160);
    this.ping(150, 0.4, 0.3, 'sine', 0, 45);
    for (let i = 0; i < 5; i++) this.puff(900 - i * 90, 0.34 - i * 0.05, 0.22, i * 0.13);
    this.ping(300, 0.08, 0.55, 'sine', 0.12, 110);
  }

  /** The binding lets go, and the ski whistles away. */
  off(): void {
    this.ping(1900, 0.2, 0.05, 'square');
    this.ping(1200, 0.15, 0.06, 'square', 0.05);
    this.ping(500, 0.07, 0.9, 'sine', 0.15, 1500);
  }
  on(): void {
    this.ping(1300, 0.18, 0.05, 'square');
    this.ping(1800, 0.16, 0.05, 'square', 0.09);
    this.ping(784, 0.08, 0.4, 'sine', 0.15);
  }

  band(place: number): void {
    this.ping(place === 1 ? 784 : 587, 0.08, 0.3, 'sine');
    if (place === 1) this.ping(1175, 0.045, 0.45, 'sine', 0.09);
  }

  finish(place: number): void {
    const tones = place === 1 ? [392, 523, 659, 784, 1047] : place < 4 ? [392, 494, 587] : [392, 349, 294];
    tones.forEach((f, i) => this.ping(f, 0.14, 1.1, 'triangle', i * 0.13));
  }

  /** The melody of this land, or silence. */
  play(land: LandId | null): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.music && (!land || !this.tune.on)) return;
    this.music ??= new Music(this.ctx, loudness(this.tune) * MUSIC);
    this.music.frame(this.tune.on ? land : null);
  }

  ui(kind: 'move' | 'press' | 'back' | 'flag' | 'no'): void {
    if (kind === 'move') this.ping(620, 0.025, 0.05);
    else if (kind === 'flag') {
      this.puff(1200, 0.08, 0.06);
      this.ping(990, 0.06, 0.2, 'triangle', 0.03);
    } else if (kind === 'no') this.ping(180, 0.12, 0.18, 'triangle', 0, 130);
    else this.ping(kind === 'press' ? 520 : 390, 0.05, 0.09, 'triangle');
  }
}
