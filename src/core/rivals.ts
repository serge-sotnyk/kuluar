// Six friends. Each is known by the way they ride, not only by the time.
// They live by the same physics as the player and make human mistakes.

import type { Hill } from './hill.ts';
import { LEVELS, type LevelId } from './levels.ts';
import { clamp, createRng, mix, noise } from './math.ts';
import { pilot, type Manner } from './pilot.ts';
import type { Pass } from './plan.ts';
import { ski, skier, type Rules } from './ski.ts';
import { Recorder, type Tape } from './tape.ts';

export type RivalId = 'yurko' | 'ksenia' | 'dzvinka' | 'ostap' | 'solomia' | 'mykhas';
export const RIVALS: readonly RivalId[] = ['yurko', 'ostap', 'ksenia', 'mykhas', 'dzvinka', 'solomia'];

interface Character {
  manner: Manner;
  /** Ways that are tried in the head before the start. */
  ways: (hill: Hill) => number[][];
  /** Which of them is taken: 0 is the fastest one. */
  choice: number;
  /** How the hand shakes, in parts of a full turn of the skis. */
  jerk: number;
  /** How much the brake before a cliff comes at the wrong time, in parts of the limit. */
  slack: number;
  /** Would rather go slower than fall. */
  never?: boolean;
}

