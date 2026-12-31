// The skier: one fixed step of 1/120 s, the same for a person, a rival and a
// ghost. The numbers on the snow come from the owner's test bench
// (prototype.html); the flight is from the assignment, section 5.
// Do not change one without the control descents (ski.test.ts).

import type { Hill, Vec3 } from './hill.ts';
import { clamp, lerp, smooth, wrap } from './math.ts';
import { FIELD } from './plan.ts';

export const DT = 1 / 120;
const G = 9.81;
/** What bent knees add, m/s, if they bend within WINDOW seconds before the touch. */
export const SOFT = 3.2;
export const WINDOW = 0.42;
/** How long one slides after a fall, s. */
export const DOWN = 1.5;

/** Off the edge in an arc: how fast one goes on turning, rad/s for full edging. */
const SPIN = 1.3;
/** What the arms and shoulders do about it, rad/s², and how the turning dies away by itself, 1/s. */
const TWIST = 4;
const CALM = 0.5;
/** Skis along the way within this angle: the legs stand up to CLEAN m/s more. Then less by ASKEW for every radian. */
export const STRAIGHT = Math.PI / 18;
export const CLEAN = 1.4;
const ASKEW = 5;
/** Nobody stands with the skis across the way. */
const ACROSS = Math.PI / 3;
/** A blow after which a ski comes off, m/s. */
export const TEARS = 18;
/** On one ski: a part of the grip, and the top speed, m/s. */
const ONE_GRIP = 0.6;
const ONE_SPEED = 60 / 3.6;

/** How much more than `legs` one stands with the skis turned away by this angle. */
export const margin = (off: number): number => (off < STRAIGHT ? CLEAN * (1 - off / STRAIGHT) : -ASKEW * (off - STRAIGHT));

/** What depends on the level and the land. */
export interface Rules {
  /** The blow across the slope that the legs stand, m/s. */
  legs: number;
}
export const BENCH_RULES: Rules = { legs: 12.5 };

export interface Command {
  /** Edging, -1..1: left and right when looking down the hill. */
  e: number;
  brake: boolean;
  /** Held: crouches; let go: jumps. In the air: bends the knees. */
  hop: boolean;
}

export type FallCause = 'rock' | 'hard' | 'side' | 'tree' | 'stone';
export type SkiEvent =
  | { type: 'hop' }
  | { type: 'land'; air: number; impact: number; soft: boolean; /** The skis stood along the way. */ clean: boolean; /** Harder than the legs stand: only the skis and the knees saved it. */ saved: boolean }
  | { type: 'fall'; why: FallCause; impact: number }
  | { type: 'off' }
  | { type: 'on' }
  | { type: 'up' }
  | { type: 'tier'; tier: number; /** The pass that was used, if any. */ pass: number }
  | { type: 'end' };

/** A ski that came off: slides down by itself, sticks in the snow and waits. */
export interface Loose {
  x: number;
  d: number;
  /** Its speed, m/s; 0 when it stands in the snow. */
  v: number;
  /** Where it is going to stop. */
  toX: number;
  toD: number;
}

export interface Skier {
  x: number;
  d: number;
  y: number;
  vx: number;
  vy: number;
  vd: number;
  /** Where the skis point: 0 is straight down the hill. */
  th: number;
  /** Edging as it is, not as it is wanted. */
  e: number;
  /** Seconds in the air; 0 on the ground. */
  air: number;
  /** Turning in the air, rad/s. */
  spin: number;
  /** Seconds left of lying after a fall. */
  down: number;
  /** Seconds after getting up while nothing knocks one down. */
  safe: number;
  crouch: number;
  /** How deep the legs have just been pressed in, 0..1. */
  squash: number;
  /** Speed sideways over the skis, m/s. */
  slip: number;
  stall: number;
  /** A key that is still held from the flight does not charge a jump. */
  held: boolean;
  tuck: boolean;
  tuckAt: number;
  onRock: number;
  t: number;
  tier: number;
  falls: number;
  impact: number;
  /** Which ski is gone: 0 none, 1 the left, 2 the right; and where it is. */
  lost: number;
  loose: Loose | null;
  /** The time at the finish, or 0. */
  done: number;
}

export const skier = (hill: Hill, x = 0): Skier => ({
  x, d: 4, y: hill.height(x, 4), vx: 0, vy: 0, vd: 5, th: 0, e: 0, air: 0, spin: 0, down: 0, safe: 0, crouch: 0, squash: 0, slip: 0, stall: 0,
  held: false, tuck: false, tuckAt: -9, onRock: 0, t: 0, tier: 0, falls: 0, impact: 0, lost: 0, loose: null, done: 0,
});

