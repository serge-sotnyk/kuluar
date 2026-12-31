// What a land looks like: the light, the air, the trees, the mountains
// around. Numbers only, so that the worker can use it too.

import type { LandId } from '../core/lands.ts';
import { mix } from '../core/math.ts';
import { norm, type Vec3 } from './vec.ts';

export type TreeKind = 'spruce' | 'birch' | 'larch' | 'thin';
export type House = 'kolyba' | 'torii' | 'hut' | 'cabin';

export interface Look {
  /** Towards the sun. */
  sun: Vec3;
  sunlight: Vec3;
  /** Light of the open sky: what the shadow is painted with. */
  shade: Vec3;
  snow: Vec3;
  ice: Vec3;
  rock: Vec3;
  /** The air far away, and how thick it is. */
  fog: Vec3;
  haze: number;
  /** Mist in the valley, 0..1. */
  mist: number;
  zenith: Vec3;
  middle: Vec3;
  horizon: Vec3;
  glow: Vec3;
  tree: TreeKind;
  house: House;
  /** Dark and light of the trees. */
  needles: Vec3;
  /** Flakes in the air and the wind that carries them. */
  flakes: number;
  wind: number;
  /** The mountains around: how high, how sharp (0 round .. 1 like teeth), how much bare rock; whether there is a sea instead of the valley. */
  far: { high: number; sharp: number; bare: number; sea: boolean; woods: number };
}

export const LOOKS: Record<LandId, Look> = {
  // Round blue ranges one behind another, spruces, the warm light of an early morning.
  karpaty: {
    sun: norm([-0.78, 0.5, -0.36]), sunlight: [1.2, 0.9, 0.58], shade: [0.33, 0.42, 0.66], snow: [0.95, 0.955, 0.985], ice: [0.62, 0.81, 0.93], rock: [0.42, 0.37, 0.37],
    fog: [0.79, 0.81, 0.93], haze: 0.00062, mist: 0.85, zenith: [0.36, 0.55, 0.86], middle: [0.76, 0.81, 0.95], horizon: [1, 0.84, 0.68], glow: [1, 0.72, 0.42],
    tree: 'spruce', house: 'kolyba', needles: [0.11, 0.24, 0.2], flakes: 0.35, wind: 1.5, far: { high: 300, sharp: 0.05, bare: 0.1, sea: false, woods: 1 },
  },
  // Snow comes down, the sun is a pale spot behind it, birches.
  japan: {
    sun: norm([-0.62, 0.66, -0.42]), sunlight: [0.8, 0.72, 0.64], shade: [0.42, 0.48, 0.65], snow: [0.96, 0.97, 0.99], ice: [0.7, 0.84, 0.92], rock: [0.38, 0.38, 0.43],
    fog: [0.83, 0.86, 0.92], haze: 0.0013, mist: 0.6, zenith: [0.62, 0.7, 0.82], middle: [0.8, 0.84, 0.91], horizon: [0.95, 0.91, 0.9], glow: [0.6, 0.5, 0.42],
    tree: 'birch', house: 'torii', needles: [0.55, 0.5, 0.52], flakes: 1, wind: 0.8, far: { high: 330, sharp: 0.3, bare: 0.1, sea: false, woods: 0.7 },
  },
  // Clear and cold, granite teeth.
  alps: {
    sun: norm([-0.7, 0.62, -0.4]), sunlight: [1.24, 1.02, 0.74], shade: [0.27, 0.4, 0.7], snow: [0.95, 0.965, 1], ice: [0.52, 0.76, 0.95], rock: [0.47, 0.43, 0.42],
    fog: [0.72, 0.81, 0.95], haze: 0.00045, mist: 0.6, zenith: [0.16, 0.38, 0.78], middle: [0.56, 0.73, 0.95], horizon: [0.98, 0.9, 0.84], glow: [0.9, 0.68, 0.46],
    tree: 'larch', house: 'hut', needles: [0.16, 0.25, 0.19], flakes: 0.15, wind: 2, far: { high: 620, sharp: 1, bare: 0.85, sea: false, woods: 0.35 },
  },
  // Bare ribs, the sun lies on the ocean.
  alaska: {
    sun: norm([-0.72, 0.36, -0.6]), sunlight: [1.34, 0.86, 0.48], shade: [0.34, 0.39, 0.66], snow: [0.95, 0.94, 0.97], ice: [0.6, 0.78, 0.93], rock: [0.32, 0.29, 0.33],
    fog: [0.86, 0.77, 0.83], haze: 0.0004, mist: 0.25, zenith: [0.3, 0.42, 0.74], middle: [0.78, 0.72, 0.84], horizon: [1, 0.74, 0.5], glow: [1, 0.6, 0.3],
    tree: 'thin', house: 'cabin', needles: [0.12, 0.19, 0.2], flakes: 0.2, wind: 3.2, far: { high: 520, sharp: 0.75, bare: 0.4, sea: true, woods: 0.25 },
  },
};

export type Weather = 'clear' | 'snow' | 'mist';
/** Out of ten mountains so many have snowfall and so many mist; the others are clear. */
const OFTEN: Record<LandId, [snow: number, mist: number]> = { karpaty: [2, 2], japan: [7, 1], alps: [1, 1], alaska: [2, 1] };

/** The weather belongs to the mountain, like everything else that comes from its number. */
export function weatherOf(land: LandId, seed: number): Weather {
  const [snow, mist] = OFTEN[land];
  const k = mix(seed, 61) % 10;
  return k < snow ? 'snow' : k < snow + mist ? 'mist' : 'clear';
}

const towards = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const PALE: Vec3 = [0.86, 0.88, 0.94];

/** The land in this weather. The relief must stay readable: the sun never goes out. */
export function lookOf(land: LandId, seed: number): Look {
  const base = LOOKS[land];
  const weather = weatherOf(land, seed);
  if (land === 'japan') {
    // This land is painted in a snowfall; a day without it is the exception.
    if (weather === 'snow') return base;
    return { ...base, sunlight: [1.1, 0.9, 0.7], shade: [0.38, 0.46, 0.68], flakes: 0.3, haze: weather === 'mist' ? 0.0011 : 0.0007, mist: weather === 'mist' ? 1 : 0.6, zenith: [0.4, 0.56, 0.82], middle: [0.74, 0.8, 0.93], horizon: [1, 0.87, 0.78] };
  }
  if (weather === 'snow') {
    return {
      ...base, flakes: 1, wind: base.wind * 1.3, haze: base.haze + 0.0006, sunlight: towards(base.sunlight, [0.78, 0.7, 0.62], 0.7), shade: towards(base.shade, [0.5, 0.54, 0.67], 0.6),
      fog: towards(base.fog, PALE, 0.6), zenith: towards(base.zenith, [0.6, 0.67, 0.8], 0.75), middle: towards(base.middle, [0.8, 0.83, 0.9], 0.75), horizon: towards(base.horizon, [0.95, 0.9, 0.88], 0.6), glow: towards(base.glow, [0.5, 0.44, 0.4], 0.6),
    };
  }
  if (weather === 'mist') return { ...base, mist: 1, haze: base.haze * 1.7, flakes: base.flakes * 0.5, sunlight: towards(base.sunlight, [1, 0.84, 0.66], 0.5), shade: towards(base.shade, [0.42, 0.48, 0.67], 0.4), fog: towards(base.fog, PALE, 0.4) };
  return base;
}
