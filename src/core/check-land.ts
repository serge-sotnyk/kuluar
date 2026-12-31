// What must hold on every mountain of a land. Each land has a test file of
// its own, so that they run at the same time.

import { describe, expect, it } from 'vitest';
import { makeHill } from './hill.ts';
import { LANDS, type LandId } from './lands.ts';
import { rulesOf } from './levels.ts';
import { measure } from './limits.ts';
import { descend, LONGEST, rideOf, RIVALS } from './rivals.ts';
import type { Manner } from './pilot.ts';
import { ski, skier } from './ski.ts';

const MANY = 200;

export function checkLand(id: LandId): void {
  describe(`${MANY} mountains of ${id}`, () => {
    const land = LANDS[id];
    const rules = rulesOf(1, land);
    const hands: Manner = { eyes: true, dare: 0.94, tuck: true };
    const slow: Manner[] = [{ eyes: true, dare: 0.8, top: 21, wood: 11 }, { eyes: true, dare: 0.75, top: 14, wood: 8 }];
    const rows = Array.from({ length: MANY }, (_, i) => {
      const hill = measure(makeHill(i + 1, land), rules);
      const { plan } = hill;
      const near = descend(hill, rules, plan.greedy, hands, 3);
      const planned = plan.routes.slice(0, 3).map((r) => descend(hill, rules, r, hands, 3));
      let careful = Infinity;
      for (const manner of slow) {
        for (const r of [...plan.routes.slice(0, 5), plan.greedy]) {
          if (!careful) break;
          const got = descend(hill, rules, r, manner, 3);
          if (got.t < LONGEST) careful = Math.min(careful, got.falls);
        }
      }
      // The most careless one everywhere, the others in turn; `npm run rides` sends all six down every mountain.
      const rivals = [RIVALS[0]!, RIVALS[1 + (i % (RIVALS.length - 1))]!].map((id, k) => rideOf(hill, rules, 1, id, k, i % 2).tape.t);
      // Somebody who presses nothing at all: no hollow and no wall may hold them.
      const idle = skier(hill, 3);
      while (!idle.done && idle.t < LONGEST) ski(idle, { e: 0, brake: false, hop: false }, hill, rules);
      // Somewhere to go from every pass: on the same side of the ridge below it there is another pass.
      const ends = plan.passes.filter((p) => {
        const s = plan.spines[p.tier];
        return p.tier < plan.tiers.length - 1 && s != null && !plan.passes.some((q) => q.tier === p.tier + 1 && (q.x - s) * (p.x - s) > 0);
      });
      return { seed: i + 1, gain: near.t - Math.min(...planned.map((q) => q.t)), slowest: Math.max(idle.done || LONGEST, near.t, ...rivals, ...planned.map((q) => q.t)), careful, ends: ends.length };
    });

    it('rewards a thought-out way', () => {
      const gains = rows.map((r) => r.gain).sort((a, b) => a - b);
      expect(gains[MANY / 2]).toBeGreaterThanOrEqual(5);
    });
    it('lets everybody come down', () => {
      expect(rows.filter((r) => r.slowest >= LONGEST).map((r) => r.seed)).toEqual([]);
    });
    it('has no dead ends', () => {
      expect(rows.filter((r) => r.ends).map((r) => r.seed)).toEqual([]);
    });
    it('can always be ridden carefully without a fall', () => {
      expect(rows.filter((r) => r.careful).map((r) => r.seed)).toEqual([]);
    });
  });
}