const sum = (way: readonly Pass[], f: (p: Pass) => number): number => way.reduce((s, p) => s + f(p), 0);
/** The ways that are best by some liking of one's own, out of those that do not lose too much. */
const liking = (hill: Hill, many: number, like: (p: Pass) => number): number[][] =>
  hill.plan.routes
    .slice(0, 30)
    .map((r, i) => ({ r, score: sum(hill.way(r), like) - i * 0.12 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, many)
    .map((q) => q.r);

export const CHARACTERS: Record<RivalId, Character> = {
  // Into the nearest pass, faster than the sign, and often on his back.
  yurko: { manner: { dare: 1.12, tuck: true, wood: 15 }, ways: (h) => [h.plan.greedy], choice: 0, jerk: 0.35, slack: 0.03 },
  // Careful and even, brakes in good time.
  ksenia: { manner: { eyes: true, dare: 0.86, top: 24.5 }, ways: (h) => h.plan.routes.slice(2, 9).filter((_, i) => i % 2 === 0), choice: 1, jerk: 0.08, slack: 0.02 },
  // Knows the mountain.
  dzvinka: { manner: { eyes: true, dare: 0.92, top: 31 }, ways: (h) => h.plan.routes.slice(0, 7), choice: 0, jerk: 0.12, slack: 0.03 },
  // The highest cliffs that one can still stand.
  ostap: { manner: { eyes: true, dare: 0.99, tuck: true, top: 31 }, ways: (h) => liking(h, 3, (p) => (p.type === 'cliff' && p.soft > 13 ? p.h : 0)), choice: 0, jerk: 0.22, slack: 0.05 },
  // Forests and couloirs, where others are afraid.
  solomia: { manner: { eyes: true, dare: 0.88, top: 29, wood: 18 }, ways: (h) => liking(h, 3, (p) => (p.type === 'wood' ? 2.2 : p.type === 'chute' ? 1.8 : 0)), choice: 0, jerk: 0.1, slack: 0.03 },
  // Slow, never falls, and the way is always a cunning one.
  mykhas: { manner: { eyes: true, dare: 0.76, top: 20.5, wood: 12 }, ways: (h) => h.plan.routes.slice(0, 7), choice: 0, jerk: 0.03, slack: 0, never: true },
};

/** Places at the start; the player stands at PLAYER_X. */
export const PLAYER_X = 3;
const PLACES = [-9, -3, 9];
/** Nobody rides longer than this, s. */
export const LONGEST = 150;

export interface Descent { t: number; falls: number; tape: Tape | null }

export interface Mistakes { seed: number; jerk: number; slack: number }

/** One way down, from the start to the finish. */
export function descend(hill: Hill, rules: Rules, route: readonly number[], manner: Manner, x: number, wrong: Mistakes | null = null, record = false): Descent {
  const b = skier(hill, x);
  const way = hill.way(route);
  const tape = record ? new Recorder() : null;
  // The hand is late or early anew before every cliff.
  const r = createRng(wrong?.seed ?? 0);
  const manners = way.map((): Manner => (wrong ? { ...manner, dare: (manner.dare ?? 0.94) * (1 + (r() + r() - 1) * wrong.slack * 2) } : manner));
  while (!b.done && b.t < LONGEST) {
    const cmd = pilot(b, hill, way, manners[b.tier] ?? manner);
    if (wrong && !b.air && !b.loose) cmd.e = clamp(cmd.e + wrong.jerk * noise(b.t * 1.5, 0.5, wrong.seed & 0xffff), -1, 1);
    ski(b, cmd, hill, rules);
    tape?.add(b, cmd);
  }
  const t = b.done || LONGEST;
  return { t, falls: b.falls, tape: tape && tape.tape(t) };
}

export interface Rode { id: RivalId; tape: Tape }

/** The way of a rival on this mountain: they have looked at it too. */
export function chooseWay(hill: Hill, rules: Rules, id: RivalId, manner: Manner): number[] {
  const c = CHARACTERS[id];
  const ways = c.ways(hill);
  if (ways.length === 1) return ways[0]!;
  const tried = ways.map((r) => ({ r, ...descend(hill, rules, r, manner, 0) }));
  tried.sort((a, b) => (c.never ? a.falls - b.falls : 0) || a.t - b.t);
  return tried[Math.min(c.choice, tried.length - 1)]!.r;
}

export function mannerOf(id: RivalId, level: LevelId): Manner {
  const { manner } = CHARACTERS[id];
  const { top, dare, knees } = LEVELS[level];
  // Dzvinka never bends her knees on purpose: that is what a person can beat her with, on every level.
  return { ...manner, tuck: manner.tuck || (knees && id !== 'dzvinka'), top: (manner.top ?? 34) * top, dare: (manner.dare ?? 0.94) * dare, wood: (manner.wood ?? 13) * Math.min(top, 1.05) };
}

/** A descent of a rival, with the mistakes of this very attempt. */
export function rideOf(hill: Hill, rules: Rules, level: LevelId, id: RivalId, place: number, attempt: number, chosen: readonly number[] | null = null): Rode {
  const c = CHARACTERS[id];
  const manner = mannerOf(id, level);
  const way = chosen ?? chooseWay(hill, rules, id, manner);
  let best: Descent | null = null;
  // Who never falls tries slower, and then another way.
  const ways = [way, ...c.ways(hill).filter((w) => w.join() !== way.join())];
  for (let k = 0; k < (c.never ? 21 : 1); k++) {
    const seed = mix(hill.seed, RIVALS.indexOf(id) * 97 + attempt * 13 + k * 7 + level);
    const slow = 1 - (k % 3) * 0.08;
    const got = descend(hill, rules, ways[Math.floor(k / 3) % ways.length]!, { ...manner, dare: manner.dare! * slow, top: manner.top! * slow }, PLACES[place]!, { seed, jerk: c.jerk, slack: c.slack }, true);
    if (!best || got.falls < best.falls) best = got;
    if (!got.falls) break;
  }
  return { id, tape: best!.tape! };
}

/** Three of the six: one who is easy to follow, one who is steady, one who is hard to beat. */
export function company(seed: number): [RivalId, RivalId, RivalId] {
  const r = createRng(mix(seed, 77));
  return [r() < 0.62 ? 'yurko' : 'ostap', r() < 0.62 ? 'ksenia' : 'mykhas', r() < 0.62 ? 'dzvinka' : 'solomia'];
}

/** The whole race of the rivals: the same for the same mountain, level and attempt. */
export const race = (hill: Hill, rules: Rules, level: LevelId, who: readonly RivalId[], attempt: number): Rode[] => who.map((id, i) => rideOf(hill, rules, level, id, i, attempt));
