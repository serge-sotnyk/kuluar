// Turns a mountain into triangles: the ground in pieces of three levels of
// detail, the land around it, trees near and far, shadows, houses. Pure
// arithmetic without the browser, so it runs in the worker.
//
// Two vertex formats:
//   ground, 24 bytes: place 3×float | normal 4×int8 | ice, rock, light, hollow 4×uint8 | ready colour 4×uint8
//   things, 20 bytes: place 3×float | normal + light 4×int8 | colour + glow 4×uint8

import { D0, DD, DX, NX, X0, type Hill } from '../core/hill.ts';
import { clamp, createRng, hash, lerp, noise, smooth, TAU } from '../core/math.ts';
import type { Look, TreeKind } from './look.ts';
import { add, cross, dot, norm, type Vec3 } from './vec.ts';

/** Cells along the side of a piece. */
export const PIECE = 32;
const EDGE = PIECE + 1;
/** Vertices of a piece: the grid, and a skirt along its four sides that hides the cracks between levels of detail. */
export const PIECE_VERTICES = EDGE * EDGE + EDGE * 4;
export const PIECES_ACROSS = (NX - 1) / PIECE;
/** Trees are sorted down the hill, with a mark every so many metres. */
export const BUCKET = 20;

export interface Row {
  data: ArrayBuffer;
  /** The first vertex of every BUCKET metres down the hill, starting from `from`; one more at the end. */
  starts: Uint32Array<ArrayBuffer>;
}

export interface SceneData {
  ground: ArrayBuffer;
  /** Lowest and highest point of every piece. */
  heights: Float32Array<ArrayBuffer>;
  piecesDown: number;
  far: ArrayBuffer;
  farIndex: Uint16Array<ArrayBuffer>;
  /** The height below which the morning mist lies. */
  mist: number;
  near: Row;
  distant: Row;
  shadows: Row;
  things: ArrayBuffer;
}

/** Where the marks of the rows begin, metres down the hill. */
export const FROM = -60;

const byte = (v: number): number => Math.round(clamp(v, 0, 1) * 255);
const signed = (v: number): number => Math.round(clamp(v, -1, 1) * 127);

/** Woods seen from far away: the needles under frost. */
export const woodsColor = (look: Look): Vec3 => [lerp(look.needles[0], 0.62, 0.3), lerp(look.needles[1], 0.7, 0.3), lerp(look.needles[2], 0.86, 0.3)];

/** The brightest snow does not burn out; the same is in the shaders. */
const tone = (c: number): number => Math.min(c, 0.82) + 0.18 * (1 - Math.exp(-Math.max(c - 0.82, 0) * 4.5));

/** The colour of the ground with its light, for the simple pictures: what the full one works out for every pixel. */
export function painted(look: Look, n: Vec3, ice: number, rock: number, light: number, hollow: number, grain: number): Vec3 {
  const l = Math.max(0, dot(n, look.sun)) * light;
  const r = smooth(0.35, 0.65, rock + grain * 0.12);
  const up = 0.56 + 0.44 * n[1];
  const out: Vec3 = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    let a = lerp(look.snow[c]!, look.ice[c]!, ice * 0.62);
    a = lerp(a, look.rock[c]! * (0.8 + 0.35 * grain), r);
    a *= 1 - (hollow - 0.5) * 0.34 * (1 - r);
    out[c] = a * (look.shade[c]! * up * 1.06 + look.sunlight[c]! * l);
  }
  // The edge of a shadow on snow is rosy.
  const edge = light * (1 - light) * 4 * (1 - r) * 0.06;
  out[0] += edge;
  out[2] += edge * 0.3;
  return [tone(out[0]), tone(out[1]), tone(out[2])];
}

/** Writes ground vertices one after another. */
class GroundWriter {
  readonly data: ArrayBuffer;
  private readonly f: Float32Array;
  private readonly i: Int8Array;
  private readonly u: Uint8Array;
  private at = 0;

  constructor(count: number, private readonly look: Look) {
    this.data = new ArrayBuffer(count * 24);
    this.f = new Float32Array(this.data);
    this.i = new Int8Array(this.data);
    this.u = new Uint8Array(this.data);
  }

  put(x: number, y: number, z: number, n: Vec3, ice: number, rock: number, light: number, hollow: number): void {
    const { f, i, u } = this;
    const w = this.at * 6;
    const b = this.at * 24;
    this.at++;
    f[w] = x;
    f[w + 1] = y;
    f[w + 2] = z;
    i[b + 12] = signed(n[0]);
    i[b + 13] = signed(n[1]);
    i[b + 14] = signed(n[2]);
    u[b + 16] = byte(ice);
    u[b + 17] = byte(rock);
    u[b + 18] = byte(light);
    u[b + 19] = byte(hollow);
    const c = painted(this.look, n, ice, rock, light, hollow, noise(x / 5, y / 3 + z / 7, 3));
    u[b + 20] = byte(c[0]);
    u[b + 21] = byte(c[1]);
    u[b + 22] = byte(c[2]);
    u[b + 23] = 255;
  }
}

/** How much of the sun a point sees, softly at the edges of a shadow. */
function sunAt(look: Look, height: (x: number, d: number) => number, x: number, y: number, d: number, from: number, to: number, grow: number): number {
  const [sx, sy, sz] = look.sun;
  let l = 1;
  for (let s = from; s < to; s *= grow) {
    const over = height(x + sx * s, d - sz * s) - (y + sy * s);
    if (over > -0.6) {
      l = Math.min(l, clamp((-over / 0.6) * 0.5, 0, 1));
      if (!l) break;
    }
  }
  return l;
}

