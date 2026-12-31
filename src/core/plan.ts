// The plan of a mountain: bands of cliffs with two to four passes in each,
// and rocky ridges between the bands that cannot be crossed. Plans are thrown
// away until a thought-out way beats "always the nearest pass": this is the
// heart of the game.

import type { Land } from './lands.ts';
import { createRng, lerp } from './math.ts';

export type PassType = 'cliff' | 'chute' | 'wood' | 'open';

export interface Pass {
  /** Its number on this mountain. */
  i: number;
  tier: number;
  x: number;
  d: number;
  type: PassType;
  /** The height of a cliff, metres; 0 for everything else. */
  h: number;
  /** Half of the width. */
  w: number;
  /** The fastest speed that still lands, m/s; with bent knees in `soft`. 99: any. Filled in by limits.ts. */
  max: number;
  soft: number;
}

export interface Plan {
  seed: number;
  /** Where the finish is, metres down the hill. */
  end: number;
  /** About where every band lies. */
  tiers: number[];
  passes: Pass[];
  /** The ridge below every band but the last, or null. */
  spines: (number | null)[];
  /** The way of someone who always takes the nearest pass. */
  greedy: number[];
  /** Thought-out ways, the best first. */
  routes: number[][];
  /** By how many seconds the best way should beat the nearest pass (an estimate of the plan, not a measurement). */
  gain: number;
}

export const FIELD = 195;
export const END = 890;
const TIERS = [125, 280, 435, 590, 745];
const WIDTH: Record<PassType, number> = { cliff: 22, chute: 8, wood: 32, open: 26 };

/** The speed that a cliff of so many metres allows, m/s. */
const ALLOWS = [99, 99, 99, 99, 34, 29, 23, 20, 17, 16, 15];

/** Seconds that a pass costs. */
export const passCost = (p: Pick<Pass, 'type' | 'h'>): number =>
  p.type === 'cliff' ? Math.max(0, 30 - lerp(ALLOWS[p.h | 0]!, ALLOWS[Math.min(10, (p.h | 0) + 1)]!, p.h % 1)) * 0.13 : p.type === 'wood' ? 3.4 : p.type === 'chute' ? 1 : 0;

/** Seconds that the way across from one pass to the next costs; a ridge between them forbids it. */
export const moveCost = (from: number, to: number, spine: number | null): number => {
  const q = Math.max(0, Math.abs(from - to) - 25);
  return q * 0.05 + q * q * 0.00042 + (spine !== null && (from - spine) * (to - spine) < 0 ? 60 : 0);
};

const half = (x: number): number => Math.round(x * 2) / 2;

/** One attempt; null when somebody could get stuck on it. */
function attempt(seed: number, n: number, land: Land): (Plan & { best: number }) | null {
  const r = createRng(seed * 7919 + n * 104729 + 13);
  const tiers = TIERS.map((z) => z + (r() - 0.5) * 16);
  const passes: Pass[] = [];
  const spines: (number | null)[] = [];
  tiers.forEach((z, tier) => {
    const many = r() < 0.2 ? 2 : r() < 0.75 ? 3 : 4;
    const xs: number[] = [];
    for (let q = 0; q < 60 && xs.length < many; q++) {
      const x = (r() * 2 - 1) * 155;
      if (xs.every((a) => Math.abs(a - x) > 80)) xs.push(x);
    }
    xs.sort((a, b) => a - b);
    const easy = Math.floor(r() * xs.length);
    xs.forEach((x, j) => {
      const u = r();
      const type: PassType = j === easy ? (r() < land.round ? 'open' : 'wood') : u < land.chutes ? 'chute' : u < land.chutes + land.woods ? 'wood' : 'cliff';
      const h = type === 'cliff' ? half(land.cliff.least + r() * land.cliff.span) : 0;
      passes.push({ i: passes.length, tier, x, d: z, type, h, w: type === 'chute' ? land.chuteWidth : WIDTH[type], max: 99, soft: 99 });
    });
  });
  const at = tiers.map((_, t) => passes.filter((p) => p.tier === t));
  for (let k = 0; k < tiers.length - 1; k++) {
    spines.push(null);
    if (r() >= land.spines) continue;
    for (let q = 0; q < 30; q++) {
      const x = (r() * 2 - 1) * 95;
      if ([...at[k]!, ...at[k + 1]!].every((p) => Math.abs(p.x - x) > p.w + 17)) {
        spines[k] = x;
        break;
      }
    }
    // Where ridges stand between all the bands, a drawing without one of them is no good.
    if (land.spines >= 1 && spines[k] == null) return null;
  }
  // No dead ends: from every pass there is somewhere to go on this side of the ridge.
  if (passes.some((p) => p.tier < tiers.length - 1 && spines[p.tier] != null && !at[p.tier + 1]!.some((q) => (q.x - spines[p.tier]!) * (p.x - spines[p.tier]!) > 0))) return null;

  const cost = (x: number, p: Pass): number => moveCost(x, p.x, p.tier ? spines[p.tier - 1]! : null) + passCost(p);
  let near = 0;
  let x = 0;
  const greedy: number[] = [];
  for (const row of at) {
    const p = row.slice().sort((a, b) => cost(x, a) - cost(x, b))[0]!;
    near += cost(x, p);
    x = p.x;
    greedy.push(p.i);
  }
  let all: { c: number; x: number; r: number[] }[] = [{ c: 0, x: 0, r: [] }];
  for (const row of at) all = all.flatMap((q) => row.map((p) => ({ c: q.c + cost(q.x, p), x: p.x, r: [...q.r, p.i] })));
  all.sort((a, b) => a.c - b.c);
  return { seed, end: END, tiers, passes, spines, greedy, routes: all.slice(0, 40).map((q) => q.r), gain: near - all[0]!.c, best: all[0]!.c };
}

/** The first plan where thinking pays, or the best of 160. */
export function drawPlan(seed: number, land: Land): Plan {
  let best: (Plan & { best: number }) | null = null;
  let top = -Infinity;
  for (let n = 0; n < 160; n++) {
    const p = attempt(seed, n, land);
    if (!p) continue;
    const score = Math.min(p.gain, 9) - Math.max(0, p.best - 15) * 0.5 + Math.min(3, p.spines.filter((q) => q != null).length) * 0.6;
    if (!best || score > top) [best, top] = [p, score];
    if (p.gain > 5 && p.gain < 10 && p.best < 16 && n > 12) break;
  }
  const { best: _, ...plan } = best!;
  return plan;
}
