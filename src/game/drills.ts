// Exercises: four short slopes with plans made by hand, for the same
// generator and the same physics. About two minutes together.

import type { Hill } from '../core/hill.ts';
import { raise } from '../core/hill.ts';
import { LANDS } from '../core/lands.ts';
import type { Pass, PassType, Plan } from '../core/plan.ts';

export type DrillId = 'arcs' | 'cliff' | 'flight' | 'plan';
export const DRILLS: readonly DrillId[] = ['arcs', 'cliff', 'flight', 'plan'];

interface Draft {
  seed: number;
  end: number;
  tiers: number[];
  spines: (number | null)[];
  passes: [tier: number, x: number, type: PassType, h: number, w?: number][];
}

const DRAFTS: Record<DrillId, Draft> = {
  arcs: { seed: 11, end: 360, tiers: [], spines: [], passes: [] },
  cliff: { seed: 23, end: 330, tiers: [185], spines: [], passes: [[0, 0, 'cliff', 7.5, 60]] },
  flight: { seed: 8, end: 330, tiers: [170], spines: [], passes: [[0, 0, 'cliff', 6, 70]] },
  // The nearest pass leads to the high cliff; the farther one to an easy way round.
  plan: {
    seed: 17, end: 430, tiers: [125, 285], spines: [14],
    passes: [[0, -26, 'open', 0], [0, 78, 'cliff', 4], [1, -60, 'cliff', 9.5], [1, 86, 'open', 0]],
  },
};

/** Places to ride past in the first exercise. */
export const GATES: readonly { x: number; d: number }[] = [{ x: -26, d: 95 }, { x: 28, d: 165 }, { x: -16, d: 235 }];
/** Where one should be slow at the end of the first exercise, and how slow, m/s. */
export const SLOW = { d: 335, v: 40 / 3.6 };

export function drillHill(id: DrillId): Hill {
  const { seed, end, tiers, spines, passes } = DRAFTS[id];
  const list = passes.map(([tier, x, type, h, w], i): Pass => ({ i, tier, x, d: tiers[tier]!, type, h, w: w ?? (type === 'cliff' ? 24 : 30), max: 99, soft: 99 }));
  const plan: Plan = {
    seed, end, tiers, passes: list, spines, gain: 0,
    greedy: tiers.map((_, t) => list.find((p) => p.tier === t)!.i),
    routes: [tiers.map((_, t) => list.filter((p) => p.tier === t).pop()!.i)],
  };
  return raise(plan, { ...LANDS.karpaty, ice: [2, 3], trees: { tries: 420, from: 0.18 }, rocks: 12 });
}
