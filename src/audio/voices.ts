// The instruments: every one is a function that computes one sound. They come
// from the owner's earlier game (kryha); the horn and the koto are new.

import { createRng } from '../core/math.ts';

type Sound = Float32Array<ArrayBuffer>;
export const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** To the same height, without a click at either end. */
function even(out: Sound, rate: number, fade = 0.3): Sound {
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  const n = out.length;
  const tail = Math.floor(rate * fade);
  for (let i = 0; i < n; i++) out[i] = (out[i]! / (top || 1)) * Math.min(1, (n - i) / tail, i / 40);
  return out;
}

/** Karplus and Strong: noise that runs in a circle and gets softer. `passes` take the metal out of the pluck, `soft` (up to 0.5) dulls it on its way. */
function pluck(f: number, rate: number, seconds: number, passes: number, half: number, seed: number, soft = 0.5): Sound {
  const n = Math.floor(rate * seconds);
  const out = new Float32Array(n);
  const period = rate / f - soft;
  const size = Math.floor(period);
  const part = period - size;
  const line = new Float32Array(size + 1);
  const rng = createRng(seed);
  for (let i = 0; i <= size; i++) line[i] = rng() * 2 - 1;
  for (let k = 0; k < passes; k++) for (let i = 1; i <= size; i++) line[i] = (line[i]! + line[i - 1]!) / 2;
  // Without a mean: it would be heard as a thump.
  const mean = line.reduce((a, b) => a + b, 0) / line.length;
  for (let i = 0; i <= size; i++) line[i] = line[i]! - mean;
  const damp = 0.5 ** (1 / (f * half));
  let at = 0;
  let last = 0;
  for (let i = 0; i < n; i++) {
    const a = line[at]!;
    const b = line[(at + 1) % (size + 1)]!;
    const v = a + (b - a) * (1 - part);
    line[at] = (v * (1 - soft) + last * soft) * damp;
    last = v;
    out[i] = v;
    at = (at + 1) % (size + 1);
  }
  return out;
}

/** A plucked string, softened: near to a bandura heard from the other shore. Half of it is gone after 0.9 s. */
export const string = (midi: number, rate: number, seconds = 2.6): Sound => even(pluck(hertz(midi), rate, seconds, 2, 0.9, midi), rate);

/** Tsymbaly: a little hammer on two strings that are not quite in tune, bright and short. */
export function hammer(midi: number, rate: number, seconds = 1.8): Sound {
  const f = hertz(midi);
  // High strings would be gone at once if they were dulled as much as the low ones.
  const soft = Math.max(0.1, Math.min(0.5, 180 / f));
  const [a, b] = [pluck(f * 1.0009, rate, seconds, 1, 0.42, midi, soft), pluck(f * 0.9991, rate, seconds, 1, 0.42, midi + 500, soft)];
  // The hammer touches the strings one after the other.
  const late = Math.floor(rate * 0.006);
  for (let i = a.length - 1; i >= 0; i--) a[i] = a[i]! + (i >= late ? b[i - late]! : 0);
  return even(a, rate);
}

