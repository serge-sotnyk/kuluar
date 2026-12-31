// The skier: a body of soft round parts on seventeen bones, and the way it
// moves. The legs reach for the skis, the shoulders stay level in a turn, the
// arms keep the balance in the air. No faces: goggles and a scarf.

import { clamp, lerp, smooth, TAU } from '../core/math.ts';
import type { Moving } from '../core/tape.ts';
import { BONES } from './shaders.ts';
import { add, blend, cross, dot, norm, times, turn, type Vec3 } from './vec.ts';

export type Hat = 'helmet' | 'pompon' | 'kuchma' | 'cap' | 'band' | 'hood';
export interface Outfit {
  jacket: Vec3;
  trousers: Vec3;
  hat: Vec3;
  /** The scarf and the stripe on the chest. */
  scarf: Vec3;
  skis: Vec3;
  /** The bag on the back, or the fur of a keptar. */
  back: Vec3;
  head: Hat;
  braids: 0 | 1 | 2;
  bag: boolean;
}

/** Larger than life, to be seen well from behind. */
export const SIZE = 1.35;

const [PELVIS, TORSO, HEAD, THIGH, SHIN, BOOT, UPPER, FORE, POLE, SKI] = [0, 1, 2, 3, 5, 7, 9, 11, 13, 15];
/** Places in the palette. */
const [JACKET, TROUSERS, DARK, HAT, ACCENT, SKIS, BACK, SKIN] = [0, 1, 2, 3, 4, 5, 6, 7];

export function palette(o: Outfit): Float32Array {
  const out = new Float32Array(24);
  [o.jacket, o.trousers, [0.11, 0.12, 0.17] as Vec3, o.hat, o.scarf, o.skis, o.back, [0.86, 0.64, 0.52] as Vec3].forEach((c, i) => out.set(c, i * 3));
  return out;
}

/** A ring of a round part: how far along the bone, its half axes, and where its middle is. */
type Ring = [z: number, rx: number, ry: number, x?: number, y?: number, color?: number];

