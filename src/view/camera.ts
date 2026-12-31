// Two cameras: one that chases the skier and one that looks at the whole
// mountain from below.

import type { Hill } from '../core/hill.ts';
import { clamp, wrap } from '../core/math.ts';
import { look, type Vec3, type View } from './vec.ts';

export interface Subject { x: number; y: number; d: number; vx: number; vy: number; vd: number; e: number; air: number }

export class Chase {
  x = 0;
  y = 0;
  d = 0;
  private th = 0;
  private aim = 0;
  private fov = 1.1;
  private back = 0;
  private dip = 0;
  shake = 0;
  private time = 0;

  reset(b: Subject, hill: Hill): void {
    this.th = 0;
    this.d = b.d - 9;
    this.y = hill.height(b.x, this.d) + 4.5;
    this.x = b.x;
    this.aim = b.y;
    this.back = 0;
    this.fov = 1.1;
    this.shake = this.dip = 0;
  }

  /** `calm`: less shaking and rolling for those who get dizzy. */
  update(b: Subject, hill: Hill, aspect: number, dt: number): View {
    this.time += dt;
    const speed = Math.hypot(b.vx, b.vd);
    const dir = speed > 1 ? Math.atan2(b.vx, b.vd) : 0;
    this.th += wrap(clamp(dir, -1.5, 1.5) * 0.72 - this.th) * (1 - Math.exp(-dt * 2.6));
    const sin = Math.sin(this.th);
    const cos = Math.cos(this.th);
    const far = 6.6 + speed * 0.05;
    // An edge must not hide the skier: the camera comes nearer or goes up.
    const need = (q: number): number => {
      let y = Math.max(hill.height(b.x - sin * q, b.d - cos * q) + 2.3, b.y + 2.9 - speed * 0.028);
      for (let i = 1; i < 9; i++) {
        const k = i / 9;
        y = Math.max(y, (hill.height(b.x - sin * q * (1 - k), b.d - cos * q * (1 - k)) + 0.7 - (b.y + 0.9) * k) / (1 - k));
      }
      return y;
    };
    let want = far;
    for (const q of [far, far * 0.82, far * 0.66, far * 0.5]) {
      want = q;
      if (need(q) < b.y + 8.5) break;
    }
    if (!this.back) this.back = far;
    this.back += (want - this.back) * (1 - Math.exp(-dt * (want < this.back ? 12 : 2.2)));
    this.x = b.x - sin * this.back;
    this.d = b.d - cos * this.back;
    const ground = hill.height(this.x, this.d);
    const y = Math.min(need(this.back), b.y + 12);
    this.y += (y - this.y) * (1 - Math.exp(-dt * (y > this.y ? 14 : 4.5)));
    this.y = Math.max(this.y, ground + 1.3);
    this.aim += (b.y + 0.9 - this.aim) * (1 - Math.exp(-dt * 9));
    // In a flight the place of the landing matters more than the horizon.
    this.dip += ((b.air > 0.15 ? clamp((b.y - hill.height(b.x, b.d)) * 0.16, 0, 1.5) : 0) - this.dip) * (1 - Math.exp(-dt * 4));
    const tall = aspect < 1;
    this.fov += ((tall ? 1.3 : 1.02) + speed * 0.0125 - this.fov) * (1 - Math.exp(-dt * 3));
    this.shake *= Math.exp(-dt * 6);
    // At speed the air itself shakes the picture a little.
    const s = this.shake * 0.25 + clamp((speed - 24) * 0.0016, 0, 0.012);
    const jx = Math.sin(this.time * 61) * s;
    const jy = Math.sin(this.time * 47) * s;
    return look(
      [this.x + jx, this.y + jy, -this.d],
      [b.x + sin * 9, this.aim - 4.9 - this.dip, -(b.d + cos * 9)],
      Math.min(this.fov, 1.62), aspect, -b.e * 0.034 * Math.min(1, speed / 12), 0.4, 6500,
    );
  }
}

/** The part of the screen that the menus leave free, in parts of its width and height. */
export interface Free { left: number; right: number; top: number; bottom: number }

/** The whole mountain fits exactly into the free part of the screen. `sway`: a slow breath of the title screen. */
export function overview(hill: Hill, aspect: number, free: Free, sway = 0): View {
  const { end } = hill;
  const away = end + 640 * Math.min(1, end / 890) + 40 * Math.max(0, 1 - end / 890);
  const y0 = hill.height(0, end);
  const eye: Vec3 = [sway * 60, y0 * 0.2, -away];
  const angle = (d: number, up: number): number => Math.atan2(hill.height(0, d) + up - eye[1], away - d);
  const high = angle(4, 16);
  const low = angle(end + 18, -4);
  const middle = (high + low) / 2;
  const w = 1 - free.left - free.right;
  const h = 1 - free.top - free.bottom;
  const t = Math.max(Math.tan((high - low) / 2) / h, 232 / (end * 0.3 + (away - end)) / aspect / w);
  const v = look(eye, [0, eye[1] + Math.tan(middle) * 600, eye[2] + 600], 2 * Math.atan(t), aspect, 0, 2, 9000);
  // The middle of the picture moves to the middle of the free part.
  const sx = free.left - free.right;
  const sy = free.bottom - free.top;
  for (let c = 0; c < 4; c++) {
    v.m[c * 4]! += sx * v.m[c * 4 + 3]!;
    v.m[c * 4 + 1]! += sy * v.m[c * 4 + 3]!;
  }
  return v;
}
