import { describe, expect, it } from 'vitest';
import { hintFor } from './brakes.ts';
import { makeHill } from './hill.ts';
import { LANDS } from './lands.ts';
import { rulesOf } from './levels.ts';
import { measure } from './limits.ts';
import { pilot } from './pilot.ts';
import { DT, ski, skier } from './ski.ts';

/** A person needs so long to answer a word on the screen, s. */
const REACTION = 0.35;

describe('the word «Brake!»', () => {
  it.each([['karpaty', 0], ['alps', 0], ['alps', 1]] as const)('comes in time in %s, level %i: who brakes only when told lands nearly every cliff', (land, level) => {
    const rules = rulesOf(level, LANDS[land]);
    let [hard, cliffs, braking, rides] = [0, 0, 0, 0];
    for (let seed = 1; seed <= 15; seed++) {
      const hill = measure(makeHill(seed, LANDS[land]), rules);
      const way = hill.way(hill.plan.routes[0]!);
      const b = skier(hill, 3);
      let shown = 0;
      while (!b.done && b.t < 120) {
        const c = pilot(b, hill, way, { eyes: true, dare: 9 }); // never brakes on their own
        shown = hintFor(b, hill, () => true) === 'brake' ? shown + DT : 0;
        c.brake = shown > REACTION;
        if (c.brake) braking += DT;
        for (const e of ski(b, c, hill, rules)) if (e.type === 'fall' && e.why === 'hard') hard++;
      }
      cliffs += way.filter((p) => p.max < 90).length;
      rides++;
    }
    expect(cliffs).toBeGreaterThan(10);
    expect(hard / cliffs).toBeLessThan(0.08);
    // And it does not nag.
    expect(braking / rides).toBeLessThan(6);
  });
});
