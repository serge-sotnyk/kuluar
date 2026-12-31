// The number on the sign beside a cliff: the fastest speed that still lands.
// Measured by jumping, with the same laws as in the race.

import { type Hill, type Vec3 } from './hill.ts';
import { ski, skier, SOFT, type Command, type Rules } from './ski.ts';

const STILL: Command = { e: 0, brake: false, hop: false };

/** Fills in `max` and `soft` of every pass. */
export function measure(hill: Hill, rules: Rules): Hill {
  const n: Vec3 = [0, 1, 0];
  for (const p of hill.plan.passes) {
    p.max = p.soft = 99;
    if (p.type !== 'cliff') continue;
    let max = 0;
    let soft = 0;
    for (let v = 7; v <= 36 && !(max && soft); v++) {
      const b = skier(hill, p.x);
      b.d = hill.lip(p.x, p.tier) - 9;
      b.y = hill.height(b.x, b.d);
      hill.normal(b.x, b.d, n);
      const l = Math.hypot(n[1], n[2]);
      b.vd = (v * n[1]) / l;
      b.vy = (-v * n[2]) / l;
      b.tier = 9;
      let hit = 0;
      for (let i = 0; i < 600 && !hit; i++) for (const e of ski(b, STILL, hill, rules)) {
        if (e.type === 'land') hit = e.impact;
        if (e.type === 'fall') hit = e.impact || 99;
      }
      if (!max && hit > rules.legs - 0.25) max = v - 1;
      if (!soft && hit > rules.legs + SOFT - 0.25) soft = v - 1;
    }
    p.max = max || 99;
    p.soft = soft || 99;
  }
  return hill;
}
