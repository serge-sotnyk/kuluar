// The driver of the rivals and of every check: takes the skier down through
// the given passes and brakes in time.

import { overAtLip } from './brakes.ts';
import type { Hill } from './hill.ts';
import { clamp, wrap } from './math.ts';
import type { Pass } from './plan.ts';
import { speedOf, type Command, type Skier } from './ski.ts';

export interface Manner {
  /** The top speed, m/s. */
  top?: number;
  /** What part of the limit is taken: above 1 is too fast. */
  dare?: number;
  /** The speed in a forest, m/s. */
  wood?: number;
  /** Bends the knees before the touch. */
  tuck?: boolean;
  /** Looks for a gap between the trees well ahead, instead of dodging the next one. */
  eyes?: boolean;
  /** Lets the turning in the air be as it is. */
  loose?: boolean;
}

const TURNS = [0, 0.1, -0.1, 0.22, -0.22, 0.36, -0.36, 0.54, -0.54, 0.78, -0.78, 1.05, -1.05];

/** The direction near `want` with the longest free way, and how long it is, metres. */
function gap(b: Skier, hill: Hill, want: number, speed: number): { a: number; free: number } {
  const reach = 9 + speed * 1.5;
  const trees = hill.ahead(b.x, b.d, reach);
  if (!trees.length) return { a: want, free: reach };
  let best = { a: want, free: 0 };
  let least = Infinity;
  for (const turn of TURNS) {
    const a = clamp(want + turn, -1.35, 1.35);
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    // One does not turn at once: for the time of the turn the skis go on as they went.
    const late = Math.min(1, Math.abs(a - b.th)) * speed * 0.42;
    const ox = b.x + Math.sin(b.th) * late;
    const od = b.d + Math.cos(b.th) * late;
    let free = reach;
    for (const o of trees) {
      const dx = o.thing.x - ox;
      const dd = o.thing.d - od;
      const along = dx * sin + dd * cos;
      if (along > -1 && along < free && Math.abs(dx * cos - dd * sin) < o.r + 1.45) free = Math.max(0, along);
      // What stands on the way of the turn itself.
      const nx = o.thing.x - b.x;
      const nd = o.thing.d - b.d;
      const l = nx * Math.sin(b.th) + nd * Math.cos(b.th);
      if (l > 0 && l < late && Math.abs(nx * Math.cos(b.th) - nd * Math.sin(b.th)) < o.r + 1.3) free = Math.min(free, l);
    }
    const cost = Math.abs(turn) * 0.9 + Math.abs(a - b.th) * 0.25 + (1 - free / reach) * 3.2;
    if (cost < least) [least, best] = [cost, { a, free }];
  }
  return best;
}

export function pilot(b: Skier, hill: Hill, route: readonly Pass[], o: Manner): Command {
  const p = route[b.tier];
  const speed = speedOf(b);
  const dir = Math.atan2(b.vx, b.vd);
  if (b.air) {
    let hop = false;
    if (o.tuck) {
      const k = 0.2;
      hop = (b.y + b.vy * k - 4.9 * k * k - hill.height(b.x + b.vx * k, b.d + b.vd * k) < 0 && b.vy < 0) || b.tuck;
    }
    // Stops the turning so that the skis come to stand along the way.
    return { e: o.loose ? 0 : clamp(wrap(dir - b.th) * 4.5 - b.spin * 1.9, -1, 1), brake: false, hop };
  }
  let z = (p ? hill.lip(p.x, p.tier) : hill.end) - b.d;
  let dx = (p ? p.x : 0) - b.x;
  if (b.loose && b.loose.toD > b.d + 2 && b.loose.toD < b.d + z) {
    z = b.loose.toD - b.d;
    dx = b.loose.toX - b.x;
    return { e: clamp(wrap(clamp(Math.atan2(dx, Math.max(3, z * 0.7)), -1.15, 1.15) - b.th) * 2.8, -1, 1), brake: speed > 15, hop: false };
  }
  let want = clamp(Math.atan2(dx, Math.max(16, z * 0.6)), -1.15, 1.15);
  if (p && p.type !== 'wood' && z < 20) want = clamp(dx * 0.03, -0.25, 0.25);
  // Trees and stones ahead, on both skis.
  let avoid = 0;
  let tight = false;
  const sin = Math.sin(b.th);
  const cos = Math.cos(b.th);
  let slow = 99;
  if (o.eyes) {
    const g = gap(b, hill, want, speed);
    if (g.free < 9 + speed * 1.5) slow = Math.max(8, Math.sqrt(36 + 9 * g.free));
    want = g.a;
  } else for (const L of [7, 13, 20, 28]) {
    for (const s of [0, -1.7, 1.7]) {
      const q = hill.hit(b.x + sin * L + s, b.d + cos * L);
      if (!q) continue;
      tight = true;
      avoid += (q.thing.x > b.x + sin * L ? -1 : 1) * (1.15 - L / 36);
    }
  }
  want = clamp(want + avoid * 0.6, -1.3, 1.3);
  let v = o.top || 40;
  if (p) {
    const limit = (o.tuck ? p.soft : p.max) * (o.dare || 0.94);
    if (!o.eyes) v = Math.min(v, Math.sqrt(limit * limit + 6.4 * Math.max(0, z - 6)));
    else if (limit < 40 && z < 150 && overAtLip(b, hill, p, limit, 7) > -0.4) v = z < 12 ? limit : 6; // on ice the brakes may not win at all: then at least slowly
    if (Math.abs(dx) > p.w * 0.5) v = Math.min(v, Math.max(9, Math.sqrt((12 * z * z) / (4 * Math.abs(dx)))));
    if (p.type === 'wood' && z < 50) v = Math.min(v, o.wood || 13);
  }
  v = Math.min(v, tight ? 18 : slow);
  return { e: clamp(wrap(want - b.th) * 2.8, -1, 1), brake: speed > v, hop: false };
}
