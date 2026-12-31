// What is on the picture and in which order: the mountain, the skiers with
// their scarves, tracks and snow, the flags, the signs, the lines of a race.

import type { Hill, Vec3 } from '../core/hill.ts';
import { clamp, createRng, hash, lerp, smooth, TAU } from '../core/math.ts';
import type { PassType } from '../core/plan.ts';
import type { Moving } from '../core/tape.ts';
import type { SceneData } from './build.ts';
import { Chase, overview, type Free } from './camera.ts';
import { Body, buildFigure, palette, Scarf, SIZE, type Outfit } from './figure.ts';
import type { Look } from './look.ts';
import { Renderer, Stream, type FigureMesh } from './renderer.ts';
import { Sprites } from './sprites.ts';
import { add, cross, norm, project, type View } from './vec.ts';

/** Someone on the mountain: 0 is the player, then the rivals, the last one is the ghost. */
export interface Role {
  outfit: Outfit;
  name: string;
  /** Of the name and of the line on the mountain. */
  color: Vec3;
  ghost?: boolean;
}

export interface Spot { x: number; d: number }
export interface Sign extends Spot {
  type: PassType;
  /** km/h; 0 when any speed will do. */
  limit: number;
  /** Metres to it. */
  far: number;
  /** Too late to brake down to the limit. */
  alarm: boolean;
}
export interface Landing extends Spot {
  /** Seconds to the touch. */
  time: number;
  /** Where the skier will be moving then. */
  dir: number;
  /** Bending the knees counts now. */
  now: boolean;
}

export interface RideScene {
  me: Moving;
  others: readonly (Moving | null)[];
  signs: readonly Sign[];
  landing: Landing | null;
  /** The skis point where the skier flies: 0..1. */
  straight: number;
  /** A ski that slides away on its own. */
  ski: { x: number; d: number; th: number; roll: number; /** It stands in the snow and waits. */ stuck: boolean } | null;
}

export interface Line { role: number; /** x, y, d and the time of every point. */ points: Float32Array; falls: readonly number[] }
export interface HillScene {
  free: Free;
  flags: readonly Spot[];
  lines: readonly Line[];
  /** The race on the lines has come to this second. */
  at: number;
  sway: number;
}

const FLAG: Vec3 = [1, 0.76, 0.02];
const INK: Vec3 = [0.106, 0.141, 0.25];

/** The tracks of two skis: a ring of segments that is written once and only drawn afterwards. */
class Track {
  buffer: WebGLBuffer | null = null;
  count = 0;
  private at = 0;
  private generation = -1;
  private last: { x: number; d: number; th: number; w: number; on: boolean } | null = null;
  private static readonly SEGMENTS = 620;
  private readonly piece = new Stream(12);

  clear(): void {
    this.at = this.count = 0;
    this.last = null;
  }

  /** After a lost context the old buffer is nobody's: there is nothing to draw until the next piece. */
  drawable(r: Renderer): boolean {
    return this.buffer !== null && this.count > 0 && this.generation === r.generation;
  }

  add(r: Renderer, hill: Hill, m: Moving, color: Vec3): void {
    const { gl } = r;
    if (!gl || r.lost) return;
    const on = !m.air && !(m.down > 0);
    const p = this.last;
    if (p && Math.hypot(p.x - m.x, p.d - m.d) < 0.75) return;
    const q = { x: m.x, d: m.d, th: m.th, w: clamp(m.slip * 0.05, 0, 0.35), on };
    this.last = q;
    if (!p || !on || !p.on || Math.hypot(p.x - m.x, p.d - m.d) > 6) return;
    if (this.generation !== r.generation) {
      this.generation = r.generation;
      this.buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, Track.SEGMENTS * 12 * 20, gl.DYNAMIC_DRAW);
      this.at = this.count = 0;
    }
    const { piece } = this;
    piece.count = 0;
    for (const s of [-1, 1]) {
      const edge = (t: typeof q, k: number): Vec3 => {
        const o = s * 0.2 + k * (0.065 + t.w);
        const x = t.x + Math.cos(t.th) * o;
        const d = t.d - Math.sin(t.th) * o;
        return [x, hill.height(x, d) + 0.05, -d];
      };
      const [a, b, c, e] = [edge(p, -1), edge(p, 1), edge(q, 1), edge(q, -1)];
      piece.tri(a, b, c, [0, 1, 0], color, 0.5);
      piece.tri(a, c, e, [0, 1, 0], color, 0.5);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, this.at * 12 * 20, new Uint8Array(piece.bytes));
    this.at = (this.at + 1) % Track.SEGMENTS;
    this.count = Math.max(this.count, this.at * 12);
    if (this.at === 0) this.count = Track.SEGMENTS * 12;
  }
}