/** The body as triangles in the "things" format: bone and palette place instead of a colour. */
export function buildFigure(o: Outfit, round: number): { data: ArrayBuffer; count: number } {
  const a: number[] = [];
  const v = (bone: number, color: number, p: Vec3, n: Vec3): void => void a.push(p[0], p[1], p[2], n[0], n[1], n[2], bone, color);
  const loft = (bone: number, color: number, rings: readonly Ring[], sides = round): void => {
    const at = (r: Ring, k: number): [Vec3, Vec3] => {
      const [c, s] = [Math.cos((k / sides) * TAU), Math.sin((k / sides) * TAU)];
      return [[(r[3] ?? 0) + c * r[1], (r[4] ?? 0) + s * r[2], r[0]], norm([c / Math.max(r[1], 0.01), s / Math.max(r[2], 0.01), 0])];
    };
    for (let i = 0; i < rings.length - 1; i++) {
      const [p, q] = [rings[i]!, rings[i + 1]!];
      const long = q[0] - p[0];
      const tilt = Math.atan2(p[1] - q[1], Math.abs(long) + 1e-4) * Math.sign(long || 1);
      const col = p[5] ?? color;
      for (let k = 0; k < sides; k++) {
        const [a0, n0] = at(p, k);
        const [a1, n1] = at(p, k + 1);
        const [b0, m0] = at(q, k);
        const [b1, m1] = at(q, k + 1);
        const lean = (n: Vec3): Vec3 => norm([n[0] * Math.cos(tilt), n[1] * Math.cos(tilt), Math.sin(tilt)]);
        for (const [pt, n] of [[a0, n0], [a1, n1], [b0, m0], [a1, n1], [b1, m1], [b0, m0]] as const) v(bone, col, pt, lean(n));
      }
    }
  };
  /** A ball as a loft. */
  const ball = (bone: number, color: number, z: number, r: number, rx = r, ry = r, x = 0, y = 0): void =>
    loft(bone, color, [-1, -0.8, -0.35, 0.2, 0.7, 1].map((t): Ring => [z + t * r, rx * Math.sqrt(1 - t * t) + 0.001, ry * Math.sqrt(1 - t * t) + 0.001, x, y]));
  const slab = (bone: number, color: number, c: Vec3, hx: number, hy: number, hz: number): void => {
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const n: Vec3 = [0, 0, 0];
      n[ax] = s;
      const h = [hx, hy, hz];
      const [u, w] = [(ax + 1) % 3, (ax + 2) % 3];
      const p = (i: number, j: number): Vec3 => {
        const q: Vec3 = [c[0], c[1], c[2]];
        q[ax] = q[ax]! + s * h[ax]!;
        q[u] = q[u]! + i * h[u]!;
        q[w] = q[w]! + j * h[w]!;
        return q;
      };
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) v(bone, color, p(i, j), n);
    }
  };

  // The hips and the trunk: z goes up the spine, y looks forward.
  loft(PELVIS, TROUSERS, [[-0.13, 0.05, 0.05], [-0.1, 0.13, 0.11], [0, 0.165, 0.13], [0.1, 0.15, 0.115]]);
  loft(TORSO, JACKET, [[-0.07, 0.168, 0.125], [0.0, 0.176, 0.135], [0.16, 0.168, 0.132], [0.27, 0.19, 0.142, 0, 0, ACCENT], [0.325, 0.2, 0.146], [0.43, 0.205, 0.135], [0.5, 0.165, 0.11], [0.545, 0.085, 0.08], [0.56, 0.06, 0.06]]);
  if (o.bag) {
    loft(TORSO, BACK, [[0.02, 0.1, 0.05, 0, -0.16], [0.05, 0.14, 0.085, 0, -0.18], [0.24, 0.15, 0.1, 0, -0.185], [0.4, 0.135, 0.08, 0, -0.165], [0.47, 0.06, 0.03, 0, -0.14]]);
    slab(TORSO, ACCENT, [0, -0.285, 0.2], 0.07, 0.012, 0.05);
  } else {
    // A keptar: fur along its lower edge and the collar.
    loft(TORSO, BACK, [[-0.1, 0.18, 0.137], [-0.075, 0.2, 0.158], [-0.03, 0.198, 0.156], [0, 0.18, 0.138]]);
    loft(TORSO, BACK, [[0.5, 0.1, 0.1], [0.52, 0.13, 0.125], [0.57, 0.12, 0.115], [0.59, 0.08, 0.08]]);
  }
  // The scarf around the neck.
  loft(TORSO, ACCENT, [[0.525, 0.07, 0.07], [0.54, 0.105, 0.105], [0.59, 0.1, 0.102], [0.61, 0.06, 0.06]]);

  // The head: z up, y forward.
  ball(HEAD, SKIN, 0.13, 0.115, 0.098, 0.108);
  loft(HEAD, DARK, [[0.105, 0.092, 0.05, 0, 0.056], [0.12, 0.1, 0.064, 0, 0.058], [0.168, 0.102, 0.064, 0, 0.056], [0.182, 0.09, 0.05, 0, 0.05]]);
  if (o.head === 'helmet') {
    loft(HEAD, HAT, [[0.07, 0.11, 0.1, 0, -0.035], [0.12, 0.122, 0.112, 0, -0.03], [0.19, 0.125, 0.135, 0, -0.005], [0.235, 0.112, 0.124], [0.27, 0.075, 0.085], [0.284, 0.001, 0.001]]);
  } else if (o.head === 'pompon') {
    loft(HEAD, HAT, [[0.155, 0.113, 0.122, 0, -0.006, ACCENT], [0.195, 0.115, 0.124, 0, -0.006], [0.24, 0.1, 0.108], [0.285, 0.06, 0.066], [0.305, 0.001, 0.001]]);
    ball(HEAD, ACCENT, 0.33, 0.045);
  } else if (o.head === 'kuchma') {
    loft(HEAD, HAT, [[0.14, 0.11, 0.12], [0.155, 0.135, 0.145], [0.24, 0.14, 0.15], [0.33, 0.125, 0.135], [0.355, 0.09, 0.1], [0.36, 0.001, 0.001]]);
  } else if (o.head === 'cap') {
    loft(HEAD, HAT, [[0.16, 0.108, 0.118], [0.2, 0.11, 0.12], [0.25, 0.09, 0.098], [0.272, 0.05, 0.05], [0.276, 0.001, 0.001]]);
    // Its peak looks back.
    slab(HEAD, HAT, [0, -0.17, 0.172], 0.075, 0.06, 0.008);
  } else if (o.head === 'band') {
    loft(HEAD, DARK, [[0.05, 0.08, 0.08, 0, -0.03], [0.13, 0.106, 0.112, 0, -0.022], [0.2, 0.103, 0.11, 0, -0.012], [0.245, 0.06, 0.07, 0, -0.01], [0.256, 0.001, 0.001]]);
    loft(HEAD, HAT, [[0.15, 0.108, 0.118], [0.157, 0.116, 0.126], [0.2, 0.114, 0.124], [0.207, 0.1, 0.108]]);
  } else {
    loft(HEAD, HAT, [[-0.02, 0.09, 0.09, 0, -0.04], [0.05, 0.118, 0.115, 0, -0.04], [0.16, 0.13, 0.13, 0, -0.022], [0.235, 0.11, 0.118, 0, -0.012], [0.29, 0.05, 0.06, 0, -0.05], [0.31, 0.001, 0.001, 0, -0.07]]);
  }
  for (let i = 0; i < o.braids; i++) {
    const s = o.braids === 1 ? 0 : i * 2 - 1;
    loft(HEAD, DARK, [[0.12, 0.03, 0.03, s * 0.08, -0.09], [0.04, 0.036, 0.034, s * 0.1, -0.12], [-0.06, 0.03, 0.03, s * 0.11, -0.145], [-0.17, 0.028, 0.026, s * 0.11, -0.155], [-0.19, 0.02, 0.02, s * 0.11, -0.155, ACCENT], [-0.23, 0.026, 0.026, s * 0.11, -0.155, ACCENT], [-0.25, 0.001, 0.001, s * 0.11, -0.155]], 5);
  }

  for (const s of [0, 1]) {
    const side = s * 2 - 1;
    loft(THIGH + s, TROUSERS, [[-0.06, 0.06, 0.06], [-0.02, 0.1, 0.105], [0.1, 0.103, 0.11], [0.28, 0.084, 0.09], [0.4, 0.073, 0.08], [0.46, 0.066, 0.07], [0.5, 0.03, 0.03]]);
    loft(SHIN + s, TROUSERS, [[-0.05, 0.03, 0.03], [-0.01, 0.07, 0.074], [0.1, 0.075, 0.08], [0.25, 0.077, 0.082], [0.35, 0.082, 0.09], [0.37, 0.05, 0.05]]);
    // A boot on the ski: here z looks along the ski, y up, x to the right.
    loft(BOOT + s, DARK, [[-0.15, 0.04, 0.05, 0, 0.09], [-0.13, 0.055, 0.075, 0, 0.1], [0.02, 0.06, 0.08, 0, 0.105], [0.13, 0.055, 0.05, 0, 0.08], [0.185, 0.035, 0.03, 0, 0.065]], 6);
    slab(BOOT + s, DARK, [0, 0.19, -0.05], 0.062, 0.09, 0.075);
    slab(BOOT + s, ACCENT, [0, 0.135, 0.035], 0.063, 0.014, 0.05);
    ski(SKI + s);
    loft(UPPER + s, JACKET, [[-0.05, 0.04, 0.04], [-0.02, 0.074, 0.076], [0.08, 0.07, 0.072], [0.24, 0.058, 0.06], [0.31, 0.054, 0.056], [0.33, 0.03, 0.03]]);
    loft(FORE + s, JACKET, [[-0.03, 0.03, 0.03], [0, 0.056, 0.058], [0.14, 0.052, 0.054], [0.2, 0.05, 0.052, 0, 0, DARK], [0.225, 0.058, 0.058, 0, 0, DARK], [0.29, 0.056, 0.05, 0, 0, DARK], [0.33, 0.03, 0.03, 0, 0, DARK]]);
    loft(POLE + s, DARK, [[-0.1, 0.018, 0.018], [0.04, 0.018, 0.018], [0.05, 0.011, 0.011], [1.05, 0.008, 0.008], [1.16, 0.004, 0.004]], 4);
    loft(POLE + s, ACCENT, [[1.045, 0.008, 0.008], [1.05, 0.055, 0.055], [1.06, 0.008, 0.008]], 6);
    void side;
  }

  /** A ski: a narrow board, waisted, with a tip that is bent up. */
  function ski(bone: number): void {
    const cuts: [number, number, number][] = [[-0.86, 0.042, 0.03], [-0.78, 0.05, 0.004], [-0.4, 0.045, 0], [0.05, 0.04, 0.004], [0.55, 0.046, 0], [0.84, 0.053, 0.012], [0.96, 0.048, 0.05], [1.05, 0.03, 0.1], [1.08, 0.008, 0.125]];
    const thick = 0.018;
    for (let i = 0; i < cuts.length - 1; i++) {
      const [z0, w0, y0] = cuts[i]!;
      const [z1, w1, y1] = cuts[i + 1]!;
      const color = i === 1 || i === 5 ? ACCENT : SKIS;
      const slope = norm([0, z1 - z0, -(y1 - y0)]);
      const quad = (p: Vec3, q: Vec3, r: Vec3, t: Vec3, n: Vec3): void => {
        for (const c of [p, q, r, p, r, t]) v(bone, color, c, n);
      };
      quad([-w0, y0 + thick, z0], [w0, y0 + thick, z0], [w1, y1 + thick, z1], [-w1, y1 + thick, z1], slope);
      quad([-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1], times(slope, -1));
      for (const s of [-1, 1]) quad([s * w0, y0, z0], [s * w1, y1, z1], [s * w1, y1 + thick, z1], [s * w0, y0 + thick, z0], [s, 0, 0]);
    }
  }

  const count = a.length / 8;
  const data = new ArrayBuffer(count * 20);
  const f = new Float32Array(data);
  const n8 = new Int8Array(data);
  const u8 = new Uint8Array(data);
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 3; c++) f[i * 5 + c] = a[i * 8 + c]!;
    for (let c = 0; c < 3; c++) n8[i * 20 + 12 + c] = Math.round(a[i * 8 + 3 + c]! * 127);
    u8[i * 20 + 16] = a[i * 8 + 6]!;
    u8[i * 20 + 17] = a[i * 8 + 7]!;
  }
  return { data, count };
}

