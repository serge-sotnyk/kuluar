// The ground: a plan turned into heights, ice, trees and stones.
// x: to the right when looking down the hill; d: down the hill, along the
// horizontal; y: height. Metres.

import type { Land } from './lands.ts';
import { clamp, createRng, lerp, noise, smooth } from './math.ts';
import { drawPlan, FIELD, type Pass, type Plan } from './plan.ts';

export const X0 = -280;
export const DX = 3.5;
export const NX = 161;
export const D0 = -60;
export const DD = 1.8;
/** The ground goes on below the finish. */
const BEYOND = 122.8;

export type Vec3 = [number, number, number];
export interface Thing { x: number; d: number; /** Its size, about 1. */ s: number }

/** Everything about a mountain that cannot be made again at once; goes from the worker to the page. */
export interface HillData {
  plan: Plan;
  land: Land;
  /** Rows of the grid down the hill. */
  nd: number;
  /** Heights, ND numbers for every column of x. */
  H: Float32Array<ArrayBuffer>;
  /** Normals, by three. */
  N: Float32Array<ArrayBuffer>;
  /** 0 snow .. 1 ice. */
  ice: Float32Array<ArrayBuffer>;
  trees: Thing[];
  rocks: Thing[];
}

export interface Obstacle { thing: Thing; tree: boolean; /** Its radius. */ r: number }

const CELL = 12;
const COLS = 60;

/** Where a band of cliffs has its edge. */
const lipOf = (plan: Plan, x: number, tier: number): number => plan.tiers[tier]! + 5 * noise(x / 38, tier * 9 + 3, plan.seed);

/** The ridge between two bands: how high the ground is raised. */
function ridgeAt(plan: Plan, x: number, d: number): number {
  let y = 0;
  for (let k = 0; k < plan.tiers.length - 1; k++) {
    const at = plan.spines[k];
    if (at == null) continue;
    const a = plan.tiers[k]! + 16;
    const b = plan.tiers[k + 1]! - 34;
    if (d > a && d < b) y += 10.5 * smooth(a, a + 20, d) * (1 - smooth(b - 18, b, d)) * (1 - smooth(2.5, 9.5, Math.abs(x - at - 4 * noise(d / 30, k, plan.seed + 8))));
  }
  return y;
}

export class Hill {
  readonly plan: Plan;
  readonly land: Land;
  readonly end: number;
  private readonly nd: number;
  private readonly H: Float32Array;
  private readonly N: Float32Array;
  private readonly ice: Float32Array;
  private readonly cells: (Obstacle[] | undefined)[] = [];

  constructor(readonly data: HillData) {
    ({ plan: this.plan, land: this.land, nd: this.nd, H: this.H, N: this.N, ice: this.ice } = data);
    this.end = this.plan.end;
    const put = (thing: Thing, tree: boolean, r: number): void => {
      const k = this.cell(thing.x, thing.d);
      (this.cells[k] ??= []).push({ thing, tree, r });
    };
    for (const t of data.trees) put(t, true, 0.55);
    for (const t of data.rocks) put(t, false, t.s * 0.8);
  }

  get seed(): number {
    return this.plan.seed;
  }

  private cell(x: number, d: number): number {
    return ((d / CELL) | 0) * COLS + ((x / CELL) | 0) + COLS / 2 + COLS * 2;
  }

  private sample(A: Float32Array, x: number, d: number): number {
    const { nd } = this;
    const u = clamp((x - X0) / DX, 0, NX - 1.001);
    const v = clamp((d - D0) / DD, 0, nd - 1.001);
    const i = u | 0;
    const j = v | 0;
    const k = i * nd + j;
    const a = u - i;
    return lerp(lerp(A[k]!, A[k + nd]!, a), lerp(A[k + 1]!, A[k + nd + 1]!, a), v - j);
  }

  height(x: number, d: number): number {
    return this.sample(this.H, x, d);
  }

  iceAt(x: number, d: number): number {
    return this.sample(this.ice, x, d);
  }

