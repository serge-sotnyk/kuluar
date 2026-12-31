// A descent written down: thirty times a second everything that is needed to
// draw it. Rivals and the ghost are played from tapes, and so are the lines
// on the mountain after the finish.

import { clamp, lerp, wrap } from './math.ts';
import { DT, type Command, type Skier } from './ski.ts';

/** What can be seen of a skier at a moment. */
export interface Moving {
  x: number;
  y: number;
  d: number;
  th: number;
  e: number;
  air: number;
  down: number;
  squash: number;
  crouch: number;
  slip: number;
  vx: number;
  vy: number;
  vd: number;
  brake: boolean;
  tuck: boolean;
  /** Which ski is lost: 0 none, 1 the left, 2 the right. */
  lost: number;
}
export const nobody = (): Moving => ({ x: 0, y: 0, d: 0, th: 0, e: 0, air: 0, down: 0, squash: 0, crouch: 0, slip: 0, vx: 0, vy: 0, vd: 0, brake: false, tuck: false, lost: 0 });

/** Numbers in a frame of the tape. */
export const FIELDS = 14;
export interface Tape {
  /** Frames in a second. */
  rate: number;
  /** The time at the finish, s. */
  t: number;
  /** When there was a fall, s. */
  falls: number[];
  data: Float32Array<ArrayBuffer>;
}

const EVERY = 4;
export const RATE = Math.round(1 / DT / EVERY);

export class Recorder {
  private readonly rows: number[] = [];
  private readonly falls: number[] = [];
  private n = 0;
  private fell = 0;

  /** After every step. */
  add(b: Skier, cmd: Command): void {
    if (b.falls > this.fell) {
      this.fell = b.falls;
      this.falls.push(b.t);
    }
    if (this.n++ % EVERY) return;
    this.rows.push(b.x, b.y, b.d, b.th, b.e, b.air, b.down, b.squash, b.crouch, b.slip, b.vx, b.vy, b.vd, (cmd.brake ? 1 : 0) + (b.tuck ? 2 : 0) + b.lost * 4);
  }
  tape(t: number): Tape {
    return { rate: RATE, t, falls: this.falls, data: new Float32Array(this.rows) };
  }
}

/** The skier of a tape at this second; false after its end. */
export function play(tape: Tape, t: number, out: Moving): boolean {
  const { data, rate } = tape;
  const last = data.length / FIELDS - 1;
  if (last < 0) return false;
  const at = clamp(t * rate, 0, last);
  const i = Math.min(last, Math.floor(at));
  const p = i * FIELDS;
  const q = Math.min(last, i + 1) * FIELDS;
  const k = at - i;
  const mid = (f: number): number => lerp(data[p + f]!, data[q + f]!, k);
  out.x = mid(0);
  out.y = mid(1);
  out.d = mid(2);
  out.th = data[p + 3]! + wrap(data[q + 3]! - data[p + 3]!) * k;
  out.e = mid(4);
  out.air = data[p + 5]!;
  out.down = data[p + 6]! > 0 ? mid(6) : 0;
  out.squash = mid(7);
  out.crouch = mid(8);
  out.slip = mid(9);
  out.vx = mid(10);
  out.vy = mid(11);
  out.vd = mid(12);
  const flags = data[p + 13]!;
  out.brake = (flags & 1) > 0;
  out.tuck = (flags & 2) > 0;
  out.lost = flags >> 2;
  return t <= tape.t + 0.3;
}

/** When the skier of a tape came so far down the hill. */
export function reached(tape: Tape, d: number): number {
  const { data, rate } = tape;
  let a = 0;
  let z = data.length / FIELDS - 1;
  if (z < 0 || d >= data[z * FIELDS + 2]!) return tape.t;
  while (a < z) {
    const m = (a + z) >> 1;
    if (data[m * FIELDS + 2]! < d) a = m + 1;
    else z = m;
  }
  return a / rate;
}

/** x, y, d and the time, a point every few metres: the line on the mountain. */
export function lineOf(tape: Tape): Float32Array<ArrayBuffer> {
  const { data, rate } = tape;
  const out: number[] = [];
  const n = data.length / FIELDS;
  for (let i = 0; i < n; i++) {
    const p = i * FIELDS;
    const l = out.length;
    if (l && i < n - 1 && Math.hypot(data[p]! - out[l - 4]!, data[p + 2]! - out[l - 2]!) < 5) continue;
    out.push(data[p]!, data[p + 1]!, data[p + 2]!, i / rate);
  }
  return new Float32Array(out);
}

// ---- A tape small enough for the browser's storage ----

const SMALL_RATE = 10;
/** What is kept of a frame, and how fine: x, y, d, th, e, air, down, vx, vy, vd, and the flags with the lost ski. */
const KEPT: readonly [field: number, scale: number][] = [[0, 20], [1, 20], [2, 20], [3, 8000], [4, 30000], [5, 1000], [6, 10000], [10, 300], [11, 300], [12, 300], [13, 1]];

/** Ten frames a second in whole numbers, as text: about 15 KB a descent. */
export function pack(tape: Tape): string {
  const m = tape.data.length / FIELDS;
  const step = Math.round(tape.rate / SMALL_RATE);
  const n = Math.ceil(m / step);
  const small = new Int16Array(n * KEPT.length);
  for (let i = 0; i < n; i++) KEPT.forEach(([f, k], c) => (small[i * KEPT.length + c] = clamp(Math.round(tape.data[Math.min(m - 1, i * step) * FIELDS + f]! * k), -32767, 32767)));
  const bytes = new Uint8Array(small.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  return btoa(s);
}

/** Null when the text is damaged. */
export function unpack(text: string, t: number): Tape | null {
  try {
    const s = atob(text);
    const n = s.length / 2 / KEPT.length;
    // Its length must be the length of the descent: a piece of a tape is not a tape.
    if (!n || n !== Math.floor(n) || Math.abs(n / SMALL_RATE - t) > 1) return null;
    const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0));
    const small = new Int16Array(bytes.buffer);
    const data = new Float32Array(n * FIELDS);
    for (let i = 0; i < n; i++) KEPT.forEach(([f, k], c) => (data[i * FIELDS + f] = small[i * KEPT.length + c]! / k));
    return { rate: SMALL_RATE, t, falls: [], data };
  } catch {
    return null;
  }
}