/** Sopilka: a wooden pipe, nearly a pure tone, with breath in it; the voice begins to tremble when it is held. */
export function pipe(midi: number, rate: number, seconds = 2.4): Sound {
  const f = hertz(midi);
  const n = Math.floor(rate * seconds);
  const out = new Float32Array(n);
  const rng = createRng(midi + 77);
  let phase = 0;
  let [low, band] = [0, 0];
  const w = 2 * Math.sin((Math.PI * Math.min(f * 2, rate / 7)) / rate);
  const step = (2 * Math.PI * f) / rate;
  // What fades is multiplied from sample to sample, and the overtones come from one sine and cosine: a TV is slow at both.
  const fall = (time: number): number => Math.exp(-1 / (rate * time));
  const [bendFall, riseFall, breathFall] = [fall(0.025), fall(0.028), fall(0.05)];
  let [bend, rise, puff] = [1, 1, 1];
  const [turnC, turnS] = [Math.cos((2 * Math.PI * 5.1) / rate), Math.sin((2 * Math.PI * 5.1) / rate)];
  let [tremble, across] = [0, 1];
  for (let i = 0; i < n; i++) {
    const held = Math.min(1, Math.max(0, (i / rate - 0.22) / 0.35));
    // It comes to its pitch from a little below.
    phase += step * (1 + 0.0035 * held * tremble - 0.012 * bend);
    low += w * band;
    band += w * (rng() * 2 - 1 - low - 0.5 * band);
    const [s, c] = [Math.sin(phase), Math.cos(phase)];
    const [second, third, fourth] = [2 * s * c, s * (3 - 4 * s * s), 4 * s * c * (1 - 2 * s * s)];
    out[i] = (1 - rise) * (1 + 0.07 * held * tremble) * (s + 0.2 * second + 0.1 * third + 0.02 * fourth) + band * (0.02 + 0.09 * puff);
    bend *= bendFall;
    rise *= riseFall;
    puff *= breathFall;
    const t = tremble * turnC + across * turnS;
    across = across * turnC - tremble * turnS;
    tremble = t;
  }
  return even(out, rate, 0.1);
}

/** An icicle struck with a fingernail: a small bar of glass. */
export function bell(midi: number, rate: number, seconds = 2.6): Sound {
  const f = hertz(midi);
  const n = Math.floor(rate * seconds);
  const out = new Float32Array(n);
  for (const [k, gain, half] of [[1, 1, 0.5], [2.756, 0.22, 0.16], [5.404, 0.08, 0.05], [2.003, 0.1, 0.3]] as const) {
    if (f * k > rate * 0.45) continue;
    // A point that goes round and nears the middle: its height is a sine that fades.
    const step = (2 * Math.PI * f * k) / rate;
    const fall = 0.5 ** (1 / (rate * half));
    const [c, s] = [Math.cos(step) * fall, Math.sin(step) * fall];
    let [x, y]: [number, number] = [gain, 0];
    for (let i = 0; i < n; i++) {
      out[i] = out[i]! + y;
      const next = x * c - y * s;
      y = x * s + y * c;
      x = next;
    }
  }
  return even(out, rate);
}

/** A long wooden horn: many overtones that open up slowly and close again. */
export function horn(midi: number, rate: number, seconds = 2.6): Sound {
  const f = hertz(midi);
  const n = Math.floor(rate * seconds);
  const out = new Float32Array(n);
  const step = (2 * Math.PI * f) / rate;
  const parts = [1, 0.62, 0.5, 0.3, 0.2, 0.12, 0.07];
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const open = Math.min(1, t / 0.09) * Math.exp(-t * 0.42);
    phase += step * (1 + 0.002 * Math.sin(t * 27) * Math.min(1, t) - 0.03 * Math.exp(-t * 26));
    let v = 0;
    for (let k = 0; k < parts.length; k++) v += Math.sin(phase * (k + 1)) * parts[k]! * open ** (1 + k * 0.45);
    out[i] = v * open;
  }
  return even(out, rate, 0.35);
}

/** A koto: a bright pluck that dies away quickly. */
export const koto = (midi: number, rate: number, seconds = 2.2): Sound => even(pluck(hertz(midi), rate, seconds, 0, 0.5, midi + 9, Math.max(0.12, Math.min(0.42, 150 / hertz(midi)))), rate);

export type Voice = 'string' | 'hammer' | 'pipe' | 'bell' | 'horn' | 'koto';
export const VOICES: Record<Voice, { make: (midi: number, rate: number) => Sound; /** The notes that are computed; the others are these, faster or slower. */ at: readonly number[] }> = {
  string: { make: string, at: [43, 49, 55, 61, 67, 73] },
  hammer: { make: hammer, at: [62, 67, 72, 77, 82, 87] },
  pipe: { make: pipe, at: [66, 70, 74, 78, 82] },
  bell: { make: bell, at: [67, 72, 77, 82, 87] },
  horn: { make: horn, at: [45, 50, 55, 60, 65, 70] },
  koto: { make: koto, at: [50, 55, 60, 65, 70, 75, 80] },
};
