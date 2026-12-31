// The driver of the rivals and of every check: takes the skier down through
// the given passes and brakes in time.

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
    return { e: clamp(wrap(dir - b.th) * 2, -1, 1), brake: false, hop };
  }
  const z = (p ? hill.lip(p.x, p.tier) : hill.end) - b.d;
  const dx = (p ? p.x : 0) - b.x;
  let want = clamp(Math.atan2(dx, Math.max(16, z * 0.6)), -1.15, 1.15);
  if (p && p.type !== 'wood' && z < 20) want = clamp(dx * 0.03, -0.25, 0.25);
  // Trees and stones ahead, on both skis.
  let avoid = 0;
  let tight = false;
  const sin = Math.sin(b.th);
  const cos = Math.cos(b.th);
  for (const L of [7, 13, 20, 28]) {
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
    v = Math.min(v, Math.sqrt(limit * limit + 6.4 * Math.max(0, z - 6)));
    if (Math.abs(dx) > p.w * 0.5) v = Math.min(v, Math.max(9, Math.sqrt((12 * z * z) / (4 * Math.abs(dx)))));
    if (p.type === 'wood' && z < 50) v = Math.min(v, o.wood || 13);
  }
  if (tight) v = Math.min(v, 18);
  return { e: clamp(wrap(want - b.th) * 2.8, -1, 1), brake: speed > v, hop: false };
}