function buildGround(hill: Hill, look: Look): Pick<SceneData, 'ground' | 'heights' | 'piecesDown'> {
  const { nd, H, N, ice } = hill.data;
  const light = new Float32Array(NX * nd);
  const rock = new Float32Array(NX * nd);
  const hollow = new Float32Array(NX * nd);
  const height = (x: number, d: number): number => hill.height(x, d);
  for (let i = 0; i < NX; i++) {
    const x = X0 + i * DX;
    for (let j = 0; j < nd; j++) {
      const k = i * nd + j;
      const y = H[k]!;
      const a = H[i * nd + Math.max(0, j - 1)]!;
      const b = H[i * nd + Math.min(nd - 1, j + 1)]!;
      const e = H[Math.max(0, i - 1) * nd + j]!;
      const h = H[Math.min(NX - 1, i + 1) * nd + j]!;
      const steep = Math.max(Math.abs(a - y) / DD, Math.abs(y - b) / DD, Math.abs(e - y) / DX, Math.abs(h - y) / DX);
      rock[k] = smooth(1.3, 2, steep);
      light[k] = sunAt(look, height, x, y, D0 + j * DD, 5, 230, 1.19);
      // Hollows hold more of the blue sky, bumps more of the sun: the relief reads before one is on it.
      const j3 = Math.max(0, j - 4);
      const j4 = Math.min(nd - 1, j + 4);
      const around = (H[i * nd + j3]! + H[i * nd + j4]! + H[Math.max(0, i - 2) * nd + j]! + H[Math.min(NX - 1, i + 2) * nd + j]!) / 4;
      hollow[k] = clamp(0.5 + (around - y) * 0.42, 0, 1);
    }
  }
  const piecesDown = Math.ceil((nd - 1) / PIECE);
  const w = new GroundWriter(PIECES_ACROSS * piecesDown * PIECE_VERTICES, look);
  const heights = new Float32Array(PIECES_ACROSS * piecesDown * 2);
  const n: Vec3 = [0, 1, 0];
  let piece = 0;
  for (let q = 0; q < piecesDown; q++) {
    for (let p = 0; p < PIECES_ACROSS; p++, piece++) {
      let [low, high] = [Infinity, -Infinity];
      const put = (c: number, r: number, skirt: number): void => {
        const i = p * PIECE + c;
        const j = Math.min(nd - 1, q * PIECE + r);
        const k = i * nd + j;
        const y = H[k]! - skirt;
        low = Math.min(low, y);
        high = Math.max(high, y);
        n[0] = N[k * 3]!;
        n[1] = N[k * 3 + 1]!;
        n[2] = -N[k * 3 + 2]!;
        w.put(X0 + i * DX, y, -(D0 + j * DD), n, ice[k]!, rock[k]!, light[k]!, hollow[k]!);
      };
      for (let r = 0; r < EDGE; r++) for (let c = 0; c < EDGE; c++) put(c, r, 0);
      for (let k = 0; k < EDGE; k++) put(k, 0, 5);
      for (let k = 0; k < EDGE; k++) put(k, PIECE, 5);
      for (let k = 0; k < EDGE; k++) put(0, k, 5);
      for (let k = 0; k < EDGE; k++) put(PIECE, k, 5);
      heights[piece * 2] = low;
      heights[piece * 2 + 1] = high;
    }
  }
  return { ground: w.data, heights, piecesDown };
}

/** The triangles of a piece at a level of detail: every cell, every second, every fourth, every eighth. */
export function pieceIndex(step: number): Uint16Array<ArrayBuffer> {
  const out: number[] = [];
  for (let r = 0; r < PIECE; r += step) {
    for (let c = 0; c < PIECE; c += step) {
      const a = r * EDGE + c;
      const b = a + EDGE * step;
      out.push(a, a + step, b, a + step, b + step, b);
    }
  }
  const skirt = EDGE * EDGE;
  const top = [(k: number) => k, (k: number) => PIECE * EDGE + k, (k: number) => k * EDGE, (k: number) => k * EDGE + PIECE];
  top.forEach((at, e) => {
    for (let k = 0; k < PIECE; k += step) {
      const s = skirt + e * EDGE + k;
      out.push(at(k), at(k + step), s, at(k + step), s + step, s);
    }
  });
  return new Uint16Array(out);
}

// ---- The land around ----

const RIM = -X0 - 1;

