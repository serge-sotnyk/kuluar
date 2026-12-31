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
    this.rows.push(b.x, b.y, b.d, b.th, b.e, b.air, b.down, b.squash, b.crouch, b.slip, b.vx, b.vy, b.vd, (cmd.brake ? 1 : 0) + (b.tuck ? 2 : 0));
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
