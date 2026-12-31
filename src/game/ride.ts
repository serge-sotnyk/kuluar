// One descent of a person: the countdown, the clock, the steps of the
// physics between two frames, and the others who are played from tapes.

import type { Hill } from '../core/hill.ts';
import { clamp, lerp, wrap } from '../core/math.ts';
import { DT, ski, skier, STRAIGHT, WINDOW, type Command, type Rules, type SkiEvent, type Skier } from '../core/ski.ts';
import { nobody, play, reached, Recorder, type Moving, type Tape } from '../core/tape.ts';

/** The countdown: three beats. */
export const BEAT = 0.7;
const WAIT = 3 * BEAT;
/** In a high flight the time runs a little slower. */
const SLOW = 0.62;
/** After the finish one slides on a little, s. */
const COAST = 1.5;

export type RideEvent = SkiEvent | { type: 'beat'; left: number };

export interface Standing {
  /** From 1. */
  place: number;
  /** Who is nearest ahead, or behind if nobody is ahead: the number of the rival. */
  rival: number;
  /** Seconds: positive when that rival is ahead. */
  gap: number;
}

export class Ride {
  readonly b: Skier;
  /** The person between two steps of the physics, for the picture. */
  readonly me: Moving = nobody();
  readonly others: (Moving | null)[];
  wait = WAIT;
  private readonly recorder = new Recorder();
  private readonly before = { x: 0, y: 0, d: 0, th: 0 };
  private pace = 1;
  private left = 0;
  private coast = COAST;
  private cmd: Command = { e: 0, brake: false, hop: false };

  /** `rivals`: tapes; the last of them may be the ghost, who has no place in the race. */
  constructor(readonly hill: Hill, readonly rules: Rules, readonly rivals: readonly Tape[], readonly ghost: Tape | null, x = 3) {
    this.b = skier(hill, x);
    this.others = [...rivals, ...(ghost ? [ghost] : [])].map(() => nobody());
    this.keep();
    this.show();
  }

  get over(): boolean {
    return this.b.done > 0 && this.coast <= 0;
  }
  get speed(): number {
    return Math.hypot(this.b.vx, this.b.vy, this.b.vd);
  }

  private keep(): void {
    const { b, before } = this;
    before.x = b.x;
    before.y = b.y;
    before.d = b.d;
    before.th = b.th;
  }

  /** `command` is asked before every step: a bot may drive too. */
  frame(dt: number, command: () => Command): RideEvent[] {
    const events: RideEvent[] = [];
    if (this.wait > 0) {
      const was = Math.ceil(this.wait / BEAT);
      this.wait -= dt;
      const now = Math.max(0, Math.ceil(this.wait / BEAT));
      if (now < was) events.push({ type: 'beat', left: now });
      this.show();
      return events;
    }
    const { b, hill } = this;
    const high = b.air > 0.12 && b.y - hill.height(b.x, b.d) > 1.6;
    this.pace += ((high ? SLOW : 1) - this.pace) * (1 - Math.exp(-dt * 9));
    this.left += dt * this.pace;
    if (b.done) this.coast -= dt;
    while (this.left >= DT) {
      this.left -= DT;
      this.keep();
      // Behind the finish the skier turns out and stops by themself.
      this.cmd = b.done ? { e: b.x > 0 ? -0.7 : 0.7, brake: true, hop: false } : command();
      const done = b.done > 0;
      const got = ski(b, this.cmd, hill, this.rules);
      if (!done) this.recorder.add(b, this.cmd);
      if (!done || got.some((e) => e.type === 'fall' || e.type === 'up')) events.push(...got);
    }
    this.show();
    return events;
  }

  private show(): void {
    const { b, before, me } = this;
    const k = clamp(this.left / DT, 0, 1);
    me.x = lerp(before.x, b.x, k);
    me.y = lerp(before.y, b.y, k);
    me.d = lerp(before.d, b.d, k);
    me.th = before.th + wrap(b.th - before.th) * k;
    me.e = b.e;
    me.air = b.air;
    me.down = b.down;
    me.squash = b.squash;
    me.crouch = b.crouch;
    me.slip = b.slip;
    me.vx = b.vx;
    me.vy = b.vy;
    me.vd = b.vd;
    me.brake = this.cmd.brake;
    me.tuck = b.tuck;
    me.lost = b.lost;
    const t = b.t + this.left - DT;
    [...this.rivals, ...(this.ghost ? [this.ghost] : [])].forEach((tape, i) => play(tape, Math.max(0, t), this.others[i]!));
  }

  /** Where one is in the race: by the time at which the others were at this height. */
  standing(): Standing {
    const { b } = this;
    const now = b.done || b.t;
    const gaps = this.rivals.map((tape, rival) => ({ rival, gap: now - reached(tape, b.d) }));
    const ahead = gaps.filter((g) => g.gap > 0).sort((p, q) => p.gap - q.gap);
    const behind = gaps.filter((g) => g.gap <= 0).sort((p, q) => q.gap - p.gap);
    const near = ahead[0] ?? behind[0] ?? { rival: -1, gap: 0 };
    return { place: ahead.length + 1, ...near };
  }

  /** Where and when the flight will end, or null when it is not worth telling. */
  landing(): { x: number; d: number; dir: number; time: number; now: boolean } | null {
    const { b, hill } = this;
    if (b.air < 0.1 || b.down) return null;
    const step = 0.03;
    let { x, y, d, vx, vy, vd } = b;
    const from = y - hill.height(x, d);
    let time = 0;
    while (time < 4 && (y > hill.height(x, d) || !time)) {
      vy -= 9.81 * step;
      const k = 1 - 0.012 * step * Math.hypot(vx, vy, vd);
      vx *= k;
      vd *= k;
      x += vx * step;
      d += vd * step;
      y += vy * step;
      time += step;
    }
    if (from < 1 && time < 0.35) return null;
    return { x, d, dir: Math.atan2(vx, vd), time, now: time < WINDOW };
  }

  /** How well the skis stand along the way in the air: 1 exactly, 0 not at all. */
  straight(): number {
    const { b } = this;
    return b.air > 0.1 ? clamp(1.5 - Math.abs(wrap(b.th - Math.atan2(b.vx, b.vd))) / STRAIGHT, 0, 1) : 0;
  }

  tape(): Tape {
    return this.recorder.tape(this.b.done || this.b.t);
  }
}