/** Snow from under the skis. */
class Spray {
  private static readonly MOST = 420;
  private readonly p = new Float32Array(Spray.MOST * 9);
  private next = 0;
  limit = Spray.MOST;

  clear(): void {
    this.p.fill(0);
  }
  put(x: number, y: number, d: number, vx: number, vy: number, vd: number, size: number, life: number): void {
    this.p.set([x, y, d, vx, vy, vd, size, life, life], this.next * 9);
    this.next = (this.next + 1) % this.limit;
  }
  update(hill: Hill, dt: number): void {
    const { p } = this;
    const k = Math.max(0, 1 - 1.8 * dt);
    for (let i = 0; i < p.length; i += 9) {
      if (p[i + 7]! <= 0) continue;
      p[i + 7]! -= dt;
      p[i + 4]! -= 5.5 * dt;
      p[i + 3]! *= k;
      p[i + 5]! *= k;
      p[i]! += p[i + 3]! * dt;
      p[i + 1]! += p[i + 4]! * dt;
      p[i + 2]! += p[i + 5]! * dt;
      const g = hill.height(p[i]!, p[i + 2]!);
      if (p[i + 1]! < g) {
        p[i + 1] = g;
        p[i + 4] = 0;
      }
    }
  }
  write(out: Float32Array, n: number): number {
    const { p } = this;
    for (let i = 0; i < p.length; i += 9) {
      if (p[i + 7]! <= 0) continue;
      const k = p[i + 7]! / p[i + 8]!;
      out[n * 5] = p[i]!;
      out[n * 5 + 1] = p[i + 1]!;
      out[n * 5 + 2] = -p[i + 2]!;
      out[n * 5 + 3] = p[i + 6]! * (1.7 - k);
      out[n * 5 + 4] = 0.75 * Math.min(1, k * 1.6);
      n++;
    }
    return n;
  }
}

class Actor {
  readonly body = new Body();
  readonly scarf = new Scarf();
  readonly track = new Track();
  readonly colors: Float32Array;
  mesh: FigureMesh | null = null;
  round = 0;
  light = 1;
  private sun = 0;
  private spill = 0;

  constructor(public role: Role) {
    this.colors = palette(role.outfit);
  }

  reset(): void {
    this.scarf.reset();
    this.track.clear();
  }

  move(m: Moving, hill: Hill, look: Look, dt: number): void {
    const n: Vec3 = [0, 1, 0];
    hill.normal(m.x, m.d, n);
    this.body.update(m, [n[0], n[1], -n[2]], dt);
    this.scarf.update(this.body.neck, [-m.vx, -m.vy, m.vd], dt, (x, z) => hill.height(x, -z));
    if ((this.sun -= dt) < 0) {
      // Is the sun seen from here? A few steps towards it are enough.
      this.sun = 0.1;
      const [sx, sy, sz] = look.sun;
      this.light = 1;
      for (let s = 4; s < 170; s *= 1.45) if (hill.height(m.x + sx * s, m.d - sz * s) > m.y + 1.2 + sy * s) this.light = 0.12;
    }
  }