/** The height of everything that is not the slope itself. */
export function surroundings(hill: Hill, look: Look): { height: (x: number, d: number) => number; warp: (x: number, d: number) => number; sea: number; mist: number } {
  const { seed, end } = hill;
  const last = D0 + (hill.data.nd - 1) * DD - 1;
  const bottom = hill.height(0, end);
  const { far } = look;
  const floor = bottom - (far.sea ? 95 : 55);
  const sea = floor - 1;
  /** Mountains: from round hills to teeth, 0..1. */
  const peaks = (x: number, d: number): number => {
    let y = 0;
    let k = 1;
    let sum = 0;
    for (const f of [430, 190, 84, 41]) {
      const v = noise(x / f, d / f, seed + 21 + f);
      y += k * lerp(0.5 + 0.5 * v, 1 - Math.abs(v) * 1.35, far.sharp);
      sum += k;
      k *= 0.46 + far.sharp * 0.07;
    }
    return Math.max(0, y / sum);
  };
  // The bands of cliffs go on to both sides, broken here and there.
  const { tiers } = hill.plan;
  const stops = [0, ...tiers, end];
  const shift = (x: number, k: number): number => {
    const a = Math.abs(x) - RIM;
    return hill.lip(clamp(x, -RIM, RIM), k) - tiers[k]! + (a > 0 ? smooth(0, 90, a) * 30 * noise(x / 120, k * 7.3, seed + 33) : 0);
  };
  /** Where a row of the mesh goes at this x, so that an edge of a cliff always lies on a row. */
  const warp = (x: number, d: number): number => {
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [stops[i - 1]!, stops[i]!];
      if (d < a || d > b) continue;
      const [p, q] = [i > 1 ? shift(x, i - 2) : 0, i <= tiers.length ? shift(x, i - 1) : 0];
      return d + lerp(p, q, (d - a) / (b - a));
    }
    return d;
  };
  const bands = (x: number, d: number, a: number): number => {
    let y = 0;
    for (let k = 0; k < tiers.length; k++) {
      const z = d - tiers[k]! - shift(x, k);
      const u = (z + 70) / 70;
      if (u <= 0 || z > 3.2) continue;
      y += (u < 1 ? u * u : 1 - smooth(0, 3.2, z)) * lerp(9, 17, far.bare) * smooth(40, 170, a) * (1 - smooth(500, 900, a)) * smooth(-0.32, 0.12, noise(x / 78, k * 5.1, seed + 34));
    }
    return y;
  };
  const trend = (d: number): number => (d < 0 ? 0 : d < end ? (bottom * d) / end : bottom);
  const height = (x: number, d: number): number => {
    const cx = clamp(x, -RIM, RIM);
    const cd = clamp(d, D0, last);
    const a = Math.abs(x) - RIM;
    const below = Math.max(0, d - last);
    const above = Math.max(0, D0 - d);
    let y = hill.height(cx, cd);
    if (a > 0) {
      const k = smooth(0, 190, a);
      // The sides go down with the slope and end in the valley.
      const side = trend(cd) + 46 + Math.min(a, 420) * 0.3 - Math.max(0, a - 420) * 0.16;
      y = lerp(y + a * 0.3, side, k) + smooth(20, 380, a) * (peaks(x, d) - 0.42) * far.high * 0.42;
      // Ribs and gullies that run down the hill.
      y += smooth(14, 130, a) * (13 * noise(x / 46 + d / 210, d / 230, seed + 31) + 6 * noise(x / 19, d / 90, seed + 32)) + bands(x, d, a);
    }
    if (above > 0) y += above * 0.16 - Math.max(0, above - 60) * 0.42 + smooth(30, 420, above) * (peaks(x, d) - 0.3) * far.high * 0.5;
    if (below > 0) y -= Math.min(below, 420) * 0.09;
    // The valley, and the mountains on its other side.
    const down = Math.max(smooth(0, 380, below), smooth(end - 120, end + 340, d) * smooth(0, 240, a));
    if (down > 0) {
      const aside = smooth(500, 1700, Math.abs(x));
      const across = far.sea ? smooth(2300, 3700, d - end) + aside * 0.7 * smooth(300, 1200, d - end) : smooth(620, 1900, d - end) + aside * 0.5;
      const valley = floor + 9 * noise(x / 160, d / 160, seed + 5) + Math.min(1.15, across) * (0.25 + peaks(x, d)) * far.high;
      y = lerp(y, far.sea && across < 0.01 ? sea - 12 : valley, down);
    }
    return y;
  };
  return { height, warp, sea, mist: far.sea ? sea + 40 : floor + 62 };
}

