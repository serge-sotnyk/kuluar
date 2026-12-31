// Three levels: how much the legs stand, how many flags there are, who gets
// a word of warning, and how the rivals ride.

import type { Land } from './lands.ts';
import type { Rules } from './ski.ts';

export type LevelId = 0 | 1 | 2;
export interface Level {
  legs: number;
  flags: number;
  /** «Brake!» beside every cliff, beside the flagged ones, or never. */
  hint: 'all' | 'flagged' | 'none';
  /** The rivals: their top speed and what part of the limit they take, in parts of the usual; whether all of them bend their knees. */
  top: number;
  dare: number;
  knees: boolean;
}
export const LEVELS: Record<LevelId, Level> = {
  0: { legs: 14.5, flags: 5, hint: 'all', top: 0.84, dare: 0.84, knees: false },
  1: { legs: 12.5, flags: 3, hint: 'flagged', top: 1, dare: 1, knees: false },
  2: { legs: 11.5, flags: 2, hint: 'none', top: 1.09, dare: 0.95, knees: true },
};

export const rulesOf = (level: LevelId, land: Land): Rules => ({ legs: LEVELS[level].legs + land.snow.forgives });