  /** Snow that flies from under the skis. */
  dust(m: Moving, hill: Hill, spray: Spray, dt: number, much: number): void {
    const speed = Math.hypot(m.vx, m.vd);
    if (m.down > 0) this.spill += dt * 90 * much;
    else if (!m.air && speed > 4) this.spill += (m.slip * 0.9 + Math.abs(m.e) * speed * 0.12 + (m.brake ? 6 : 0) + speed * 0.05) * (1 - 0.6 * hill.iceAt(m.x, m.d)) * dt * 9 * much;
    while (this.spill > 1) {
      this.spill--;
      const r = Math.random();
      if (m.down > 0) {
        const a = Math.random() * TAU;
        spray.put(m.x, m.y + 0.2, m.d, Math.cos(a) * 3 + m.vx * 0.4, 1 + Math.random() * 2.6, Math.sin(a) * 3 + m.vd * 0.45, 0.5 + Math.random() * 0.8, 0.5 + Math.random() * 0.6);
        continue;
      }
      const s = Math.sign(m.e) || r - 0.5;
      const k = Math.min(1, m.slip * 0.3 + Math.abs(m.e) * 0.6);
      spray.put(m.x - Math.sin(m.th) * r * 1.2, m.y + 0.1, m.d - Math.cos(m.th) * r * 1.2, m.vx * 0.35 - s * Math.cos(m.th) * (1.5 + Math.random() * 3) * k, 0.8 + Math.random() * 2.2 + k, m.vd * 0.35 + s * Math.sin(m.th) * 2, 0.3 + Math.random() * 0.6, 0.35 + Math.random() * 0.5);
    }
  }
}

export class Stage {
  readonly renderer: Renderer;
  readonly sprites: Sprites;
  readonly chase = new Chase();
  hill: Hill | null = null;
  look: Look | null = null;
  view: View | null = null;
  private actors: Actor[] = [];
  /** Everybody who has been here: their shapes and tracks are used again, not made anew for every race. */
  private readonly known = new Map<Outfit, Actor>();
  private readonly lit = new Stream(2600);
  private readonly flat = new Stream(16000);
  private readonly spray = new Spray();
  private readonly dots = new Float32Array(5 * 760);
  private readonly air: Float32Array;
  private readonly smoke = new Float32Array(5 * 14);
  private time = 0;
  /** Pixels of the canvas in a pixel of the page. */
  scale = 1;

  constructor(canvas: HTMLCanvasElement, tv: boolean) {
    this.renderer = new Renderer(canvas, tv);
    this.sprites = new Sprites(this.renderer);
    const r = createRng(9);
    this.air = Float32Array.from({ length: 3 * 260 }, () => r() * 999);
  }

  setHill(hill: Hill, look: Look, data: SceneData): void {
    this.hill = hill;
    this.look = look;
    this.renderer.load(data, look);
    this.clear();
  }

  setRoles(roles: readonly Role[], metre: string): void {
    this.actors = roles.map((r) => {
      const a = this.known.get(r.outfit) ?? new Actor(r);
      this.known.set(r.outfit, a);
      a.role = r;
      return a;
    });
    this.sprites.paint(roles.map((r) => ({ text: r.name, color: `rgb(${r.color.map((c) => Math.round(c * 225)).join()})` })), metre);
  }

  /** A new descent: no tracks, no snow in the air. */
  clear(): void {
    this.spray.clear();
    for (const a of this.actors) a.reset();
  }

  /** `w`, `h`: pixels of the page. */
  resize(w: number, h: number, scale: number): void {
    this.scale = scale;
    this.renderer.resize(w * scale, h * scale);
  }

  burst(m: Moving, n: number, power: number): void {
    const many = this.renderer.spec.spray < 200 ? n * 0.45 : n;
    for (let i = 0; i < many; i++) {
      const a = Math.random() * TAU;
      const q = Math.random() * power;
      this.spray.put(m.x, m.y + 0.2, m.d, Math.cos(a) * q + m.vx * 0.4, 1 + Math.random() * power * 0.8, Math.sin(a) * q + m.vd * 0.45, 0.5 + Math.random() * 0.9, 0.6 + Math.random() * 0.7);
    }
  }

  /** A place of the world on the page, in its pixels. */
  at(x: number, y: number, d: number): Vec3 {
    const { width, height } = this.renderer;
    return project(this.view!, [x, y, -d], width / this.scale, height / this.scale);
  }

  // ---- The race ----