  normal(x: number, d: number, out: Vec3): Vec3 {
    const { nd, N } = this;
    const p = clamp((x - X0) / DX, 0, NX - 1.001);
    const q = clamp((d - D0) / DD, 0, nd - 1.001);
    const i = p | 0;
    const j = q | 0;
    const k = (i * nd + j) * 3;
    const u = p - i;
    const v = q - j;
    const next = nd * 3;
    for (let c = 0; c < 3; c++) out[c] = lerp(lerp(N[k + c]!, N[k + next + c]!, u), lerp(N[k + 3 + c]!, N[k + next + 3 + c]!, u), v);
    const l = Math.hypot(out[0], out[1], out[2]);
    out[0] /= l;
    out[1] /= l;
    out[2] /= l;
    return out;
  }

  /** What stands in the way here: a trunk or a stone. */
  hit(x: number, d: number): Obstacle | null {
    const c = (x / CELL) | 0;
    const r = (d / CELL) | 0;
    for (let a = -1; a < 2; a++) {
      for (let b = -1; b < 2; b++) {
        const list = this.cells[(r + b) * COLS + c + a + COLS / 2 + COLS * 2];
        if (!list) continue;
        for (const o of list) if (Math.hypot(o.thing.x - x, o.thing.d - d) < o.r + 0.35) return o;
      }
    }
    return null;
  }

  /** Trunks and stones down the hill from here, within so many metres. */
  ahead(x: number, d: number, reach: number): Obstacle[] {
    const out: Obstacle[] = [];
    for (let r = (d / CELL) | 0; r <= (d + reach) / CELL; r++) {
      // Cut towards zero, as `cell` does it.
      for (let c = ((x - reach) / CELL) | 0; c <= (((x + reach) / CELL) | 0); c++) {
        const list = this.cells[r * COLS + c + COLS / 2 + COLS * 2];
        if (list) for (const o of list) if (o.thing.d > d - 1 && Math.hypot(o.thing.x - x, o.thing.d - d) < reach) out.push(o);
      }
    }
    return out;
  }

  lip(x: number, tier: number): number {
    return lipOf(this.plan, x, tier);
  }

  ridge(x: number, d: number): number {
    return ridgeAt(this.plan, x, d);
  }

  pass(i: number): Pass {
    return this.plan.passes[i]!;
  }

  /** The way down through these passes. */
  way(route: readonly number[]): Pass[] {
    return route.map((i) => this.pass(i));
  }
}

/** Heights, ice and normals of a plan. */
function ground(plan: Plan, land: Land): Pick<HillData, 'nd' | 'H' | 'N' | 'ice'> {
  const { seed, end, tiers, passes } = plan;
  const nd = Math.round((end + BEYOND - D0) / DD) + 1;
  const drop = (x: number, i: number): number => {
    let D = 15 + 2.5 * noise(x / 30, i * 5 + 0.5, seed + 4);
    for (const p of passes) {
      if (p.tier !== i) continue;
      const a = Math.abs(x - p.x);
      D = lerp(p.h, D, p.type === 'chute' ? smooth(p.w - 3, p.w + 4, a) : smooth(p.w, p.w + 13, a));
    }
    return D;
  };
  const base = new Float32Array(nd);
  let level = 0;
  for (let j = 0; j < nd; j++) {
    const d = D0 + j * DD;
    const t = d < 0 ? lerp(0.1, 0.62, smooth(-50, 0, d)) : d < end - 70 ? lerp(0.8, 0.74, d / (end - 70)) : lerp(0.74, 0.1, smooth(end - 70, end + 40, d));
    base[j] = level;
    level -= t * land.steep * DD;
  }
  const H = new Float32Array(NX * nd);
  const N = new Float32Array(NX * nd * 3);
  const ice = new Float32Array(NX * nd);
  const [dry, wet] = land.ice;
  for (let i = 0; i < NX; i++) {
    const x = X0 + i * DX;
    const drops = tiers.map((_, k) => drop(x, k));
    const lips = tiers.map((_, k) => lipOf(plan, x, k));
    const side = Math.max(0, Math.abs(x) - FIELD);
    for (let j = 0; j < nd; j++) {
      const d = D0 + j * DD;
      let y = base[j]!;
      for (let k = 0; k < tiers.length; k++) {
        const z = d - lips[k]!;
        const u = (z + 58) / 58;
        // The run-up lifts the nose a little: the flight is longer.
        if (u > 0) y += drops[k]! * (u < 1 ? u * u : 1 - smooth(0, 3, z));
        // Right under a cliff it is steep and soft, further on flat and hard.
        if (z > 0 && z < 74) y -= Math.min(drops[k]!, 11) * 0.85 * (z < 20 ? smooth(0, 20, z) : 1 - smooth(20, 74, z));
      }
      const q = smooth(-20, 40, d) * (1 - smooth(end - 48, end + 12, d));
      y +=
        q * (3 * noise(x / 46, d / 130, seed + 1) + 1.5 * noise(x / 23, d / 27, seed + 2) + 0.32 * noise(x / 8, d / 9, seed + 3)) +
        (side * 0.34 * smooth(0, 70, side) + (side > 10 ? smooth(10, 80, side) * 5 * noise(x / 40, d / 55, seed + 6) : 0)) *
          (1 - smooth(end + 8, end + 112, d)) + // the walls of the bowl come down below the finish
        (d < 0 ? 1.5 * noise(x / 30, 3, seed) * smooth(0, -40, d) : 0);
      y += ridgeAt(plan, x, d);
      H[i * nd + j] = y;
      ice[i * nd + j] = smooth(dry, wet, noise(x / 52, d / 64, seed + 7)) * q;
    }
  }
  for (let i = 0; i < NX; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(NX - 1, i + 1);
    for (let j = 0; j < nd; j++) {
      const c = Math.max(0, j - 1);
      const e = Math.min(nd - 1, j + 1);
      const hx = (H[b * nd + j]! - H[a * nd + j]!) / ((b - a) * DX);
      const hd = (H[i * nd + e]! - H[i * nd + c]!) / ((e - c) * DD);
      const l = Math.hypot(hx, 1, hd);
      const k = (i * nd + j) * 3;
      N[k] = -hx / l;
      N[k + 1] = 1 / l;
      N[k + 2] = -hd / l;
    }
  }
  return { nd, H, N, ice };
}