const ease = (now: number, want: number, dt: number, rate: number): number => now + (want - now) * (1 - Math.exp(-dt * rate));

export class Body {
  /** Three rows of four for every bone: what the shader wants. */
  readonly bones = new Float32Array(BONES * 12);
  /** Where the scarf is tied, and which way is back. */
  neck: Vec3 = [0, 0, 0];
  middle: Vec3 = [0, 0, 0];
  private lean = 0;
  private low = 0.25;
  private flight = 0;
  private bent = 0;
  private wide = 0;
  private aero = 0;
  private twist = 0;
  private up: Vec3 = [0, 1, 0];
  private jolt = 0;
  private lastVy = 0;
  private time = Math.random() * 9;

  /** `ground`: the normal of the snow, in the world. */
  update(b: Moving, ground: Vec3, dt: number): void {
    this.time += dt;
    const speed = Math.hypot(b.vx, b.vy, b.vd);
    const air = b.air > 0.12;
    this.flight = ease(this.flight, air ? 1 : 0, dt, air ? 7 : 12);
    this.lean = ease(this.lean, air ? b.e * 0.22 : clamp(b.e * speed * 0.052, -0.86, 0.86), dt, 11);
    this.wide = ease(this.wide, b.brake && !air ? 1 : 0, dt, 9);
    this.aero = ease(this.aero, !air && !b.brake && speed > 21 ? smooth(21, 29, speed) * (1 - Math.abs(b.e) * 0.7) : 0, dt, 3);
    this.bent = ease(this.bent, b.tuck && air ? 1 : 0, dt, 16);
    this.twist = ease(this.twist, clamp(b.e, -1, 1), dt, 6);
    // The knees work on every bump.
    const jump = clamp((b.vy - this.lastVy) / Math.max(dt, 1e-3) / 60, -1, 1);
    this.lastVy = b.vy;
    this.jolt = ease(this.jolt, air ? 0 : clamp(-jump, -0.12, 0.3), dt, 14);
    const low = clamp(0.2 + b.crouch * 1.15 + b.squash * 0.62 + this.bent * 0.5 + this.aero * 0.2 + Math.abs(this.lean) * 0.16 + this.jolt * 0.35 + this.wide * 0.1 - this.flight * 0.02, 0.02, 0.92);
    this.low = ease(this.low, low, dt, 18);
    this.up = norm(blend(this.up, air ? [0, 1, 0] : norm([ground[0], ground[1] + 0.35, ground[2]]), 1 - Math.exp(-dt * (air ? 5 : 16))));
    this.pose(b, speed);
  }