export const speedOf = (b: Skier): number => Math.hypot(b.vx, b.vy, b.vd);

const n: Vec3 = [0, 1, 0];

/** One step. Returns what has happened in it; the same empty list when nothing has. */
const NOTHING: readonly SkiEvent[] = [];
export function ski(b: Skier, cmd: Command, hill: Hill, rules: Rules): readonly SkiEvent[] {
  let events: SkiEvent[] | null = null;
  const tell = (e: SkiEvent): void => void (events ??= []).push(e);
  const fall = (why: FallCause, impact = 0): void => {
    b.down = DOWN;
    b.falls++;
    b.air = 0;
    b.crouch = 0;
    tell({ type: 'fall', why, impact });
    if (impact > TEARS && !b.lost) {
      b.lost = b.falls & 1 ? 1 : 2;
      b.loose = { x: b.x, d: b.d, v: Math.max(9, Math.hypot(b.vx, b.vd) * 0.7), ...rest(b, hill) };
      tell({ type: 'off' });
    }
  };

  b.t += DT;
  b.e += (cmd.e - b.e) * DT * (Math.abs(cmd.e) > Math.abs(b.e) ? 7 : 11);
  b.squash *= 1 - 5 * DT;
  if (b.loose) chase(b, b.loose, hill, tell);
  if (b.down > 0) {
    slide(b, hill, tell);
  } else {
    if (b.safe > 0) b.safe -= DT;
    if (b.air) fly(b, cmd, hill, rules, tell, fall);
    else ride(b, cmd, hill, tell, fall);
  }
  return events ?? NOTHING;
}

type Tell = (e: SkiEvent) => void;
type Fall = (why: FallCause, impact?: number) => void;

/** Where a loose ski will stop: on this side of the next cliff, and not on a ridge. */
function rest(b: Skier, hill: Hill): { toX: number; toD: number } {
  const { tiers } = hill.plan;
  let toX = clamp(b.x + b.vx * 0.6, -FIELD + 25, FIELD - 25);
  let toD = b.d + 52;
  tiers.forEach((_, k) => {
    // Never right before a cliff: a skier has to brake there, not to look for a ski.
    const lip = hill.lip(toX, k);
    if (toD > lip - 40 && toD < lip + 24) toD = lip + 24;
  });
  toD = Math.min(toD, hill.end - 12);
  for (let i = 0; i < 12 && (hill.ridge(toX, toD) > 0.5 || hill.hit(toX, toD)); i++) toX += toX > 0 ? -4 : 4;
  return { toX, toD };
}

/** The ski runs away, waits in the snow, and if it is passed by, runs after its owner and overtakes them. */
function chase(b: Skier, s: Loose, hill: Hill, tell: Tell): void {
  if (s.v) {
    const left = s.toD - s.d;
    s.v = Math.min(s.v + 3 * DT, Math.max(7, left * 1.3));
    s.x += (s.toX - s.x) * Math.min(1, (s.v * DT) / Math.max(left, 1));
    s.d += s.v * DT;
    if (s.d >= s.toD) {
      s.d = s.toD;
      s.v = 0;
    }
  }
  if (b.down || b.done) return;
  if (Math.abs(b.d - s.d) < 2.5 && Math.abs(b.x - s.x) < 7 && !s.v) {
    b.loose = null;
    b.lost = 0;
    tell({ type: 'on' });
  } else if (!s.v && b.d > s.d + 9) {
    Object.assign(s, rest(b, hill), { v: speedOf(b) + 12 });
  }
}

/** After a fall: slides on the back and gets up. */
function slide(b: Skier, hill: Hill, tell: Tell): void {
  b.down -= DT;
  const k = 1 - 2.1 * DT;
  b.vx *= k;
  b.vd *= k;
  b.x += b.vx * DT;
  b.d += Math.max(b.vd, 1.2) * DT;
  b.y = hill.height(b.x, b.d);
  b.vy = 0;
  b.air = 0;
  if (b.down <= 0) {
    b.down = 0;
    b.th = 0;
    b.vx = 0;
    b.vd = 6;
    b.e = 0;
    b.safe = 0.9;
    tell({ type: 'up' });
  }
  progress(b, hill, tell);
}