  ride(s: RideScene, dt: number): void {
    const { hill, look, renderer: r, actors } = this;
    if (!hill || !look) return;
    this.time += dt;
    const { spec } = r;
    this.spray.limit = spec.spray;
    const [me] = actors;
    if (!me) return;
    this.view = this.chase.update(s.me, hill, r.width / r.height, dt);
    const own = Math.hypot(s.me.x - this.chase.x, s.me.y - this.chase.y, s.me.d - this.chase.d);
    /** Who is drawn: near enough, and not in front of the camera. */
    const cast: { a: Actor; m: Moving; shown: boolean }[] = [{ a: me, m: s.me, shown: true }];
    s.others.forEach((m, i) => {
      const a = actors[i + 1];
      if (!a || !m) return;
      // Along the look from the camera to the player, and aside from it.
      const [dx, dy, dd] = [m.x - this.chase.x, m.y - this.chase.y, m.d - this.chase.d];
      const along = (dx * (s.me.x - this.chase.x) + dy * (s.me.y - this.chase.y) + dd * (s.me.d - this.chase.d)) / own;
      const aside = Math.sqrt(Math.max(0, dx * dx + dy * dy + dd * dd - along * along));
      const covers = along < own * 0.55 || (along < own * 1.02 && aside < 1.9);
      cast.push({ a, m, shown: Math.abs(m.d - s.me.d) < 260 && !covers });
    });
    for (const { a, m, shown } of cast) {
      if (!a.role.ghost) {
        a.track.add(r, hill, m, [look.shade[0] * 1.05, look.shade[1] * 1.05, look.shade[2] * 1.02]);
        if (Math.abs(m.d - s.me.d) < 90) a.dust(m, hill, this.spray, dt, spec.spray < 200 ? 0.35 : 1);
      }
      if (shown) a.move(m, hill, look, dt);
    }
    this.spray.update(hill, dt);

    const haze = look.haze;
    if (!r.begin(this.view, haze)) return;
    const d = this.chase.d;
    r.ground(false);
    r.scenery(d, false);
    r.sky();
    this.flat.count = 0;
    for (const { m, shown } of cast) if (shown) this.spot(m);
    if (s.landing) this.target(s.landing);
    r.flats(d, false, cast.filter((c) => !c.a.role.ghost).map((c) => c.a.track).filter((t) => t.drawable(r)), this.flat);

    this.lit.count = 0;
    const ghosts: typeof cast = [];
    for (const c of cast) {
      if (!c.shown) continue;
      if (c.a.role.ghost) {
        ghosts.push(c);
        continue;
      }
      const mesh = this.meshOf(c.a);
      if (spec.shadow && c.a.light > 0.5 && Math.abs(c.m.d - s.me.d) < 70) {
        const n: Vec3 = [0, 1, 0];
        const y = hill.height(c.m.x, c.m.d);
        hill.normal(c.m.x, c.m.d, n);
        const plane: Vec3 = [n[0], n[1], -n[2]];
        if (n[1] > 0.6) r.figure(mesh, c.a.body.bones, c.a.colors, { light: c.a.light, plane: [plane, plane[0] * c.m.x + plane[1] * (y + 0.05) - plane[2] * c.m.d] });
      }
      r.figure(mesh, c.a.body.bones, c.a.colors, { light: c.a.light, glow: c.a === me ? s.straight * 0.85 : 0 });
      this.ribbon(c.a);
    }
    if (s.ski) this.loose(s.ski, me);
    for (const f of s.signs) this.flag(f, 1.1);
    r.moving(this.lit);
    for (const c of ghosts) r.figure(this.meshOf(c.a), c.a.body.bones, c.a.colors, { light: 1, ghost: 0.42 });

    // Snow in the air, around the eye.
    let n = this.spray.write(this.dots, 0);
    const { eye, f } = this.view;
    const fold = (v: number, c: number, z: number): number => c + ((((v - c) % z) + z * 1.5) % z) - z / 2;
    const flakes = Math.round(spec.flakes * (0.35 + 0.65 * look.flakes));
    const fall = look.flakes > 0.9 ? 2.2 : 1.2;
    for (let i = 0; i < flakes; i++, n++) {
      this.dots[n * 5] = fold(this.air[i * 3]! + this.time * look.wind, eye[0] + f[0] * 14, 34);
      this.dots[n * 5 + 1] = fold(this.air[i * 3 + 1]! - this.time * fall, eye[1] + f[1] * 14, 24);
      this.dots[n * 5 + 2] = fold(this.air[i * 3 + 2]!, eye[2] + f[2] * 14, 34);
      this.dots[n * 5 + 3] = look.flakes > 0.9 ? 0.1 + (i % 5) * 0.012 : 0.075;
      this.dots[n * 5 + 4] = 0.85;
    }
    r.dots(this.dots, n, [0.95, 0.97, 1]);
    this.overlay(s, cast);
  }