function buildFar(hill: Hill, look: Look, { height, warp }: ReturnType<typeof surroundings>): Pick<SceneData, 'far' | 'farIndex'> {
  const last = D0 + (hill.data.nd - 1) * DD;
  const out = [RIM - 8, RIM + 8, RIM + 26, RIM + 48, RIM + 76, RIM + 110, RIM + 150, RIM + 200, RIM + 262, RIM + 338, RIM + 430, RIM + 545, RIM + 690, RIM + 880, RIM + 1130, RIM + 1460, RIM + 1900, RIM + 2500, RIM + 3300];
  const inner = [-216, -162, -108, -54, 0, 54, 108, 162, 216];
  const xs = [...out.slice().reverse().map((x) => -x), ...inner, ...out];
  const ds: number[] = [-1500, -1100, -800, -600, -450, -340, -260, -200, -152, -114, -84, D0 + 3];
  const rows: number[] = [];
  for (const t of hill.plan.tiers) rows.push(t - 9, t, t + 3.4, t + 13);
  for (let d = D0 + 24; d < last - 14; d += 24) if (!rows.some((t) => Math.abs(t - d) < 11)) rows.push(d);
  ds.push(...rows.sort((a, b) => a - b));
  for (let d = last - 6, step = 22; d < 5200; d += step, step *= 1.1) ds.push(d);
  const [w, h] = [xs.length, ds.length];
  const Y = new Float32Array(w * h);
  const inside = (x: number, d: number): boolean => Math.abs(x) < RIM && d > D0 && d < last;
  const D = new Float32Array(w * h);
  ds.forEach((row, j) => xs.forEach((x, i) => {
    const d = Math.abs(x) > RIM ? warp(x, row) : row;
    D[j * w + i] = d;
    Y[j * w + i] = height(x, d);
  }));
  const writer = new GroundWriter(w * h, { ...look, ice: woodsColor(look) });
  const { bare, sharp } = look.far;
  const { end } = hill;
  ds.forEach((_, j) => xs.forEach((x, i) => {
    const d = D[j * w + i]!;
    const [a, b] = [Math.max(0, i - 1), Math.min(w - 1, i + 1)];
    const [c, e] = [Math.max(0, j - 1), Math.min(h - 1, j + 1)];
    const y = Y[j * w + i]!;
    const n = norm([-(Y[j * w + b]! - Y[j * w + a]!) / (xs[b]! - xs[a]!), 1, (Y[e * w + i]! - Y[c * w + i]!) / (D[e * w + i]! - D[c * w + i]!)]);
    const steep = 1 - n[1];
    const drop = Math.max((Y[c * w + i]! - y) / (d - D[c * w + i]! || 1), (y - Y[e * w + i]!) / (D[e * w + i]! - d || 1));
    const rock = Math.max(smooth(1.15, 1.9, drop), clamp(smooth(0.2, 0.42, steep + 0.12 * noise(x / 50, d / 50, 6) + (y > -120 ? 0.05 * sharp : 0)) * bare * 1.25, 0, 1));
    const l = inside(x, d) ? 1 : sunAt(look, height, x, y + 3, d, 40, 900, 1.8);
    // Woods in patches, fewer of them high up; none next to the slope, where real trees stand.
    const [wx, wd] = [x / 130, d / 170];
    const thick = noise(wx, wd, hill.seed + 41) * 0.7 + noise(wx * 3.1, wd * 3.1, 42) * 0.45 + look.far.woods * 0.5 - 0.42;
    const wood = smooth(0, 0.22, thick) * smooth(end + 100, end + 420, d + Math.max(0, Math.abs(x) - 420)) * (1 - rock) * smooth(260, 60, y - hill.height(0, end));
    writer.put(x, y - (inside(x, d) ? 5 : 0), -d, n, wood, rock, l * 0.9 + 0.05, 0.5);
  }));
  const index: number[] = [];
  for (let j = 0; j < h - 1; j++) {
    for (let i = 0; i < w - 1; i++) {
      // Under the slope there is nothing to be seen.
      if (Math.abs(xs[i]!) < RIM - 20 && Math.abs(xs[i + 1]!) < RIM - 20 && ds[j]! > D0 + 4 && ds[j + 1]! < last - 10) continue;
      const a = j * w + i;
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  return { far: writer.data, farIndex: new Uint16Array(index) };
}

// ---- Things ----

/** Gathers triangles of the "things" format. */
export class Mesh {
  private readonly a: number[] = [];

  get count(): number {
    return this.a.length / 11;
  }

  v(p: Vec3, n: Vec3, c: Vec3, light = 1, glow = 0): void {
    this.a.push(p[0], p[1], p[2], n[0], n[1], n[2], light, c[0], c[1], c[2], glow);
  }
  /** `out`: roughly where the face looks. `c`: one colour or one for every corner. */
  tri(a: Vec3, b: Vec3, c: Vec3, color: Vec3 | [Vec3, Vec3, Vec3], out?: Vec3, light = 1, glow = 0): void {
    let n = norm(cross(add(b, a, -1), add(c, a, -1)));
    if (out && dot(n, out) < 0) n = [-n[0], -n[1], -n[2]];
    const q = (Array.isArray(color[0]) ? color : [color, color, color]) as [Vec3, Vec3, Vec3];
    this.v(a, n, q[0], light, glow);
    this.v(b, n, q[1], light, glow);
    this.v(c, n, q[2], light, glow);
  }
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: Vec3, out?: Vec3, glow = 0): void {
    this.tri(a, b, c, color, out, 1, glow);
    this.tri(a, c, d, color, out, 1, glow);
  }
  /** A box around `o`, half sizes along R, U, F. */
  box(o: Vec3, hx: number, hy: number, hz: number, color: Vec3, glow = 0, R: Vec3 = [1, 0, 0], U: Vec3 = [0, 1, 0], F: Vec3 = [0, 0, -1]): void {
    const at = (i: number, j: number, k: number): Vec3 => add(add(add(o, R, i * hx), U, j * hy), F, k * hz);
    for (const s of [-1, 1]) {
      this.quad(at(s, -1, -1), at(s, 1, -1), at(s, 1, 1), at(s, -1, 1), color, [R[0] * s, R[1] * s, R[2] * s], glow);
      this.quad(at(-1, s, -1), at(1, s, -1), at(1, s, 1), at(-1, s, 1), color, [U[0] * s, U[1] * s, U[2] * s], glow);
      this.quad(at(-1, -1, s), at(1, -1, s), at(1, 1, s), at(-1, 1, s), color, [F[0] * s, F[1] * s, F[2] * s], glow);
    }
  }
  /** A round post from a to b. */
  post(a: Vec3, b: Vec3, ra: number, rb: number, color: Vec3 | [Vec3, Vec3], n = 5): void {
    const F = norm(add(b, a, -1));
    const R = norm(cross(F, Math.abs(F[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const U = cross(R, F);
    const [ca, cb] = (Array.isArray(color[0]) ? color : [color, color]) as [Vec3, Vec3];
    for (let i = 0; i < n; i++) {
      const [p, q] = [(i / n) * TAU, ((i + 1) / n) * TAU];
      const dp = add([R[0] * Math.cos(p), R[1] * Math.cos(p), R[2] * Math.cos(p)], U, Math.sin(p));
      const dq = add([R[0] * Math.cos(q), R[1] * Math.cos(q), R[2] * Math.cos(q)], U, Math.sin(q));
      const [a0, a1, b0, b1] = [add(a, dp, ra), add(a, dq, ra), add(b, dp, rb), add(b, dq, rb)];
      for (const [v, m, c] of [[a0, dp, ca], [a1, dq, ca], [b0, dp, cb], [a1, dq, ca], [b1, dq, cb], [b0, dp, cb]] as [Vec3, Vec3, Vec3][]) this.v(v, m, c);
    }
  }
  /** Everything from vertex `from` on gets this light: a tree in the shadow of a ridge is dark. */
  dim(from: number, light: number): void {
    for (let i = from * 11 + 6; i < this.a.length; i += 11) this.a[i] = light;
  }

  pack(): ArrayBuffer {
    const { a, count } = this;
    const data = new ArrayBuffer(count * 20);
    const f = new Float32Array(data);
    const i = new Int8Array(data);
    const u = new Uint8Array(data);
    for (let k = 0; k < count; k++) {
      const s = k * 11;
      f[k * 5] = a[s]!;
      f[k * 5 + 1] = a[s + 1]!;
      f[k * 5 + 2] = a[s + 2]!;
      const b = k * 20 + 12;
      for (let c = 0; c < 4; c++) i[b + c] = signed(a[s + 3 + c]!);
      for (let c = 0; c < 4; c++) u[b + 4 + c] = byte(a[s + 7 + c]!);
    }
    return data;
  }
}

const mixed = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const WHITE: Vec3 = [0.9, 0.93, 0.98];
const BARK: Vec3 = [0.24, 0.17, 0.13];

/** A tree seen from near. `v` of 0..1 makes every one a little different. */
function treeNear(m: Mesh, kind: TreeKind, look: Look, x: number, y: number, z: number, s: number, v: number): void {
  const dark = mixed(look.needles, [look.needles[0] * 1.5, look.needles[1] * 1.35, look.needles[2] * 1.1], v);
  if (kind === 'birch') {
    const lean = (v - 0.5) * 0.9;
    const top: Vec3 = [x + lean * s, y + 7.4 * s, z + (hash(v * 999 | 0, 1, 2) - 0.5) * 0.8 * s];
    const mid = add([x, y, z], add(top, [x, y, z], -1), 0.5);
    const bark: Vec3 = [0.88, 0.86, 0.85];
    m.post([x, y, z], [mid[0], mid[1], mid[2]], 0.17 * s, 0.11 * s, [[0.42, 0.38, 0.37], bark], 5);
    m.post(mid, top, 0.11 * s, 0.03 * s, [bark, [0.6, 0.55, 0.54]], 4);
    // Branches go up and hang over at the ends, with frost on them.
    for (let i = 0; i < 13; i++) {
      const k = 0.3 + (i / 13) * 0.68;
      const a = i * 2.4 + v * 6;
      const l = (2.5 - k * 1.7) * s;
      const from = add([x, y, z], add(top, [x, y, z], -1), k);
      const dir: Vec3 = [Math.cos(a), 0, Math.sin(a)];
      const knee: Vec3 = [from[0] + dir[0] * l * 0.6, from[1] + l * 0.62, from[2] + dir[2] * l * 0.6];
      const end: Vec3 = [from[0] + dir[0] * l * 1.15, from[1] + l * 0.4, from[2] + dir[2] * l * 1.15];
      const side: Vec3 = [-dir[2] * 0.05 * s, 0, dir[0] * 0.05 * s];
      m.tri(add(from, side), add(from, side, -1), knee, [look.needles, look.needles, WHITE], [0, 1, 0]);
      m.tri(add(knee, [0, 0.12 * s, 0]), add(knee, [0, -0.05 * s, 0]), end, [WHITE, look.needles, WHITE], [0, 1, 0]);
      for (const w of [0.55, 0.9]) {
        const p = add(knee, add(end, knee, -1), w);
        m.tri(add(p, side, 2.4), add(p, side, -2.4), [p[0] + dir[0] * 0.15 * s, p[1] - 0.95 * s, p[2] + dir[2] * 0.15 * s], [WHITE, WHITE, look.needles], [dir[0], 0.4, dir[2]]);
      }
    }
    return;
  }
  // Storeys of branches: a star that hangs down at its points, dark below, snow on top.
  const plan: [from: number, radius: number, high: number][] =
    kind === 'thin' ? [[0.7, 0.95, 2.6], [2.3, 0.8, 2.5], [3.9, 0.62, 2.4], [5.4, 0.42, 2.2]] : kind === 'larch' ? [[0.9, 2.0, 2.7], [2.5, 1.6, 2.5], [4, 1.15, 2.5], [5.4, 0.7, 2.2]] : [[0.5, 1.9, 2.9], [2.0, 1.55, 2.7], [3.5, 1.15, 2.5], [4.9, 0.74, 2.5]];
  const snowy = kind === 'thin' ? 0.5 : kind === 'larch' ? 0.62 : 0.86;
  m.post([x, y - 0.4, z], [x, y + plan[0]![0] * s + 0.5, z], 0.2 * s, 0.16 * s, BARK, 4);
  const points = 5;
  plan.forEach(([b, r, high], storey) => {
    const tip: Vec3 = [x + (v - 0.5) * 0.12 * b * s, y + (b + high) * s, z];
    const turnBy = storey * 0.7 + v * 6.3;
    const rim: Vec3[] = [];
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * TAU + turnBy;
      const k = i & 1 ? 0.66 : 0.92 + 0.2 * hash(i, storey, (v * 1000) | 0);
      rim.push([x + Math.cos(a) * r * k * s, y + (b + (i & 1 ? 0.34 : 0)) * s, z + Math.sin(a) * r * k * s]);
    }
    const white = mixed(dark, WHITE, snowy);
    const half = mixed(dark, WHITE, snowy * 0.32);
    rim.forEach((p, i) => {
      const q = rim[(i + 1) % rim.length]!;
      const a = ((i + 0.5) / rim.length) * TAU + turnBy;
      const out: Vec3 = [Math.cos(a), 0.55, Math.sin(a)];
      m.tri(p, q, tip, [i & 1 ? dark : half, i & 1 ? half : dark, white], out);
    });
  });
}

/** The same tree from afar: a flat picture of a few triangles, turned to the slope. */
function treeFar(m: Mesh, kind: TreeKind, look: Look, x: number, y: number, z: number, s: number, v: number): void {
  const dark = mixed(look.needles, [look.needles[0] * 1.5, look.needles[1] * 1.35, look.needles[2] * 1.1], v);
  const n: Vec3 = [0, 1, 0];
  const flat = (a: Vec3, b: Vec3, c: Vec3, ca: Vec3, cb: Vec3, cc: Vec3): void => {
    m.v(a, n, ca, 0.75);
    m.v(b, n, cb, 0.75);
    m.v(c, n, cc, 0.75);
  };
  if (kind === 'birch') {
    const top: Vec3 = [x + (v - 0.5) * 0.9 * s, y + 7.4 * s, z];
    flat([x - 0.17 * s, y, z], [x + 0.17 * s, y, z], top, [0.6, 0.56, 0.55], [0.8, 0.78, 0.78], WHITE);
    for (const [k, w] of [[0.45, 1.9], [0.62, 1.6], [0.8, 1.1]] as const) {
      const cy = y + 7.4 * s * k;
      flat([x, cy - 0.6 * s, z], [x - w * s, cy + 1.1 * s, z], [x + (v - 0.5) * s * k, cy + 1.7 * s, z], look.needles, WHITE, WHITE);
      flat([x, cy - 0.6 * s, z], [x + w * s, cy + 1.2 * s, z], [x + (v - 0.5) * s * k, cy + 1.7 * s, z], look.needles, WHITE, WHITE);
    }
    return;
  }
  const wide = kind === 'thin' ? 0.9 : kind === 'larch' ? 1.85 : 1.8;
  const tall = kind === 'thin' ? 7.6 : 7.4;
  const white = mixed(dark, WHITE, kind === 'spruce' ? 0.7 : 0.4);
  for (const [b, w, h] of [[0.4, wide, tall * 0.5], [tall * 0.27, wide * 0.78, tall * 0.44], [tall * 0.5, wide * 0.52, tall * 0.5]] as const) {
    flat([x - w * s, y + b * s, z], [x + w * s, y + b * s, z], [x, y + (b + h) * s, z], dark, mixed(dark, WHITE, 0.12), white);
  }
}

/** Sorts groups of vertices down the hill and marks where every BUCKET begins. */
class Buckets {
  private readonly rows: Mesh[] = [];
  at(d: number): Mesh {
    const k = Math.max(0, Math.floor((d - FROM) / BUCKET));
    while (this.rows.length <= k) this.rows.push(new Mesh());
    return this.rows[k]!;
  }
  pack(): Row {
    const starts = new Uint32Array(this.rows.length + 1);
    this.rows.forEach((m, i) => (starts[i + 1] = starts[i]! + m.count));
    const data = new Uint8Array(starts[this.rows.length]! * 20);
    this.rows.forEach((m, i) => data.set(new Uint8Array(m.pack()), starts[i]! * 20));
    return { data: data.buffer, starts };
  }
}

const GRANITE: Vec3 = [0.36, 0.33, 0.36];

function buildThings(hill: Hill, look: Look, around: { height: (x: number, d: number) => number; sea: number }): Pick<SceneData, 'near' | 'distant' | 'shadows' | 'things'> {
  const near = new Buckets();
  const distant = new Buckets();
  const shadows = new Buckets();
  const lit = (x: number, y: number, d: number): number => sunAt(look, (a, b) => hill.height(a, b), x, y, d, 6, 200, 1.3);

  for (const t of hill.data.trees) {
    const y = hill.height(t.x, t.d) - 0.3;
    const v = hash(Math.round(t.x * 7), Math.round(t.d * 7), 5);
    const m = near.at(t.d);
    const from = m.count;
    treeNear(m, look.tree, look, t.x, y, -t.d, t.s, v);
    m.dim(from, 0.25 + 0.75 * lit(t.x, y + 4, t.d));
    treeFar(distant.at(t.d), look.tree, look, t.x, y, -t.d, t.s, v);
  }
  for (const t of hill.data.rocks) {
    const m = near.at(t.d);
    const y = hill.height(t.x, t.d);
    const ring: Vec3[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const k = t.s * (0.8 + 0.4 * hash(i, t.x | 0, 3));
      ring.push([t.x + Math.cos(a) * k, y - 0.4, -t.d + Math.sin(a) * k]);
    }
    const tip: Vec3 = [t.x + 0.1, y + t.s * 0.95, -t.d];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % 7]!;
      const [p, q] = [a, b].map((c): Vec3 => [lerp(c[0], tip[0], 0.35), y + t.s * 0.62, lerp(c[2], tip[2], 0.35)]) as [Vec3, Vec3];
      const out: Vec3 = [(a[0] + b[0]) / 2 - t.x, 0.3, (a[2] + b[2]) / 2 + t.d];
      m.tri(a, b, p, GRANITE, out);
      m.tri(b, q, p, GRANITE, out);
      m.tri(p, q, tip, WHITE, [0, 1, 0]);
      distant.at(t.d).tri(a, b, tip, i & 1 ? GRANITE : WHITE, out);
    });
  }

  // Woods on the slopes around.
  const r = createRng(5 + hill.seed);
  const kind: TreeKind = look.tree;
  for (let i = 0; i < 5200 * look.far.woods; i++) {
    const a = (r() * 2 - 1) * 1100;
    const d = -40 + r() * 1750;
    if ((Math.abs(a) < RIM + 6 && d < hill.end + 122) || noise(a / 90, d / 120, 4) < 0.16 - r() * r() * 0.6) continue;
    const y = around.height(a, d);
    if (y < around.sea + 4) continue;
    if (Math.abs(around.height(a + 6, d) - y) > 7 || Math.abs(around.height(a, d + 6) - y) > 8) continue;
    treeFar(distant.at(d), kind, look, a, y - 0.6, -d, 1.1 + r() * 1.2, r());
  }

  // The shadows of trees and stones lie on the snow: a flat dark tongue away from the sun.
  const [sx, sy, sz] = look.sun;
  const flat = Math.hypot(sx, sz);
  const ux = -sx / flat;
  const ud = sz / flat;
  const long = Math.min(17, (6.6 * flat) / sy * 0.8);
  const shadow: Vec3 = [look.shade[0] * 0.66, look.shade[1] * 0.72, look.shade[2] * 0.82];
  const lay = (x: number, d: number, size: number, width: number, dark: number): void => {
    const m = shadows.at(d);
    const p = (k: number, s: number): Vec3 => {
      const w = width * (1 - k * 0.94) * s;
      const px = x + ux * long * size * k - ud * w;
      const pd = d + ud * long * size * k + ux * w;
      return [px, hill.height(px, pd) + 0.12, -pd];
    };
    for (let i = 0; i < 4; i++) {
      const [a, b, c, e] = [p(i / 4, -1), p(i / 4, 1), p((i + 1) / 4, 1), p((i + 1) / 4, -1)];
      for (const v of [a, b, c, a, c, e]) m.v(v, [0, 1, 0], shadow, 1, dark * (1 - (i / 4) * 0.35));
    }
  };
  for (const t of hill.data.trees) {
    const l = lit(t.x, hill.height(t.x, t.d) + 2, t.d);
    if (l > 0.2) lay(t.x, t.d, t.s, (look.tree === 'birch' ? 0.8 : look.tree === 'thin' ? 0.95 : 1.7) * t.s, (look.tree === 'birch' ? 0.28 : 0.46) * l);
  }
  for (const t of hill.data.rocks) lay(t.x, t.d, t.s * 0.17, t.s, 0.42);

  const things = new Mesh();
  buildStart(things, hill);
  buildFinish(things, hill, look);
  if (look.far.sea) buildSea(things, hill, look, around.sea);
  return { near: near.pack(), distant: distant.pack(), shadows: shadows.pack(), things: things.pack() };
}

const HOT: Vec3 = [0.91, 0.26, 0.12];
const CREAM: Vec3 = [1, 0.98, 0.94];
const WOOD: Vec3 = [0.42, 0.27, 0.17];
const DARKWOOD: Vec3 = [0.3, 0.19, 0.12];

function buildStart(m: Mesh, hill: Hill): void {
  for (const s of [-1, 1]) {
    const y = hill.height(s * 14, 1);
    m.post([s * 14, y - 0.5, -1], [s * 14, y + 3.4, -1], 0.12, 0.09, DARKWOOD);
    m.tri([s * 14, y + 3.4, -1], [s * 14, y + 2.2, -1], [s * 16.4, y + 2.8, -1.3], HOT, [0, 0.3, 1]);
  }
}

function buildFinish(m: Mesh, hill: Hill, look: Look): void {
  const { end } = hill;
  const at = (x: number, d: number): number => hill.height(x, d);
  const mid = at(0, end);
  if (look.house === 'torii') {
    // A red gate over the finish.
    const red: Vec3 = [0.8, 0.2, 0.1];
    const top = mid + 13;
    for (const s of [-1, 1]) {
      const y = at(s * 24, end);
      m.post([s * 24, y - 1, -end], [s * 23, top, -end], 0.85, 0.72, red, 8);
      m.post([s * 24, y - 1, -end], [s * 23.9, y + 0.9, -end], 1.05, 1, [0.12, 0.11, 0.13], 8);
    }
    m.box([0, top - 3.1, -end], 25, 0.5, 0.42, red);
    for (let i = -6; i < 6; i++) {
      // The upper beam is bent up at its ends.
      const [a, b] = [(i * 29.5) / 6, ((i + 1) * 29.5) / 6];
      const up = (x: number): number => top + 0.55 + (x / 29.5) ** 2 * 1.5;
      for (const [lift, half, c, deep] of [[0, 0.55, red, 0.7], [0.85, 0.32, [0.14, 0.13, 0.16], 0.95], [1.32, 0.2, WHITE, 0.9]] as [number, number, Vec3, number][]) {
        const p = (x: number, j: number, k: number): Vec3 => [x, up(x) + lift + j * half, -end + k * deep];
        for (const k of [-1, 1]) m.quad(p(a, -1, k), p(b, -1, k), p(b, 1, k), p(a, 1, k), c, [0, 0, k]);
        m.quad(p(a, 1, -1), p(b, 1, -1), p(b, 1, 1), p(a, 1, 1), c, [0, 1, 0]);
        m.quad(p(a, -1, -1), p(b, -1, -1), p(b, -1, 1), p(a, -1, 1), c, [0, -1, 0]);
      }
    }
    m.box([0, top - 1.4, -end], 0.9, 1.35, 0.3, [0.16, 0.15, 0.18]);
  } else {
    for (const s of [-1, 1]) m.post([s * 24, at(s * 24, end) - 1, -end], [s * 24, mid + 8.4, -end], 0.3, 0.24, DARKWOOD, 6);
    for (let i = 0; i < 12; i++) m.box([-22 + i * 4, mid + 7.1, -end], 2, 0.95, 0.08, i % 2 ? CREAM : HOT);
  }
  // A line of dye across the snow.
  for (let i = -12; i < 12; i++) {
    const [a, b] = [i * 2, i * 2 + 2];
    const q = (x: number, d: number): Vec3 => [x, at(x, d) + 0.1, -d];
    m.quad(q(a, end - 0.5), q(b, end - 0.5), q(b, end + 0.5), q(a, end + 0.5), HOT, [0, 1, 0]);
  }

  const [x, d] = [40, end + 26];
  const y = Math.min(at(x - 6, d), at(x + 6, d), at(x, d + 4)) - 0.2;
  const warm: Vec3 = [1, 0.75, 0.36];
  const house = (cx: number, cd: number, w: number, high: number, deep: number, roof: number, wall: Vec3, over: number, roofColor: Vec3): void => {
    const z = -cd;
    m.box([cx, y + high / 2, z], w, high / 2, deep, wall);
    const [e, r] = [deep + over, y + high + roof];
    for (const s of [-1, 1]) {
      const eave = y + high - over * (roof / deep) * 0.55;
      m.quad([cx - w - over, eave, z + s * e], [cx + w + over, eave, z + s * e], [cx + w + over, r, z], [cx - w - over, r, z], roofColor, [0, 1, s]);
      // The snow on the roof is thick: its edge is seen.
      m.quad([cx - w - over, eave, z + s * e], [cx + w + over, eave, z + s * e], [cx + w + over, eave - 0.5, z + s * e], [cx - w - over, eave - 0.5, z + s * e], mixed(roofColor, [0.6, 0.68, 0.85], 0.4), [0, 0, s]);
      m.tri([cx + s * w, y + high, z - deep], [cx + s * w, y + high, z + deep], [cx + s * w, r - 0.2, z], wall, [s, 0, 0]);
    }
  };
  if (look.house === 'kolyba') {
    // A kolyba of round logs under a high roof, with a window lit and a fence of poles.
    house(x, d, 5, 3, 3.6, 5, WOOD, 1.3, WHITE);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) m.post([x - 5.3, y + 0.25 + i * 0.5, -d + s * 3.62], [x + 5.3, y + 0.25 + i * 0.5, -d + s * 3.62], 0.27, 0.27, i & 1 ? WOOD : DARKWOOD, 5);
    for (const q of [-2.7, 2.7]) m.box([x + q, y + 1.75, -d + 3.9], 0.62, 0.55, 0.1, warm, 1);
    m.box([x, y + 1.15, -d + 3.9], 0.62, 1.15, 0.1, [0.2, 0.12, 0.08]);
    m.box([x + 2.6, y + 7.4, -d - 0.6], 0.45, 1.3, 0.45, [0.45, 0.4, 0.4]);
    m.box([x + 2.6, y + 8.8, -d - 0.6], 0.55, 0.16, 0.55, WHITE);
    for (let i = 0; i < 9; i++) {
      const [fx, fd] = [x - 15 + i * 3.4, d - 9];
      const fy = at(fx, fd);
      m.post([fx, fy - 0.3, -fd], [fx + 0.2, fy + 1.5, -fd], 0.09, 0.07, DARKWOOD, 4);
      if (i < 8) for (const h of [0.55, 1.1]) m.post([fx - 0.4, fy + h, -fd + 0.1], [fx + 3.8, at(fx + 3.4, fd) + h + 0.12, -fd + 0.1], 0.07, 0.07, WOOD, 4);
    }
    // A stack of hay on its pole.
    const [hx, hd] = [x - 13, d + 7];
    const hy = at(hx, hd);
    m.post([hx, hy, -hd], [hx, hy + 2.6, -hd], 1.7, 1.5, [0.62, 0.5, 0.27], 8);
    m.post([hx, hy + 2.6, -hd], [hx, hy + 5.2, -hd], 1.55, 0.1, [[0.8, 0.8, 0.8], WHITE], 8);
    m.post([hx, hy + 5, -hd], [hx, hy + 6.2, -hd], 0.07, 0.05, DARKWOOD, 4);
  } else if (look.house === 'hut') {
    const stone: Vec3 = [0.47, 0.45, 0.45];
    house(x, d, 5.6, 4.6, 3.4, 2.2, stone, 0.7, WHITE);
    for (const q of [-3.4, 0, 3.4]) for (const h of [1.2, 3.3]) {
      if (q === 0 && h < 2) continue;
      m.box([x + q, y + h, -d + 3.45], 0.42, 0.5, 0.08, warm, 1);
      for (const s of [-1, 1]) m.box([x + q + s * 0.7, y + h, -d + 3.45], 0.25, 0.52, 0.07, [0.7, 0.16, 0.12]);
    }
    m.box([x, y + 1.1, -d + 3.45], 0.6, 1.1, 0.08, [0.28, 0.17, 0.1]);
    m.box([x - 3.4, y + 6.6, -d], 0.5, 1.1, 0.5, stone);
    m.box([x - 3.4, y + 7.8, -d], 0.6, 0.15, 0.6, WHITE);
  } else if (look.house === 'cabin') {
    house(x, d, 4.4, 2.6, 3.2, 2.7, [0.38, 0.24, 0.17], 1.1, WHITE);
    for (const q of [-2.4, 2.4]) m.box([x + q, y + 1.5, -d + 3.25], 0.6, 0.5, 0.08, warm, 1);
    m.box([x, y + 1, -d + 3.25], 0.55, 1, 0.08, [0.2, 0.32, 0.34]);
    m.post([x + 2.4, y + 3.4, -d - 1], [x + 2.4, y + 6.4, -d - 1], 0.16, 0.16, [0.2, 0.2, 0.22], 6);
    // A small red aeroplane on skis waits below.
    const [px, pd] = [x - 84, d + 4];
    const py = at(px, pd) + 1.5;
    const red: Vec3 = [0.82, 0.17, 0.12];
    m.post([px, py, -pd + 3.4], [px, py + 0.3, -pd], 0.55, 0.95, red, 8);
    m.post([px, py + 0.3, -pd], [px, py + 0.9, -pd - 5.4], 0.95, 0.2, [red, CREAM], 8);
    m.box([px, py + 1.35, -pd + 0.4], 6.4, 0.1, 0.85, CREAM);
    m.box([px, py + 1.5, -pd - 5.2], 0.08, 0.95, 0.6, red);
    m.box([px, py + 0.95, -pd - 5.2], 1.9, 0.07, 0.5, CREAM);
    for (const s of [-1, 1]) {
      m.box([px + s * 1.15, py - 1.3, -pd + 0.5], 0.16, 0.06, 1.6, [0.75, 0.76, 0.8]);
      m.post([px + s * 0.4, py - 0.4, -pd + 0.4], [px + s * 1.15, py - 1.25, -pd + 0.4], 0.07, 0.07, GRANITE, 4);
    }
  } else {
    // A tea house with a wide roof.
    house(x, d, 4.6, 2.7, 3.4, 2.4, [0.75, 0.7, 0.62], 1.7, WHITE);
    m.box([x, y + 1.3, -d + 3.45], 3.6, 1, 0.06, warm, 0.85);
    for (let i = -4; i <= 4; i++) m.box([x + i * 0.9, y + 1.3, -d + 3.52], 0.06, 1.05, 0.05, DARKWOOD);
    for (const h of [0.6, 1.3, 2]) m.box([x, y + h, -d + 3.52], 3.6, 0.04, 0.05, DARKWOOD);
  }
}