function ride(b: Skier, cmd: Command, hill: Hill, tell: Tell, fall: Fall): void {
  hill.normal(b.x, b.d, n);
  const ice = hill.iceAt(b.x, b.d);
  const speed = speedOf(b);
  const { grip: grips, friction, drag } = hill.land.snow;
  const grip = lerp(grips[0], grips[1], ice) * (b.lost ? ONE_GRIP : 1);
  const sin = Math.sin(b.th);
  const cos = Math.cos(b.th);
  // The skis turn a little faster than the edge holds: a full press skids and brakes.
  const turn = Math.min(2.7, (grip * 1.22) / Math.max(speed, 4)) * clamp(speed / 9, 0.4, 1);
  b.th += b.e * turn * DT;
  // Skis do not go uphill; left alone at a low speed, the tips look for the slope.
  if (Math.abs(b.e) < 0.15) b.th -= Math.sign(b.th) * Math.min(Math.abs(b.th), DT * (speed < 7 ? 1.1 : 0.12) * smooth(0.25, 1.1, Math.abs(b.th)));
  b.th = clamp(b.th, -1.5, 1.5);

  // The direction of the skis on the slope.
  const rise = -(n[0] * sin + n[2] * cos) / n[1];
  const len = Math.hypot(1, rise);
  const tx = sin / len;
  const ty = rise / len;
  const td = cos / len;
  b.vy -= G * DT;
  const into = b.vx * n[0] + b.vy * n[1] + b.vd * n[2];
  if (into < 0) {
    b.vx -= into * n[0];
    b.vy -= into * n[1];
    b.vd -= into * n[2];
  }
  const f = b.vx * tx + b.vy * ty + b.vd * td;
  const lx = b.vx - f * tx;
  const ly = b.vy - f * ty;
  const ld = b.vd - f * td;
  const L = Math.hypot(lx, ly, ld);
  const angle = Math.atan2(L, Math.abs(f) + 0.01);
  b.slip = L;
  const before = speedOf(b);
  const hold = Math.min(L, (cmd.brake ? grip * 0.55 : grip) * DT);
  if (L > 1e-4) {
    b.vx -= (lx / L) * hold;
    b.vy -= (ly / L) * hold;
    b.vd -= (ld / L) * hold;
  }
  // A clean arc keeps the speed; a skid loses it.
  const after = speedOf(b);
  if (after > 0.1) {
    const k = (before - (before - after) * clamp(angle / 0.55, 0.12, 1)) / after;
    b.vx *= k;
    b.vy *= k;
    b.vd *= k;
  }
  const s = speedOf(b);
  const loss =
    (lerp(friction[0], friction[1], ice) * G * n[1] + lerp(drag[0], drag[1], ice) * s * s * (b.crouch ? 0.8 : 1) + (cmd.brake ? lerp(9.2, 4.2, ice) : 0) + angle * 3 + (b.lost ? Math.max(0, s - ONE_SPEED) * 5 : 0)) * DT;
  if (s > 0) {
    const k = Math.max(0, s - loss) / s;
    b.vx *= k;
    b.vy *= k;
    b.vd *= k;
  }
  // Stuck: pushes off down the hill.
  b.stall = s < 1.3 && !cmd.brake ? b.stall + DT : 0;
  if (b.stall > 1.6) {
    b.stall = 0;
    const q = clamp(Math.atan2(n[0], n[2]), -1.3, 1.3);
    b.th = q;
    b.vx = Math.sin(q) * 4.5;
    b.vd = Math.cos(q) * 4.5;
  }
  if (f < 0 && s > 1) b.th = wrap(b.th + Math.sign(Math.sin(Math.atan2(b.vx, b.vd) - b.th)) * 1.5 * DT);

  if (!cmd.hop) b.held = false;
  if (cmd.hop && !b.held) b.crouch = Math.min(0.45, b.crouch + DT);
  else if (b.crouch) {
    const p = 1.6 + b.crouch * 5.4;
    b.crouch = 0;
    b.vx += n[0] * p;
    b.vy += n[1] * p;
    b.vd += n[2] * p;
    b.air = DT;
    tell({ type: 'hop' });
  }
  b.x += b.vx * DT;
  b.d += b.vd * DT;
  b.y += b.vy * DT;
  const ground = hill.height(b.x, b.d);
  if (b.air || b.y - ground > 0.09 + speed * 0.004) {
    b.air ||= DT;
    b.spin = b.e * SPIN;
  } else b.y = ground;
  // Rock under the skis: a wall, not just a steep place.
  const wall = n[1] < 0.6 && !b.air && !(b.safe > 0) && hill.height(b.x - (b.vx / speed) * 0.4, b.d - (b.vd / speed) * 0.4) - hill.height(b.x + (b.vx / speed) * 0.4, b.d + (b.vd / speed) * 0.4) > 1.35;
  b.onRock = wall ? b.onRock + DT : 0;
  if (b.onRock > 0.2 && speed > 3) fall('rock');
  bump(b, hill, speed, fall);
  progress(b, hill, tell);
}