  private meshOf(a: Actor): FigureMesh {
    const { round } = this.renderer.spec;
    if (!a.mesh || a.round !== round) {
      const { data, count } = buildFigure(a.role.outfit, round);
      if (a.mesh) this.renderer.drop(a.mesh);
      a.mesh = this.renderer.mesh(data, count);
      a.round = round;
    }
    return a.mesh;
  }

  /** The dark spot right under the skier: tells how high they are. */
  private spot(m: Moving): void {
    const hill = this.hill!;
    const g = hill.height(m.x, m.d);
    const high = m.y - g;
    const r = 0.95 + high * 0.05;
    const dark = clamp(0.46 - high * 0.018, 0.2, 0.46);
    const c: Vec3 = [0.13, 0.18, 0.38];
    const up: Vec3 = [0, 1, 0];
    const rim = (i: number): Vec3 => {
      const q = (i / 12) * TAU;
      const x = m.x + Math.cos(q) * r;
      const d = m.d + Math.sin(q) * r;
      return [x, hill.height(x, d) + 0.07, -d];
    };
    for (let i = 0; i < 12; i++) {
      const [a, b] = [rim(i), rim(i + 1)];
      this.flat.v(m.x, g + 0.07, -m.d, up, c, dark);
      this.flat.v(a[0], a[1], a[2], up, c, 0);
      this.flat.v(b[0], b[1], b[2], up, c, 0);
    }
  }

  /** Where the flight will end: a ring that closes in, and the way the skis should point. */
  private target(t: Landing): void {
    const hill = this.hill!;
    const up: Vec3 = [0, 1, 0];
    const color: Vec3 = t.now ? [0.91, 0.26, 0.12] : INK;
    const alpha = clamp(1.4 - t.time * 0.5, 0.35, 0.85);
    const at = (x: number, d: number): Vec3 => [x, hill.height(x, d) + 0.14, -d];
    const ring = (r: number, w: number, from = 0, to = 24): void => {
      for (let i = from; i < to; i++) {
        const [a, b] = [(i / 24) * TAU, ((i + 1) / 24) * TAU];
        const p = (q: number, k: number): Vec3 => at(t.x + Math.cos(q) * k, t.d + Math.sin(q) * k);
        this.flat.tri(p(a, r), p(b, r), p(b, r + w), up, color, alpha);
        this.flat.tri(p(a, r), p(b, r + w), p(a, r + w), up, color, alpha);
      }
    };
    ring(1.1, t.now ? 0.42 : 0.2);
    ring(1.1 + Math.min(3.2, t.time * 2.6), 0.14);
    const [sin, cos] = [Math.sin(t.dir), Math.cos(t.dir)];
    for (const s of [-0.26, 0.26]) {
      const p = (along: number, side: number): Vec3 => at(t.x + sin * along + cos * (s + side), t.d + cos * along - sin * (s + side));
      const [a, b, c, e] = [p(-2.1, -0.07), p(-2.1, 0.07), p(2.5, 0.07), p(2.5, -0.07)];
      this.flat.tri(a, b, c, up, color, alpha);
      this.flat.tri(a, c, e, up, color, alpha);
    }
  }