/** The ocean: flat, and bright under the sun. */
function buildSea(m: Mesh, hill: Hill, look: Look, level: number): void {
  const water: Vec3 = [0.2, 0.27, 0.42];
  const xs = [-5200, -3400, -2300, -1600, -1100, -700, -350, 0, 350, 700, 1100, 1600, 2300, 3400, 5200];
  const ds = [150, 450, 800, 1250, 1800, 2500, 3400, 5200].map((d) => hill.end + d);
  const az = Math.atan2(look.sun[0], -look.sun[2]);
  const color = (x: number, d: number): Vec3 => {
    const a = Math.atan2(x, d);
    const near = Math.exp(-(((a - az) / 0.34) ** 2));
    return [lerp(water[0], 1, near * 0.85), lerp(water[1], 0.72, near * 0.85), lerp(water[2], 0.5, near * 0.7)];
  };
  for (let j = 0; j < ds.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const q = ([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const).map(([a, b]): [Vec3, Vec3] => [[xs[a]!, level, -ds[b]!], color(xs[a]!, ds[b]!)]);
      for (const k of [0, 1, 2, 0, 2, 3]) m.v(q[k]![0], [0, 1, 0], q[k]![1], 0, 1);
    }
  }
}

export function buildScene(hill: Hill, look: Look): SceneData {
  const around = surroundings(hill, look);
  return { mist: around.mist, ...buildGround(hill, look), ...buildFar(hill, look, around), ...buildThings(hill, look, around) };
}

/** What can be handed over to another thread without copying. */
export const buffersOf = (s: SceneData): ArrayBuffer[] => [s.ground, s.heights.buffer, s.far, s.farIndex.buffer, s.near.data, s.near.starts.buffer, s.distant.data, s.distant.starts.buffer, s.shadows.data, s.shadows.starts.buffer, s.things];