  private pose(b: Moving, speed: number): void {
    const { up, flight, wide, aero, twist, time } = this;
    const heading: Vec3 = [Math.sin(b.th), 0, -Math.cos(b.th)];
    let C = norm(add(heading, up, -dot(heading, up)));
    if (flight > 0.01) C = norm(add(C, [0, 1, 0], clamp(b.vy * 0.02, -0.32, 0.1) * flight));
    let A = norm(cross(C, up));
    let B = cross(A, C);
    let o: Vec3 = [b.x, b.y + 0.03, -b.d];
    let low = this.low;
    let lean = this.lean;
    let flail = 0;
    if (b.down > 0) {
      // Head over heels, then sitting in the snow, then up again.
      const t = 1.5 - b.down;
      const roll = smooth(0, 1.05, t) * TAU * 1.0 + smooth(0, 0.7, t) * 0;
      const lift = Math.sin(smooth(0, 1.05, t) * Math.PI) * 0.35;
      flail = 1 - smooth(0.8, 1.15, t);
      low = lerp(0.55, 0.92, smooth(0.3, 0.9, t)) * (1 - smooth(1.2, 1.5, t)) + 0.3 * smooth(1.2, 1.5, t);
      lean = Math.sin(t * 7) * 0.5 * flail;
      const centre = add(o, B, 0.62);
      const yaw = Math.sin(t * 4) * 0.5 * flail;
      A = turn(A, B, yaw);
      C = turn(C, B, yaw);
      B = turn(B, A, -roll);
      C = turn(C, A, -roll);
      o = add(add(centre, B, -0.62), up, lift);
    }
    const k = SIZE;
    const at = (x: number, y: number, z: number): Vec3 => add(add(add(o, A, x * k), B, y * k), C, z * k);

    // Feet: apart, the inner ski a little ahead.
    const gap = 0.15 + wide * 0.05 + Math.abs(lean) * 0.05 + flight * 0.05;
    const feet: Vec3[] = [];
    const roll = clamp(lean * 0.95, -0.8, 0.8);
    for (const s of [0, 1]) {
      const side = s * 2 - 1;
      const lead = side * lean * 0.2 + flail * Math.sin(time * 13 + s * 2.6) * 0.25;
      const gone = b.lost === s + 1;
      // The leg without a ski is held up behind.
      const high = gone ? 0.3 : flail * (0.12 + 0.12 * Math.sin(time * 11 + s * 3)) + flight * (0.03 + side * twist * 0.04);
      const p: Vec3 = [side * gap, high, lead - (gone ? 0.3 : 0)];
      feet.push(p);
      // Skis on edge; when braking the tails go apart and the tips together.
      const yaw = -side * wide * 0.3 + flail * side * 0.5 * Math.sin(time * 9);
      const c = norm(add(turn(C, B, yaw), B, gone ? -0.6 : flight * 0.05));
      const r0 = norm(cross(c, B));
      const r = turn(r0, c, roll + (wide > 0.1 ? side * wide * 0.25 : 0));
      const u = cross(r, c);
      const origin = at(p[0], p[1], p[2]);
      this.set(BOOT + s, r, u, c, origin, k);
      this.set(SKI + s, r, u, c, origin, gone ? 0 : k);
    }

    // The hips move into the turn, back and down when the knees bend.
    const height = lerp(0.9, 0.42, low);
    const inside = Math.sin(lean) * height;
    const hip: Vec3 = [inside * 0.92, Math.cos(lean) * height + 0.02, -0.06 - low * 0.24 + aero * -0.03 + flight * 0.02];
    // The trunk leans less than the legs and looks down the hill.
    const pitch = lerp(0.42, 0.85, clamp(low * 0.75 + aero * 0.75, 0, 1)) - wide * 0.24 - flight * (0.16 - this.bent * 0.35) + flail * 0.2;
    const roll2 = lean * 0.38;
    const face = -twist * 0.24 * (1 - flight) + flight * twist * 0.3;
    const spine = norm([Math.sin(roll2) * Math.cos(pitch), Math.cos(roll2) * Math.cos(pitch), Math.sin(pitch)]);
    const world = (q: Vec3): Vec3 => norm(add(add(times(A, q[0]), B, q[1]), C, q[2]));
    const S = world(spine);
    const across = world([Math.cos(face), -Math.sin(roll2) * 0.9, -Math.sin(face)]);
    const R = norm(add(across, S, -dot(across, S)));
    const F = cross(S, R);
    const H = at(...hip);
    this.set(PELVIS, R, F, S, H, k);
    this.set(TORSO, R, F, S, add(H, S, 0.07 * k), k);
    const neck = add(H, S, 0.62 * k);
    this.neck = add(neck, F, -0.06 * k);
    this.middle = add(H, S, 0.25 * k);
    // The head stays upright and looks ahead.
    const crown = norm(blend(S, B, 0.72));
    const gaze = norm(add(add(C, A, twist * 0.35), crown, -dot(add(C, A, twist * 0.35), crown)));
    this.set(HEAD, norm(cross(gaze, crown)), gaze, crown, add(neck, crown, 0.02 * k), k);

    for (const s of [0, 1]) {
      const side = s * 2 - 1;
      // Legs: from the hip to the boot, the knee forward and a little apart.
      const top = add(add(H, R, side * 0.088 * k), S, -0.03 * k);
      const f = feet[s]!;
      const ankle = at(f[0], f[1] + 0.2, f[2] - 0.04);
      const knee = joint(top, ankle, 0.44 * k, 0.37 * k, add(add(C, A, side * (0.12 + wide * -0.3)), B, 0.25));
      this.bone(THIGH + s, top, knee, A, 0.44, k);
      this.bone(SHIN + s, knee, ankle, A, 0.37, k);

      // Arms: ahead and apart; folded at speed; like wings in the air.
      const shoulder = add(add(H, S, (0.07 + 0.47) * k), R, side * 0.2 * k);
      const wave = Math.sin(time * 5.1 + s * 2.2);
      const rest: Vec3 = [side * lerp(0.4, 0.17, aero) + twist * 0.06, hip[1] + lerp(0.2, 0.28, aero) - side * lean * 0.18 + wide * 0.12, hip[2] + lerp(0.5, 0.62, aero) + this.jolt * 0.2];
      const wing: Vec3 = [side * (0.74 - this.bent * 0.2), hip[1] + 0.62 + wave * 0.07 - side * twist * 0.34 - this.bent * 0.25, hip[2] + 0.26 + side * twist * 0.3 + this.bent * 0.2];
      const mad: Vec3 = [side * (0.5 + 0.25 * Math.sin(time * 14 + s)), hip[1] + 0.5 + 0.35 * Math.sin(time * 12 + s * 2), hip[2] + 0.3 * Math.cos(time * 13 + s * 4)];
      const hand = at(...blend(blend(rest, wing, flight), mad, flail));
      const elbow = joint(shoulder, hand, 0.31 * k, 0.29 * k, add(add(times(A, side * (0.8 - aero * 0.4)), B, -0.55 + flight * 0.4), C, -0.35));
      const wrist = reach(elbow, hand, 0.29 * k);
      this.bone(UPPER + s, shoulder, elbow, C, 0.31, k);
      this.bone(FORE + s, elbow, wrist, C, 0.29, k);
      // The poles trail behind.
      const trail = norm(add(add(times(A, side * (0.16 + flight * 0.42)), B, -0.62 + aero * 0.5 + flight * 0.02), C, -0.72 - speed * 0.008 - aero * 0.3));
      this.bone(POLE + s, wrist, add(wrist, trail, k), A, 1, k);
    }
  }

