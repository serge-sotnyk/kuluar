import { describe, expect, it } from 'vitest';
import { BENCH } from './lands.ts';
import { makeHill, type Hill } from './hill.ts';
import { measure } from './limits.ts';
import { pilot, type Manner } from './pilot.ts';
import { BENCH_RULES, ski, skier } from './ski.ts';

/** The rivals of the test bench, as they were tuned there. */
function descend(hill: Hill, route: readonly number[], manner: Manner, x: number): { t: number; falls: number } {
  const b = skier(hill, x);
  const way = hill.way(route);
  while (!b.done && b.t < 150) ski(b, pilot(b, hill, way, manner), hill, BENCH_RULES);
  return { t: b.done || 150, falls: b.falls };
}
const byTime = (a: { t: number }, b: { t: number }): number => a.t - b.t;

describe('the control descents of the test bench', () => {
  // The bench itself (prototype.html) gives 66.38 s and 5 falls, 55.77, 49.40 on mountain 29, and 59.76 s and 1 fall,
  // 55.51, 49.29 on 54; so did this code until the new flight came (docs/decisions.md). 0.05 s of tolerance.
  it.each([
    [29, [63.34, 4], [55.76, 0], [49.4, 0]],
    [54, [56.97, 0], [55.52, 0], [49.29, 0]],
  ])('mountain %i', (seed, yurko, ksenia, dzvinka) => {
    const hill = measure(makeHill(seed, BENCH), BENCH_RULES);
    const { greedy, routes } = hill.plan;
    const got = [
      descend(hill, greedy, { dare: 1.12, tuck: true, wood: 15 }, -9),
      routes.slice(2, 9).filter((_, i) => i % 2 === 0).map((r) => descend(hill, r, { dare: 0.86, top: 25 }, -3)).sort(byTime)[1]!,
      routes.slice(0, 7).map((r) => descend(hill, r, { dare: 0.92, top: 31 }, 9)).sort(byTime)[0]!,
    ];
    [yurko, ksenia, dzvinka].forEach(([t, falls], i) => {
      expect(Math.abs(got[i]!.t - t!)).toBeLessThan(0.05);
      expect(got[i]!.falls).toBe(falls);
    });
  });

  it('gives the same descent for the same data', () => {
    const a = measure(makeHill(7, BENCH), BENCH_RULES);
    const b = measure(makeHill(7, BENCH), BENCH_RULES);
    expect(descend(a, a.plan.greedy, { dare: 1.1 }, 0)).toEqual(descend(b, b.plan.greedy, { dare: 1.1 }, 0));
  });
});