/** Trees and stones, where they are in nobody's way. */
function plant(hill: Hill): { trees: Thing[]; rocks: Thing[] } {
  const { plan, land, end } = hill;
  const { seed, passes } = plan;
  const r = createRng(seed * 31 + 7);
  const trees: Thing[] = [];
  const rocks: Thing[] = [];
  const n: Vec3 = [0, 1, 0];
  const free = (x: number, d: number, margin: number): boolean => {
    if ((d < 45 && Math.abs(x) < 34) || (d > end - 45 && Math.abs(x) < 60)) return false;
    if (hill.normal(x, d, n)[1] < 0.62) return false;
    for (const p of passes) {
      const a = Math.abs(x - p.x);
      const z = d - p.d;
      if (z > -52 && z < 74 && p.type !== 'wood' && a < p.w + margin) return false;
      if (z > -7 && z < 9) return false;
    }
    if (hill.ridge(x, d) > 1) return false;
    return trees.every((t) => Math.hypot(t.x - x, t.d - d) > 3.4);
  };
  for (const p of passes) {
    if (p.type !== 'wood') continue;
    for (let z = -46; z < 34; z += 9.5) {
      for (let a = -36; a <= 36; a += 9.5) {
        const x = p.x + a + (r() - 0.5) * 5.5 + ((z / 9.5) & 1 ? 4.7 : 0);
        const d = p.d + z + (r() - 0.5) * 4;
        if (r() < 0.86 && free(x, d, 0)) trees.push({ x, d, s: 0.8 + r() * 0.6 });
      }
    }
  }
  for (let k = 0; k < land.trees.tries; k++) {
    const d = 20 + Math.pow(r(), 0.7) * (end + 20);
    const x = (r() * 2 - 1) * 262;
    if (noise(x / 60, d / 60, seed + 9) < (Math.abs(x) > FIELD ? -0.5 : land.trees.from) || !free(x, d, 3)) continue;
    trees.push({ x, d, s: 0.75 + r() * 0.8 });
  }
  for (let k = 0; k < land.rocks; k++) {
    const d = 50 + r() * (end - 120);
    const x = (r() * 2 - 1) * FIELD;
    if (free(x, d, 4)) rocks.push({ x, d, s: 0.8 + r() * 1.1 });
  }
  return { trees, rocks };
}

/** A mountain by its plan. The speed limits are not known yet: see limits.ts. */
export function raise(plan: Plan, land: Land): Hill {
  const bare = { plan, land, ...ground(plan, land) };
  return new Hill({ ...bare, ...plant(new Hill({ ...bare, trees: [], rocks: [] })) });
}

export const makeHill = (seed: number, land: Land): Hill => raise(drawPlan(seed, land), land);