  private ribbon(a: Actor): void {
    const { points } = a.scarf;
    const color = a.role.outfit.scarf;
    const w = 0.062 * SIZE;
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1]!, points[i]!];
      const along = norm(add(q, p, -1));
      const side = norm(cross(along, [0, 1, 0]));
      const n = cross(side, along);
      const [k0, k1] = [w * (1 - (i - 1) * 0.02), w * (1 - i * 0.02)];
      const [s0, s1, s2, s3] = [add(p, side, k0), add(p, side, -k0), add(q, side, k1), add(q, side, -k1)];
      const up: Vec3 = n[1] < 0 ? [-n[0], -n[1], -n[2]] : n;
      const c: Vec3 = i === points.length - 1 ? [color[0] * 0.75, color[1] * 0.75, color[2] * 0.75] : color;
      this.lit.tri(s0, s1, s2, up, c);
      this.lit.tri(s1, s3, s2, up, c);
    }
  }

  private flag(f: Spot, s: number): void {
    const y = this.hill!.height(f.x, f.d);
    const { time, lit } = this;
    const pole: Vec3 = [0.15, 0.18, 0.3];
    const w = 0.1 * s;
    const z = -f.d;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [a, b] = [[f.x + (nx || 1) * w, z + (nz || 1) * w], [f.x + (nx || -1) * w, z + (nz || -1) * w]] as const;
      lit.tri([a[0], y - 0.5, a[1]], [b[0], y - 0.5, b[1]], [b[0], y + 9.4 * s, b[1]], [nx, 0, nz], pole);
      lit.tri([a[0], y - 0.5, a[1]], [b[0], y + 9.4 * s, b[1]], [a[0], y + 9.4 * s, a[1]], [nx, 0, nz], pole);
    }
    // The cloth waves in three pieces.
    const at = (k: number, top: boolean): Vec3 => {
      const bend = Math.sin(time * 5 + f.x - k * 2.4) * 0.42 * s * k;
      const half = 1.25 * s * (1 - k);
      return [f.x + 3.9 * s * k, y + (8.1 + bend * 0.3) * s + (top ? half : -half), z + bend];
    };
    for (let i = 0; i < 3; i++) {
      const [a, b, c, e] = [at(i / 3, true), at(i / 3, false), at((i + 1) / 3, false), at((i + 1) / 3, true)];
      const n: Vec3 = [Math.cos(time * 5 + f.x - i) * 0.25, 0.35, 0.85];
      const shade: Vec3 = i & 1 ? [FLAG[0] * 0.92, FLAG[1] * 0.92, FLAG[2]] : FLAG;
      lit.tri(a, b, c, n, shade, 0.45);
      lit.tri(a, c, e, n, shade, 0.45);
    }
  }

  /** The ski that has come off slides on its own. */
  private loose(k: NonNullable<RideScene['ski']>, a: Actor): void {
    const hill = this.hill!;
    const n: Vec3 = [0, 1, 0];
    hill.normal(k.x, k.d, n);
    const up: Vec3 = [n[0], n[1], -n[2]];
    const slope = norm(cross(cross(up, [Math.sin(k.th), 0, -Math.cos(k.th)]), up));
    const [f, top]: [Vec3, Vec3] = k.stuck ? [norm([0.16, 1, 0.1]), [0, 0, 1]] : [slope, up];
    const r = norm(cross(f, top));
    const o: Vec3 = [k.x, hill.height(k.x, k.d) + (k.stuck ? 0.75 : 0.12 + Math.abs(Math.sin(k.roll)) * 0.25), -k.d];
    const wide = k.stuck ? 1.7 : 1;
    const p = (x: number, z: number, y = 0): Vec3 => add(add(add(o, r, x * SIZE * wide), f, z * SIZE), top, y);
    const c = a.role.outfit.skis;
    for (const [z0, z1, y0, y1, color] of [[-0.9, 0.85, 0, 0, c], [0.85, 1.1, 0, 0.16, a.role.outfit.scarf]] as const) {
      this.lit.tri(p(-0.07, z0, y0), p(0.07, z0, y0), p(0.07, z1, y1), up, color, 0.5);
      this.lit.tri(p(-0.07, z0, y0), p(0.07, z1, y1), p(-0.07, z1, y1), up, color, 0.5);
    }
  }

  /** Signs, names, lines of speed. */
  private overlay(s: RideScene, cast: readonly { a: Actor; m: Moving; shown: boolean }[]): void {
    const { sprites: q, scale: k, renderer: r } = this;
    const [W, H] = [r.width, r.height];
    const unit = k * clamp(Math.min(W, H) / k / 640, 0.85, 1.6);
    q.begin();
    const speed = Math.hypot(s.me.vx, s.me.vd);
    if (speed > 15) {
      const a = clamp((speed - 14) / 42, 0, 0.36);
      const beat = (this.time * 18) | 0;
      for (let i = 0; i < 22; i++) {
        const w = hash(i, beat + i * 7, 1) * TAU;
        const from = 0.56 + 0.3 * hash(i, beat, 2);
        const l = 0.05 + speed * 0.004;
        const [c, z] = [Math.cos(w) * W * 0.62, Math.sin(w) * H * 0.72];
        q.streak(W / 2 + c * from, H * 0.45 + z * from, W / 2 + c * (from + l), H * 0.45 + z * (from + l), 2 * k, [0.3, 0.38, 0.64], a);
      }
    }
    // Nobody's name may lie on the player.
    const [mine, feet] = [this.at(s.me.x, s.me.y + 2.9, s.me.d), this.at(s.me.x, s.me.y - 0.4, s.me.d)];
    cast.forEach(({ a, m }, i) => {
      if (i === 0 || Math.abs(m.d - s.me.d) > 240) return;
      const p = this.at(m.x, m.y + 3.1, m.d);
      if (p[1] > mine[1] && p[1] - (24 * unit) / k < feet[1] && Math.abs(p[0] - mine[0]) < (60 * unit) / k) return;
      if (p[2] < 7 || p[2] > 240 || p[0] * k < 20 || p[0] * k > W - 20) return;
      q.name(this.actors.indexOf(a), p[0] * k, p[1] * k, 24 * unit, a.role.ghost ? 0.6 : 1);
    });
    // The nearest sign keeps its place, the farther ones move aside from it.
    const signs: { f: Sign | null; x: number; y: number; size: number }[] = [];
    const aside = (x: number, y: number, size: number): number => {
      for (const o of signs) {
        const room = (o.size + size) * 0.56;
        if (Math.abs(x - o.x) < room && Math.abs(y - o.y) < o.size + size) x = o.x + (x < o.x ? -room : room);
      }
      return clamp(x, size * 0.8, W - size * 0.8);
    };
    if (s.ski) {
      // High enough to leave the ski itself in sight.
      const p = this.at(s.ski.x, this.hill!.height(s.ski.x, s.ski.d) + 4.5, s.ski.d);
      const size = 40 * unit;
      if (p[2] > 6 && s.ski.d > s.me.d) signs.push({ f: null, x: clamp(p[0] * k, size, W - size), y: clamp(p[1] * k, H * 0.3 + size, H * 0.7), size });
    }
    for (const f of [...s.signs].sort((a, b) => a.far - b.far)) {
      const p = this.at(f.x, this.hill!.height(f.x, f.d) + 11, f.d);
      if (p[2] < 14 || f.far < 4 || f.far > 330) continue;
      const size = 46 * unit * clamp(1.5 - f.far / 300, 0.8, 1.35) * (f.alarm ? 1.16 + 0.1 * Math.sin(this.time * 14) : 1);
      // Below the words in the middle of the screen: «Brake!» must not cover the number it is about.
      const y = clamp(p[1] * k, H * 0.3 + size, H * 0.62);
      signs.push({ f, x: aside(p[0] * k, y, size), y, size });
    }
    for (const { f, x, y, size } of signs.reverse()) {
      if (!f) {
        q.mark('ski', x, y - size * 0.5, size);
        this.distance(Math.round(s.ski!.d - s.me.d), x, y, unit);
        continue;
      }
      q.mark(f.limit ? (f.alarm ? 'alarm' : 'sign') : Sprites.of(f.type === 'cliff' ? 'open' : f.type), x, y - size * 0.5, size);
      if (f.limit) q.number(String(f.limit), x, y - size * 0.5 + size * 0.155, size * 0.4, f.alarm ? [1, 1, 1] : INK);
      this.distance(Math.round(f.far), x, y, unit);
    }
    q.flush();
  }

  private metre = 'м';
  setMetre(m: string): void {
    this.metre = m;
  }
  private distance(far: number, x: number, y: number, unit: number): void {
    const q = this.sprites;
    const text = String(far);
    const h = 16 * unit;
    const w = q.width(text + this.metre, h) + 14 * unit;
    q.bar(x - w / 2, y + 4 * unit, w, h * 1.32, INK, 0.86);
    q.number(text, x - q.width(this.metre, h) / 2 - unit, y + 4 * unit + h * 1.04, h, [1, 1, 1]);
    q.number(this.metre, x + q.width(text, h) / 2 + unit, y + 4 * unit + h * 1.04, h, [0.78, 0.83, 0.95]);
  }

  // ---- The mountain from below ----

  whole(s: HillScene, dt: number): void {
    const { hill, look, renderer: r } = this;
    if (!hill || !look) return;
    this.time += dt;
    this.view = overview(hill, r.width / r.height, s.free, s.sway);
    if (!r.begin(this.view, look.haze * 0.3)) return;
    r.ground(true);
    r.scenery(0, true);
    r.sky();
    this.flat.count = 0;
    for (const l of s.lines) this.line(l, s.at);
    r.flats(0, true, [], this.flat);
    this.lit.count = 0;
    for (const f of s.flags) this.flag(f, 2.5);
    r.moving(this.lit);
    if (look.house === 'kolyba' && r.spec.pixels) {
      // Smoke over the kolyba.
      const [x, d] = [42.6, hill.end + 26.6];
      const y = hill.height(x, d) + 9;
      for (let i = 0; i < 14; i++) {
        const k = (i / 14 + this.time * 0.045) % 1;
        this.smoke.set([x + k * 13 + Math.sin(this.time * 0.6 + i) * k * 2, y + k * 21, -d, 2 + k * 6, 0.5 * (1 - k) * smooth(0, 0.12, k)], i * 5);
      }
      r.dots(this.smoke, 14, [0.93, 0.92, 0.96]);
    }
    const q = this.sprites;
    q.begin();
    const { scale: k } = this;
    const unit = k * clamp(Math.min(r.width, r.height) / k / 640, 0.85, 1.5);
    for (const l of s.lines) {
      for (const t of l.falls) {
        if (t > s.at) continue;
        const p = this.point(l, t);
        const v = this.at(p[0], p[1] + 2, p[2]);
        q.mark('fall', v[0] * k, v[1] * k, 13 * unit);
      }
    }
    for (const l of s.lines) {
      const end = l.points[l.points.length - 1]!;
      if (s.at > end + 0.4) continue;
      const p = this.point(l, s.at);
      const v = this.at(p[0], p[1] + 4, p[2]);
      q.name(l.role, v[0] * k, v[1] * k, 22 * unit);
    }
    q.flush();
  }

  private point(l: Line, t: number): Vec3 {
    const { points: p } = l;
    let i = 0;
    while (i + 8 < p.length && p[i + 7]! < t) i += 4;
    const k = clamp((t - p[i + 3]!) / Math.max(1e-3, p[i + 7]! - p[i + 3]!), 0, 1);
    return [lerp(p[i]!, p[i + 4]!, k), lerp(p[i + 1]!, p[i + 5]!, k), lerp(p[i + 2]!, p[i + 6]!, k)];
  }

  private line(l: Line, at: number): void {
    const { points: p, role } = l;
    const mine = role === 0;
    const w = mine ? 2.3 : 1.6;
    const lift = mine ? 1.9 : 1.4;
    const { color } = this.actors[role]?.role ?? { color: INK };
    const up: Vec3 = [0, 1, 0];
    const alpha = mine ? 1 : 0.88;
    let [px, pd] = [0, 0];
    for (let i = 4; i < p.length && p[i - 1]! < at; i += 4) {
      const [x0, y0, d0, x1, y1, d1] = [p[i - 4]!, p[i - 3]!, p[i - 2]!, p[i]!, p[i + 1]!, p[i + 2]!];
      const len = Math.hypot(x1 - x0, d1 - d0) || 1;
      const [nx, nd] = [(-(d1 - d0) / len) * w, ((x1 - x0) / len) * w];
      if (i === 4) [px, pd] = [nx, nd];
      const a: Vec3 = [x0 - px, y0 + lift, -(d0 - pd)];
      const b: Vec3 = [x0 + px, y0 + lift, -(d0 + pd)];
      const c: Vec3 = [x1 + nx, y1 + lift, -(d1 + nd)];
      const e: Vec3 = [x1 - nx, y1 + lift, -(d1 - nd)];
      this.flat.tri(a, b, c, up, color, alpha);
      this.flat.tri(a, c, e, up, color, alpha);
      [px, pd] = [nx, nd];
    }
  }
}
