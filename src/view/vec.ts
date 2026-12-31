// Vectors and the camera. The world: X = x (right when looking down the hill),
// Y = height, Z = -d (the hill goes down into the picture).

import type { Vec3 } from '../core/hill.ts';
export type { Vec3 };

export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const times = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const blend = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** `v` turned around the unit vector `k`. */
export const turn = (v: Vec3, k: Vec3, angle: number): Vec3 => {
  const c = Math.cos(angle);
  return add(add(times(v, c), cross(k, v), Math.sin(angle)), k, dot(k, v) * (1 - c));
};

export interface View {
  /** World to clip space, column by column. */
  m: Float32Array;
  eye: Vec3;
  /** Forward, right, up. */
  f: Vec3;
  r: Vec3;
  u: Vec3;
  /** Tangent of half of the vertical angle, and width over height. */
  t: number;
  aspect: number;
}

export function look(eye: Vec3, at: Vec3, fov: number, aspect: number, roll = 0, near = 0.4, far = 5200): View {
  const f = norm(add(at, eye, -1));
  let r = norm(cross(f, [0, 1, 0]));
  let u = cross(r, f);
  if (roll) [r, u] = [turn(r, f, roll), turn(u, f, roll)];
  const t = Math.tan(fov / 2);
  const y = 1 / t;
  const x = y / aspect;
  const a = (far + near) / (near - far);
  const b = (2 * far * near) / (near - far);
  const m = new Float32Array([
    r[0] * x, u[0] * y, -f[0] * a, f[0],
    r[1] * x, u[1] * y, -f[1] * a, f[1],
    r[2] * x, u[2] * y, -f[2] * a, f[2],
    -dot(r, eye) * x, -dot(u, eye) * y, dot(f, eye) * a + b, -dot(f, eye),
  ]);
  return { m, eye, f, r, u, t, aspect };
}

/** Where a point of the world is on a screen of w × h; [2] is the distance along the look, negative behind the eye. */
export function project(v: View, p: Vec3, w: number, h: number): Vec3 {
  const { m } = v;
  const k = m[3]! * p[0] + m[7]! * p[1] + m[11]! * p[2] + m[15]!;
  const s = 1 / (Math.abs(k) < 1e-6 ? 1e-6 : k);
  return [
    ((m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!) * s * 0.5 + 0.5) * w,
    (0.5 - (m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!) * s * 0.5) * h,
    k,
  ];
}

/** The four side planes of what is seen, as [a, b, c, d]: inside where a·x + b·y + c·z + d > 0. */
export function sides(v: View): number[][] {
  const { m } = v;
  const row = (i: number): number[] => [m[i]!, m[4 + i]!, m[8 + i]!, m[12 + i]!];
  const w = row(3);
  return [[0, 1], [0, -1], [1, 1], [1, -1]].map(([i, s]) => {
    const q = row(i!);
    return w.map((a, k) => a + s! * q[k]!);
  });
}
