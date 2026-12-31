// How braking will end: for the red sign, for «Brake!» and for careful rivals.

import type { Hill } from './hill.ts';
import { clamp, lerp } from './math.ts';
import type { Pass } from './plan.ts';
import { speedOf, type Skier } from './ski.ts';

/**
 * With how much more speed than the sign allows one comes to the edge if one
 * brakes from here on, m/s. Above zero it is too late.
 */
export function overAtLip(b: Skier, hill: Hill, p: Pass, limit = p.max, step = 3): number {
  const { snow } = hill.land;
  const dx = p.x - b.x;
  const end = hill.lip(p.x, p.tier) - 1;
  const long = Math.max(0, end - b.d);
  let v2 = speedOf(b) ** 2;
  let y = hill.height(b.x, b.d);
  const run = Math.hypot(step, (dx / Math.max(long, 1)) * step);
  for (let s = step; s <= long; s += step) {
    const x = b.x + (dx * s) / long;
    const d = b.d + s;
    const h = hill.height(x, d);
    const ice = clamp(hill.iceAt(x, d), 0, 1);
    const path = Math.hypot(run, h - y);
    const stop = lerp(9.2, 4.2, ice) + lerp(snow.friction[0], snow.friction[1], ice) * 7.8 + lerp(snow.drag[0], snow.drag[1], ice) * v2;
    v2 = Math.max(9, v2 + 2 * (9.81 * (y - h) - stop * path));
    y = h;
  }
  return Math.sqrt(v2) - limit;
}

/** The word «Brake!» comes when braking from here on would leave only so much to spare at the edge, m/s. */
const LAST_CALL = -3;

/**
 * The hint of the easier levels: `brake` when it is the last moment for it,
 * `wall` when the way leads to a place where nobody can pass, or null.
 * `asked`: is there a hint for this pass at all?
 */
export function hintFor(b: Skier, hill: Hill, asked: (p: Pass) => boolean, call = LAST_CALL): 'brake' | 'wall' | null {
  const { tiers, passes } = hill.plan;
  if (b.air || b.down || b.done || b.tier >= tiers.length) return null;
  const long = hill.lip(b.x, b.tier) - b.d;
  if (long > 150 || long < 1) return null;
  const x = b.x + (b.vx / Math.max(b.vd, 4)) * long;
  let p: Pass | null = null;
  for (const q of passes) if (q.tier === b.tier && Math.abs(q.x - x) < q.w + 3 && (!p || Math.abs(q.x - x) < Math.abs(p.x - x))) p = q;
  if (!p) return long < 75 ? 'wall' : null;
  if (p.max > 90 || !asked(p)) return null;
  return speedOf(b) > p.max * 0.98 && overAtLip(b, hill, p) > call ? 'brake' : null;
}