  private set(i: number, r: Vec3, u: Vec3, f: Vec3, o: Vec3, k: number): void {
    const b = this.bones;
    for (let c = 0; c < 3; c++) {
      const q = i * 12 + c * 4;
      b[q] = r[c]! * k;
      b[q + 1] = u[c]! * k;
      b[q + 2] = f[c]! * k;
      b[q + 3] = o[c]!;
    }
  }

  /** A limb from a to b; `long` is how long it was made. */
  private bone(i: number, a: Vec3, b: Vec3, side: Vec3, long: number, k: number): void {
    const v = add(b, a, -1);
    const l = Math.hypot(v[0], v[1], v[2]) || 1e-3;
    const f = times(v, 1 / l);
    const r = norm(add(side, f, -dot(side, f)));
    const u = cross(f, r);
    this.set(i, r, u, f, a, k);
    const stretch = l / long / k;
    for (let c = 0; c < 3; c++) this.bones[i * 12 + c * 4 + 2]! *= stretch;
  }
}

/** Where a knee or an elbow is: two lengths from a to b, bent towards `to`. */
function joint(a: Vec3, b: Vec3, la: number, lb: number, to: Vec3): Vec3 {
  const v = add(b, a, -1);
  const l = clamp(Math.hypot(v[0], v[1], v[2]), Math.abs(la - lb) + 1e-3, la + lb - 1e-3);
  const f = norm(v);
  const x = (la * la - lb * lb + l * l) / (2 * l);
  const h = Math.sqrt(Math.max(0, la * la - x * x));
  const side = norm(add(to, f, -dot(to, f)));
  return add(add(a, f, x), side, h);
}
const reach = (a: Vec3, b: Vec3, l: number): Vec3 => {
  const v = add(b, a, -1);
  const n = Math.hypot(v[0], v[1], v[2]);
  return n > l ? add(a, v, l / n) : b;
};

