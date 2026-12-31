// Plays the melody of a land in the menus and while one looks at the
// mountain. It stops with the start and goes on from the next line afterwards.

import type { LandId } from '../core/lands.ts';
import { createRng } from '../core/math.ts';
import { lineOf, SONGS, voicesOf, type Note } from './tunes.ts';
import { VOICES } from './voices.ts';

/** Enough for these instruments, and half of the work for a TV. */
const RATE = 24000;
/** Milliseconds between two sounds that are computed. */
const APART = 120;

export class Music {
  private readonly out: GainNode;
  private readonly echo: DelayNode;
  private readonly rng = createRng(Date.now() % 1e9);
  private readonly buffers = new Map<string, AudioBuffer>();
  private land: LandId | null = null;
  private line = 0;
  private now: GainNode | null = null;
  private next = 0;
  private worked = 0;

  constructor(private readonly ctx: AudioContext, volume: number) {
    this.out = ctx.createGain();
    this.out.gain.value = volume;
    // The other side of the valley answers.
    this.echo = ctx.createDelay(1);
    const back = ctx.createGain();
    back.gain.value = 0.24;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 1500;
    this.out.connect(ctx.destination);
    this.out.connect(this.echo);
    this.echo.connect(soft).connect(back).connect(ctx.destination);
    back.connect(this.echo);
  }

  set volume(v: number) {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  private stop(): void {
    this.now?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.16);
    this.now = null;
  }

  /** The sounds are computed one at a time, far apart: a slow TV must not stumble. */
  private ready(land: LandId): boolean {
    for (const voice of voicesOf(land)) {
      for (const midi of VOICES[voice].at) {
        if (this.buffers.has(voice + midi)) continue;
        if (performance.now() - this.worked > APART) {
          const rate = Math.min(RATE, this.ctx.sampleRate);
          const data = VOICES[voice].make(midi, rate);
          const b = this.ctx.createBuffer(1, data.length, rate);
          b.copyToChannel(data, 0);
          this.buffers.set(voice + midi, b);
          this.worked = performance.now();
        }
        return false;
      }
    }
    return true;
  }

  private play(n: Note, start: number, to: AudioNode): void {
    const { ctx } = this;
    const s = ctx.createBufferSource();
    const v = ctx.createGain();
    const base = VOICES[n.voice].at.reduce((a, b) => (Math.abs(b - n.midi) < Math.abs(a - n.midi) ? b : a));
    s.buffer = this.buffers.get(n.voice + base)!;
    s.playbackRate.value = 2 ** ((n.midi - base) / 12);
    const t = start + n.at;
    v.gain.setValueAtTime(n.gain, t);
    s.connect(v).connect(to);
    s.start(t);
    if (n.hold !== undefined) {
      v.gain.setTargetAtTime(0, t + n.hold, 0.06);
      s.stop(t + n.hold + 0.45);
    }
  }

  /** Every frame: the melody of this land, or silence. */
  frame(land: LandId | null): void {
    if (land !== this.land) {
      if (this.now) this.stop();
      if (land && this.land !== land) this.next = this.ctx.currentTime + 0.35;
      this.land = land;
    }
    if (!land) return;
    const t = this.ctx.currentTime;
    if (!this.ready(land) || t < this.next - 0.2) return;
    const song = SONGS[land];
    const start = Math.max(this.next, t + 0.05);
    const { notes, length } = lineOf(land, this.line, this.rng);
    const gain = this.ctx.createGain();
    gain.connect(this.out);
    if (!this.now) this.echo.delayTime.setValueAtTime(song.echo, start);
    this.now = gain;
    for (const n of notes) this.play(n, start, gain);
    this.line++;
    this.next = start + length + (this.line % song.form.length ? 0 : song.rest);
  }
}
