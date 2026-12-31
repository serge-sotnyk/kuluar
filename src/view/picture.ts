// The three pictures and what each of them can afford.

export type Picture = 'full' | 'simple' | 'plain';
export const PICTURES: readonly Picture[] = ['full', 'simple', 'plain'];

export interface Spec {
  /** Up to these distances the ground has every cell, every second, every fourth; further on every eighth. Metres. */
  detail: readonly [number, number, number];
  /** Trees with branches up to here, flat ones up to there. */
  trees: number;
  distant: number;
  /** Flakes in the air, and the most of the snow from under the skis. */
  flakes: number;
  spray: number;
  /** Sides of the round parts of a skier. */
  round: number;
  /** The real shadow of the skier, not only a spot under them. */
  shadow: boolean;
  /** The step of the ground when the whole mountain is seen from below. */
  whole: 1 | 2 | 4;
  /** Every pixel is lit on its own. */
  pixels: boolean;
}

export const SPECS: Record<Picture, Spec> = {
  full: { detail: [230, 480, 1e9], trees: 130, distant: 2600, flakes: 260, spray: 420, round: 9, shadow: true, whole: 1, pixels: true },
  simple: { detail: [62, 170, 420], trees: 55, distant: 760, flakes: 60, spray: 140, round: 6, shadow: true, whole: 2, pixels: false },
  plain: { detail: [38, 105, 260], trees: 30, distant: 420, flakes: 24, spray: 60, round: 5, shadow: false, whole: 2, pixels: false },
};
