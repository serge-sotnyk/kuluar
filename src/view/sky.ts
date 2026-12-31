// The dome of the sky with ready colours: a glow around the sun, thin high
// clouds, and the disc of the sun itself. Six floats a vertex: a direction and
// a colour.

import { lerp, noise, smooth, TAU } from '../core/math.ts';
import type { Look } from './look.ts';
import { add, blend, cross, dot, norm, times, type Vec3 } from './vec.ts';

export function skyColor(look: Look, d: Vec3): Vec3 {
  const e = d[1];
  let c = blend(look.horizon, blend(look.middle, look.zenith, smooth(0.12, 0.75, e)), smooth(-0.01, 0.24, e));
  const s = Math.max(0, dot(d, look.sun));
  const glow = s ** 6 * 0.28 + s ** 40 * 0.4;
  c = add(c, look.glow, glow);
  // Long thin clouds, brighter near the sun.
  const a = Math.atan2(d[0], -d[2]);
  const streak = smooth(0.12, 0.62, noise(a * 2.2 + e * 5, e * 17, 11) * 0.62 + noise(a * 7 + e * 9, e * 34, 12) * 0.38) * smooth(0.03, 0.16, e) * (1 - smooth(0.42, 0.7, e));
  c = blend(c, [lerp(c[0], 1, 0.8), lerp(c[1], 0.95, 0.75), lerp(c[2], 0.93, 0.6)], streak * (0.35 + 0.4 * s));
  // Down at the horizon there is only haze.
  return blend(look.fog, c, smooth(-0.05, 0.035, e));
}

export function buildSky(look: Look): Float32Array<ArrayBuffer> {
  const out: number[] = [];
  const across = 112;
  const rows = [-1, -0.3, -0.1, -0.05, -0.025, 0, 0.02, 0.04, 0.06, 0.085, 0.11, 0.14, 0.17, 0.205, 0.245, 0.29, 0.34, 0.4, 0.47, 0.55, 0.65, 0.78, 0.92, 1];
  const at = (i: number, j: number): Vec3 => {
    const y = rows[j]!;
    const a = (i / across) * TAU;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    return [Math.sin(a) * r, y, -Math.cos(a) * r];
  };
  const put = (p: Vec3, c: Vec3): void => void out.push(p[0], p[1], p[2], c[0], c[1], c[2]);
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < across; i++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const c = q.map((p) => skyColor(look, p));
      for (const k of [0, 1, 2, 0, 2, 3]) put(q[k]!, c[k]!);
    }
  }
  // The sun: a bright disc with a soft rim.
  const strength = look.sunlight[0] > 1 ? 1 : 0.55;
  const R = norm(cross(look.sun, [0, 1, 0]));
  const U = cross(R, look.sun);
  const base = skyColor(look, look.sun);
  const core: Vec3 = blend(base, [1, 0.97, 0.88], strength);
  const ring = (r: number, k: number): Vec3 => norm(add(add(look.sun, times(R, Math.cos(k) * r)), U, Math.sin(k) * r));
  for (let i = 0; i < 40; i++) {
    const [a, b] = [(i / 40) * TAU, ((i + 1) / 40) * TAU];
    put(look.sun, core);
    put(ring(0.026, a), core);
    put(ring(0.026, b), core);
    for (const [r0, r1, k0, k1] of [[0.026, 0.034, 1, 0.55], [0.034, 0.11, 0.55, 0]] as const) {
      const c0 = blend(base, core, k0);
      const [p, q, s, t] = [ring(r0, a), ring(r0, b), ring(r1, b), ring(r1, a)];
      const c1 = (v: Vec3): Vec3 => blend(skyColor(look, v), core, k1);
      put(p, c0);
      put(q, c0);
      put(s, c1(s));
      put(p, c0);
      put(s, c1(s));
      put(t, c1(t));
    }
  }
  return new Float32Array(out);
}