/** The two ends of the scarf: a row of points that the wind pulls. */
export class Scarf {
  static readonly LINKS = 7;
  readonly points: Vec3[] = Array.from({ length: Scarf.LINKS }, () => [0, 0, 0]);
  private readonly old: Vec3[] = Array.from({ length: Scarf.LINKS }, () => [0, 0, 0]);
  private fresh = true;
  private time = 0;

  reset(): void {
    this.fresh = true;
  }

  update(neck: Vec3, wind: Vec3, dt: number, floor: (x: number, z: number) => number): void {
    const { points, old } = this;
    if (this.fresh || Math.hypot(points[0]![0] - neck[0], points[0]![1] - neck[1], points[0]![2] - neck[2]) > 6) {
      points.forEach((p, i) => {
        p[0] = old[i]![0] = neck[0];
        p[1] = old[i]![1] = neck[1] - i * 0.1;
        p[2] = old[i]![2] = neck[2];
      });
      this.fresh = false;
    }
    this.time += dt;
    const h = Math.min(dt, 1 / 30);
    const speed = Math.hypot(wind[0], wind[1], wind[2]);
    // The points live beside the neck: only the wind moves them, not the ride itself.
    const move: Vec3 = [neck[0] - points[0]![0], neck[1] - points[0]![1], neck[2] - points[0]![2]];
    points.forEach((p, i) => {
      const q = old[i]!;
      for (let c = 0; c < 3; c++) {
        p[c] = p[c]! + move[c]!;
        q[c] = q[c]! + move[c]!;
      }
    });
    for (let i = 1; i < points.length; i++) {
      const p = points[i]!;
      const q = old[i]!;
      const flap = Math.sin(this.time * (9 + speed * 0.35) - i * 1.1) * speed * 0.9;
      const force: Vec3 = [wind[0] * 1.9 + flap * 0.5, wind[1] * 1.9 - 7 + flap, wind[2] * 1.9];
      for (let c = 0; c < 3; c++) {
        const v = (p[c]! - q[c]!) * 0.9;
        q[c] = p[c]!;
        p[c] = p[c]! + v + force[c]! * h * h;
      }
    }
    const link = 0.155 * SIZE;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1]!, points[i]!];
        const v: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const l = Math.hypot(v[0], v[1], v[2]) || 1e-3;
        const k = (l - link) / l;
        const share = i === 1 ? 0 : 0.5;
        for (let c = 0; c < 3; c++) {
          a[c] = a[c]! + v[c]! * k * share;
          b[c] = b[c]! - v[c]! * k * (1 - share);
        }
      }
    }
    for (const p of points) p[1] = Math.max(p[1], floor(p[0], p[2]) + 0.05);
  }
}
