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
  // Measured by the owner's bench (prototype.html); 0.05 s of tolerance.
  it.each([
    [29, [66.38, 5], [55.77, 0], [49.4, 0]],
    [54, [59.76, 1], [55.51, 0], [49.29, 0]],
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