function fly(b: Skier, cmd: Command, hill: Hill, rules: Rules, tell: Tell, fall: Fall): void {
  const speed = speedOf(b);
  b.vy -= G * DT;
  b.spin += (cmd.e * TWIST - b.spin * CALM) * DT;
  b.th = wrap(b.th + b.spin * DT);
  const k = 1 - 0.012 * DT * speed;
  b.vx *= k;
  b.vd *= k;
  b.x += b.vx * DT;
  b.d += b.vd * DT;
  b.y += b.vy * DT;
  b.air += DT;
  b.crouch = 0;
  // Knees bent right before the touch take the blow; too early does not count.
  if (cmd.hop && !b.tuck) {
    b.tuck = true;
    b.tuckAt = b.t;
  }
  if (!cmd.hop && b.t - b.tuckAt > 0.1) b.tuck = false;
  const ground = hill.height(b.x, b.d);
  if (b.y <= ground) {
    hill.normal(b.x, b.d, n);
    const impact = -(b.vx * n[0] + b.vy * n[1] + b.vd * n[2]);
    const off = Math.abs(wrap(b.th - Math.atan2(b.vx, b.vd)));
    const air = b.air;
    const soft = b.tuck && b.t - b.tuckAt < WINDOW;
    b.y = ground;
    b.air = 0;
    b.tuck = false;
    b.held = true;
    b.impact = impact;
    const legs = rules.legs + (soft ? SOFT : 0);
    // Slower than a walk the way one moves means nothing.
    if (off > ACROSS && speed > 2) fall('side', impact);
    // Straight skis would have stood it: it is the turning that is to blame.
    else if (impact > legs + margin(off)) fall(impact > legs ? 'hard' : 'side', impact);
    else {
      b.vx += impact * n[0];
      b.vy += impact * n[1];
      b.vd += impact * n[2];
      b.squash = clamp(impact / 11, 0, 1);
      const keep = 1 - clamp((impact - (soft ? 10 : 7)) / 12.5, 0, 0.4);
      b.vx *= keep;
      b.vy *= keep;
      b.vd *= keep;
      if (air > 0.45) tell({ type: 'land', air, impact, soft, clean: off < STRAIGHT, saved: impact > rules.legs });
    }
  }
  bump(b, hill, speed, fall);
  progress(b, hill, tell);
}

/** Trunks and stones, and the edge of the mountain. */
function bump(b: Skier, hill: Hill, speed: number, fall: Fall): void {
  if (!b.down && !(b.safe > 0)) {
    const o = hill.hit(b.x, b.d);
    if (o && b.y - hill.height(o.thing.x, o.thing.d) < (o.tree ? 6 * o.thing.s : o.thing.s)) {
      if (speed > 3.5) fall(o.tree ? 'tree' : 'stone');
      const a = Math.atan2(b.x - o.thing.x, b.d - o.thing.d + 0.4);
      const q = o.r + 0.5;
      b.x = o.thing.x + Math.sin(a) * q;
      b.d = o.thing.d + Math.cos(a) * q;
    }
  }
  if (Math.abs(b.x) > FIELD + 30) {
    b.x = clamp(b.x, -FIELD - 30, FIELD + 30);
    b.vx *= 0.5;
  }
}

/** Bands of cliffs that are behind, and the finish. */
function progress(b: Skier, hill: Hill, tell: Tell): void {
  const { tiers, passes } = hill.plan;
  if (b.tier < tiers.length && b.d > hill.lip(b.x, b.tier)) {
    const p = passes.find((q) => q.tier === b.tier && Math.abs(b.x - q.x) < q.w + (q.type === 'chute' ? 3 : 6));
    b.tier++;
    tell({ type: 'tier', tier: b.tier, pass: p ? p.i : -1 });
  }
  if (!b.done && b.d > hill.end) {
    b.done = b.t;
    tell({ type: 'end' });
  }
}
