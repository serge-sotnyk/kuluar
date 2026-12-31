// The cup: three mountains, two attempts on each, the better one counts. The
// least time in all wins. There are no points.

import type { LandId } from '../core/lands.ts';
import type { LevelId } from '../core/levels.ts';
import { mix } from '../core/math.ts';
import { hillName } from '../core/names.ts';
import { company, type RivalId } from '../core/rivals.ts';

export const HILLS = 3;
export const ATTEMPTS = 2;

export interface Cup {
  land: LandId;
  level: LevelId;
  who: RivalId[];
  /** `times`: a row for every attempt that has been ridden: the player, then the three rivals. */
  hills: { seed: number; times: number[][] }[];
}

/** Three mountains with three different names. */
export function newCup(seed: number, land: LandId, level: LevelId): Cup {
  const hills: Cup['hills'] = [];
  const names = new Set<string>();
  for (let i = 0; hills.length < HILLS; i++) {
    const s = 1 + (mix(seed, i, 31) % 9999);
    const { en } = hillName(land, s);
    if (names.has(en)) continue;
    names.add(en);
    hills.push({ seed: s, times: [] });
  }
  return { land, level, who: company(seed), hills };
}

/** Which mountain and which attempt comes next; null when everything has been ridden. */
export function nextOf(cup: Cup): { hill: number; attempt: number } | null {
  const hill = cup.hills.findIndex((h) => h.times.length < ATTEMPTS);
  return hill < 0 ? null : { hill, attempt: cup.hills[hill]!.times.length };
}

/** The best time of everybody on a mountain so far. */
export const bestTimes = (times: readonly number[][]): number[] | null => (times.length ? [0, 1, 2, 3].map((i) => Math.min(...times.map((row) => row[i]!))) : null);

/** Everybody's sum over the mountains that have been ridden, the fastest first; `who` 0 is the player. */
export function table(cup: Cup): { who: number; sum: number; hills: (number | null)[] }[] {
  const best = cup.hills.map((h) => bestTimes(h.times));
  return [0, 1, 2, 3]
    .map((who) => ({ who, hills: best.map((b) => (b ? b[who]! : null)), sum: best.reduce((s, b) => s + (b ? b[who]! : 0), 0) }))
    .sort((a, b) => a.sum - b.sum);
}
