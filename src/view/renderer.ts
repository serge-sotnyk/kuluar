// Everything that talks to WebGL. What is drawn is decided in stage.ts.

import { D0, DD, X0, DX } from '../core/hill.ts';
import { createRng, noise } from '../core/math.ts';
import { BUCKET, FROM, PIECE, PIECES_ACROSS, PIECE_VERTICES, pieceIndex, woodsColor, type Row, type SceneData } from './build.ts';
import { buffer, enable, forget, GROUND_STRIDE, program, THING_STRIDE, type Program } from './gl.ts';
import type { Look } from './look.ts';
import { SPECS, type Picture, type Spec } from './picture.ts';
import { DOTS, FIGURE, FLAT, GROUND_FULL, GROUND_PLAIN, GROUND_SIMPLE, SKY, SPRITES, THINGS } from './shaders.ts';
import { buildSky } from './sky.ts';
import { sides, type Vec3, type View } from './vec.ts';

/** Triangles that change every frame, in the "things" format. */
export class Stream {
  readonly bytes: ArrayBuffer;
  private readonly f: Float32Array;
  private readonly i: Int8Array;
  private readonly u: Uint8Array;
  count = 0;

  constructor(readonly most: number) {
    this.bytes = new ArrayBuffer(most * THING_STRIDE);
    this.f = new Float32Array(this.bytes);
    this.i = new Int8Array(this.bytes);
    this.u = new Uint8Array(this.bytes);
  }
  v(x: number, y: number, z: number, n: Vec3, c: Vec3, a: number, light = 1): void {
    if (this.count >= this.most) return;
    const k = this.count++;
    const w = k * 5;
    const b = k * THING_STRIDE;
    this.f[w] = x;
    this.f[w + 1] = y;
    this.f[w + 2] = z;
    this.i[b + 12] = n[0] * 127;
    this.i[b + 13] = n[1] * 127;
    this.i[b + 14] = n[2] * 127;
    this.i[b + 15] = light * 127;
    this.u[b + 16] = Math.min(255, c[0] * 255);
    this.u[b + 17] = Math.min(255, c[1] * 255);
    this.u[b + 18] = Math.min(255, c[2] * 255);
    this.u[b + 19] = Math.min(255, a * 255);
  }
  tri(a: Vec3, b: Vec3, c: Vec3, n: Vec3, color: Vec3, alpha = 0): void {
    this.v(a[0], a[1], a[2], n, color, alpha);
    this.v(b[0], b[1], b[2], n, color, alpha);
    this.v(c[0], c[1], c[2], n, color, alpha);
  }
}

interface Land {
  data: SceneData;
  look: Look;
  sky: Float32Array<ArrayBuffer>;
}
interface Buffers {
  ground: WebGLBuffer;
  far: WebGLBuffer;
  farIndex: WebGLBuffer;
  near: WebGLBuffer;
  distant: WebGLBuffer;
  shadows: WebGLBuffer;
  things: WebGLBuffer;
  sky: WebGLBuffer;
}
export interface FigureMesh { data: ArrayBuffer; count: number; buffer: WebGLBuffer | null }

const STEPS = [1, 2, 4, 8] as const;

export class Renderer {
  readonly gl: WebGLRenderingContext | null;
  /** The chip counts precisely enough for the full picture. */
  readonly precise: boolean = false;
  picture: Picture = 'simple';
  lost = false;
  /** Triangles and calls of the last frame. */
  triangles = 0;
  calls = 0;
  width = 1;
  height = 1;

  private programs!: Record<'full' | 'simple' | 'plain' | 'things' | 'flat' | 'figure' | 'dots' | 'sky' | 'sprites', Program | null>;
  private pieces: { b: WebGLBuffer; n: number }[] = [];
  private noise: WebGLTexture | null = null;
  private atlas: WebGLTexture | null = null;
  private atlasSource: HTMLCanvasElement | null = null;
  private stream: WebGLBuffer | null = null;
  private land: Land | null = null;
  private b: Buffers | null = null;
  private meshes = new Set<FigureMesh>();
  private view!: View;
  private haze = 0;
  /** Changes when every buffer has to be made again. */
  generation = 0;

  constructor(readonly canvas: HTMLCanvasElement, tv: boolean) {
    const options: WebGLContextAttributes = { antialias: !tv, alpha: false, stencil: true, powerPreference: 'high-performance', preserveDrawingBuffer: false };
    this.gl = canvas.getContext('webgl', options) ?? (canvas.getContext('experimental-webgl', options) as WebGLRenderingContext | null);
    const { gl } = this;
    if (!gl) return;
    this.precise = (gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ?? 0) >= 23;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault(); // otherwise it never comes back
      this.lost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.init();
      if (this.land) this.upload();
    });
    this.init();
  }

  get spec(): Spec {
    return SPECS[this.picture];
  }

  private init(): void {
    const gl = this.gl!;
    this.generation++;
    forget(gl);
    this.b = null;
    this.programs = { full: null, simple: null, plain: null, things: null, flat: null, figure: null, dots: null, sky: null, sprites: null };
    this.pieces = STEPS.map((s) => {
      const index = pieceIndex(s);
      return { b: buffer(gl, index, gl.ELEMENT_ARRAY_BUFFER), n: index.length };
    });
    this.stream = gl.createBuffer();
    this.noise = this.makeNoise(this.precise ? 256 : 128);
    this.atlas = null;
    if (this.atlasSource) this.setAtlas(this.atlasSource);
    for (const m of this.meshes) m.buffer = null;
  }

  private program(name: keyof Renderer['programs']): Program {
    const sources = { full: GROUND_FULL, simple: GROUND_SIMPLE, plain: GROUND_PLAIN, things: THINGS, flat: FLAT, figure: FIGURE, dots: DOTS, sky: SKY, sprites: SPRITES };
    const s = sources[name];
    return (this.programs[name] ??= program(this.gl!, s.vs, s.fs, s.attributes));
  }

  /** Snow close up: drifts, ripples, grains, sparks. Repeats without a seam. */
  private makeNoise(size: number): WebGLTexture {
    const gl = this.gl!;
    const px = new Uint8Array(size * size * 4);
    const rng = createRng(17);
    const lattice = (f: number, seed: number): Float32Array => {
      // A lattice that closes on itself, stretched to the size of the picture.
      const g = new Float32Array(f * f);
      for (let i = 0; i < g.length; i++) g[i] = noise((i % f) * 3.7 + 0.5, Math.floor(i / f) * 5.3 + 0.5, seed) * 0.5 + 0.5;
      const out = new Float32Array(size * size);
      for (let y = 0; y < size; y++) {
        const v = (y / size) * f;
        const j = Math.floor(v);
        const b = v - j;
        const q = b * b * (3 - 2 * b);
        for (let x = 0; x < size; x++) {
          const u = (x / size) * f;
          const i = Math.floor(u);
          const a = u - i;
          const p = a * a * (3 - 2 * a);
          const [i1, j1] = [(i + 1) % f, (j + 1) % f];
          const [k0, k1] = [g[j * f + i]! + (g[j * f + i1]! - g[j * f + i]!) * p, g[j1 * f + i]! + (g[j1 * f + i1]! - g[j1 * f + i]!) * p];
          out[y * size + x] = k0 + (k1 - k0) * q;
        }
      }
      return out;
    };
    const layers = [[4, 9, 19, 41], [7, 15, 31, 62], [28, 57, 90, 120]].map((row, c) => {
      const all = row.map((f, i) => lattice(Math.min(f, size / 2), c * 10 + i + 1));
      const out = new Float32Array(size * size);
      let [low, high] = [9, -9];
      for (let i = 0; i < out.length; i++) {
        out[i] = all[0]![i]! * 0.5 + all[1]![i]! * 0.27 + all[2]![i]! * 0.15 + all[3]![i]! * 0.08;
        low = Math.min(low, out[i]!);
        high = Math.max(high, out[i]!);
      }
      return out.map((v) => (v - low) / (high - low));
    });
    for (let i = 0; i < size * size; i++) {
      for (let c = 0; c < 3; c++) px[i * 4 + c] = layers[c]![i]! * 255;
      px[i * 4 + 3] = rng() > 0.985 ? 255 : 0;
    }
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, this.precise ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  /** The picture with signs, digits and names (sprites.ts). */
  setAtlas(source: HTMLCanvasElement): void {
    this.atlasSource = source;
    const { gl } = this;
    if (!gl || this.lost) return;
    this.atlas ??= gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  load(data: SceneData, look: Look): void {
    this.land = { data, look, sky: buildSky(look) };
    if (this.gl && !this.lost) this.upload();
  }

  private upload(): void {
    const gl = this.gl!;
    const { data, sky } = this.land!;
    if (this.b) for (const b of Object.values(this.b)) gl.deleteBuffer(b as WebGLBuffer);
    this.b = {
      ground: buffer(gl, data.ground),
      far: buffer(gl, data.far),
      farIndex: buffer(gl, data.farIndex, gl.ELEMENT_ARRAY_BUFFER),
      near: buffer(gl, data.near.data),
      distant: buffer(gl, data.distant.data),
      shadows: buffer(gl, data.shadows.data),
      things: buffer(gl, data.things),
      sky: buffer(gl, sky),
    };
  }

  resize(w: number, h: number): void {
    this.width = this.canvas.width = Math.max(1, Math.round(w));
    this.height = this.canvas.height = Math.max(1, Math.round(h));
  }

  // ---- A frame ----

  /** False when there is nothing to draw with. */
  begin(view: View, haze: number): boolean {
    const { gl, land } = this;
    if (!gl || this.lost || !land || !this.b) return false;
    this.view = view;
    this.haze = haze;
    this.triangles = this.calls = 0;
    gl.viewport(0, 0, this.width, this.height);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(land.look.fog[0], land.look.fog[1], land.look.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    return true;
  }

  private use(name: keyof Renderer['programs']): Program['u'] {
    const gl = this.gl!;
    const { p, u } = this.program(name);
    const { look } = this.land!;
    gl.useProgram(p);
    if (u.M) gl.uniformMatrix4fv(u.M, false, this.view.m);
    if (u.E) gl.uniform3fv(u.E, this.view.eye);
    if (u.S) gl.uniform3fv(u.S, look.sun);
    if (u.SL) gl.uniform3fv(u.SL, look.sunlight);
    if (u.SH) gl.uniform3fv(u.SH, look.shade);
    if (u.FC) gl.uniform3fv(u.FC, look.fog);
    if (u.GC) gl.uniform3f(u.GC, look.fog[0] + look.glow[0] * 0.3, look.fog[1] + look.glow[1] * 0.12, look.fog[2] - 0.12);
    if (u.fog) gl.uniform1f(u.fog, this.haze);
    if (u.ML) gl.uniform2f(u.ML, this.land!.data.mist, look.mist);
    return u;
  }

  private count(vertices: number): void {
    this.triangles += vertices / 3;
    this.calls++;
  }

  /** The slope and the land around it. `whole`: seen from below, everything in the same detail. */
  ground(whole: boolean): void {
    const gl = this.gl!;
    const b = this.b!;
    const { data, look } = this.land!;
    const { spec, view } = this;
    const full = spec.pixels && this.precise;
    const u = this.use(full ? 'full' : this.picture === 'plain' ? 'plain' : 'simple');
    if (u.T) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.noise);
      gl.uniform1i(u.T, 0);
    }
    if (u.SN) gl.uniform3fv(u.SN, look.snow);
    if (u.IC) gl.uniform3fv(u.IC, look.ice);
    if (u.RK) gl.uniform3fv(u.RK, look.rock);
    if (u.gloss) gl.uniform1f(u.gloss, 1);
    // The texture is counted from a place near the eye: small numbers stay exact. The step is a whole number of its repeats.
    if (u.O) gl.uniform3f(u.O, Math.round((view.eye[0] * 0.055) / 1) / 0.055, Math.round((view.eye[2] * 0.032) / 1) / 0.032, 0);
    enable(gl, full ? 3 : 2);
    const format = (offset: number): void => {
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, GROUND_STRIDE, offset);
      if (full) {
        gl.vertexAttribPointer(1, 4, gl.BYTE, true, GROUND_STRIDE, offset + 12);
        gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, GROUND_STRIDE, offset + 16);
      } else gl.vertexAttribPointer(1, 3, gl.UNSIGNED_BYTE, true, GROUND_STRIDE, offset + 20);
    };
    const planes = sides(view);
    const [ex, , ez] = view.eye;
    gl.bindBuffer(gl.ARRAY_BUFFER, b.ground);
    let bound = -1;
    // From near to far: what is hidden is not painted.
    const list: { at: number; k: number; far: number }[] = [];
    for (let q = 0, i = 0; q < data.piecesDown; q++) {
      for (let p = 0; p < PIECES_ACROSS; p++, i++) {
        const x0 = X0 + p * PIECE * DX;
        const x1 = x0 + PIECE * DX;
        const z1 = -(D0 + q * PIECE * DD);
        const z0 = z1 - PIECE * DD;
        const y0 = data.heights[i * 2]!;
        const y1 = data.heights[i * 2 + 1]!;
        if (planes.some(([a, bb, c, d]) => a! * (a! > 0 ? x1 : x0) + bb! * (bb! > 0 ? y1 : y0) + c! * (c! > 0 ? z1 : z0) + d! < 0)) continue;
        const far = Math.hypot(Math.max(x0 - ex, 0, ex - x1), Math.max(z0 - ez, 0, ez - z1));
        const k = whole ? (spec.whole === 1 ? 0 : spec.whole === 2 ? 1 : 2) : spec.detail.findIndex((most) => far < most);
        list.push({ at: i, k: k < 0 ? 3 : k, far });
      }
    }
    list.sort((a, c) => a.far - c.far);
    for (const { at, k } of list) {
      if (k !== bound) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.pieces[(bound = k)]!.b);
      format(at * PIECE_VERTICES * GROUND_STRIDE);
      gl.drawElements(gl.TRIANGLES, this.pieces[k]!.n, gl.UNSIGNED_SHORT, 0);
      this.count(this.pieces[k]!.n);
    }
    // Far away the place of the ice is taken by the woods.
    if (u.IC) gl.uniform3fv(u.IC, woodsColor(look));
    if (u.gloss) gl.uniform1f(u.gloss, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.far);
    format(0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.farIndex);
    gl.drawElements(gl.TRIANGLES, data.farIndex.length, gl.UNSIGNED_SHORT, 0);
    this.count(data.farIndex.length);
  }

  private things(): void {
    const gl = this.gl!;
    enable(gl, 3);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, THING_STRIDE, 0);
    gl.vertexAttribPointer(1, 4, gl.BYTE, true, THING_STRIDE, 12);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, THING_STRIDE, 16);
  }

  /** The part of a row between two places down the hill. */
  private part(row: Row, from: number, to: number): void {
    const last = row.starts.length - 1;
    const a = Math.min(last, Math.max(0, Math.floor((from - FROM) / BUCKET)));
    const b = Math.min(last, Math.max(0, Math.ceil((to - FROM) / BUCKET)));
    const n = row.starts[b]! - row.starts[a]!;
    if (n <= 0) return;
    this.gl!.drawArrays(this.gl!.TRIANGLES, row.starts[a]!, n);
    this.count(n);
  }

  /** Trees, stones, houses. `d`: where the eye is, down the hill. */
  scenery(d: number, whole: boolean): void {
    const gl = this.gl!;
    const b = this.b!;
    const { data } = this.land!;
    const { spec } = this;
    this.use('things');
    gl.bindBuffer(gl.ARRAY_BUFFER, b.things);
    this.things();
    gl.drawArrays(gl.TRIANGLES, 0, data.things.byteLength / THING_STRIDE);
    this.count(data.things.byteLength / THING_STRIDE);
    const from = FROM + Math.floor((d - 24 - FROM) / BUCKET) * BUCKET;
    const near = FROM + Math.floor((d + spec.trees - FROM) / BUCKET) * BUCKET;
    if (!whole) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b.near);
      this.things();
      this.part(data.near, from, near);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, b.distant);
    this.things();
    if (whole) this.part(data.distant, FROM, 1e5);
    else this.part(data.distant, near, d + spec.distant);
  }

  /** Behind everything that is already there. */
  sky(): void {
    const gl = this.gl!;
    this.use('sky');
    const { sky } = this.land!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.b!.sky);
    enable(gl, 2);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    // The dome is as far as the depth goes: the near half of the depth range is not touched.
    gl.depthRange(1, 1);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, sky.length / 6);
    gl.depthRange(0, 1);
    gl.depthMask(true);
    this.count(sky.length / 6);
  }

  private blending(on: boolean): void {
    const gl = this.gl!;
    if (on) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    } else gl.disable(gl.BLEND);
    gl.depthMask(!on);
  }

  /** The shadows of trees, tracks, and everything else painted on the snow. */
  flats(d: number, whole: boolean, tracks: readonly { buffer: WebGLBuffer | null; count: number }[], more: Stream): void {
    const gl = this.gl!;
    const u = this.use('flat');
    this.blending(true);
    gl.uniform1f(u.fade!, whole ? 1e5 : this.spec.pixels ? 460 : 170);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.b!.shadows);
    this.things();
    if (whole) this.part(this.land!.data.shadows, FROM, 1e5);
    else this.part(this.land!.data.shadows, d - 24, d + (this.spec.pixels ? 460 : 170));
    for (const t of tracks) {
      if (!t.buffer || t.count === 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, t.buffer);
      this.things();
      gl.drawArrays(gl.TRIANGLES, 0, t.count);
      this.count(t.count);
    }
    gl.uniform1f(u.fade!, 1e5);
    this.dynamic(more);
    this.blending(false);
  }

  private dynamic(s: Stream): void {
    if (s.count === 0) return;
    const gl = this.gl!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stream);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(s.bytes, 0, s.count * THING_STRIDE), gl.DYNAMIC_DRAW);
    this.things();
    gl.drawArrays(gl.TRIANGLES, 0, s.count);
    this.count(s.count);
  }

  /** Lit triangles that were made for this frame. */
  moving(s: Stream): void {
    if (s.count === 0) return;
    this.use('things');
    this.dynamic(s);
  }

  mesh(data: ArrayBuffer, count: number): FigureMesh {
    const m: FigureMesh = { data, count, buffer: null };
    this.meshes.add(m);
    return m;
  }

  /** Forgets a shape that will not be drawn any more. */
  drop(m: FigureMesh): void {
    if (m.buffer && this.gl && !this.lost) this.gl.deleteBuffer(m.buffer);
    m.buffer = null;
    this.meshes.delete(m);
  }

  /** `plane`: the ground under the skier for a shadow; `ghost`: how much of a transparent one is seen. */
  figure(m: FigureMesh, bones: Float32Array, colors: Float32Array, o: { light: number; glow?: number; plane?: readonly [Vec3, number]; ghost?: number }): void {
    const gl = this.gl!;
    const u = this.use('figure');
    m.buffer ??= buffer(gl, m.data);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer);
    this.things();
    gl.uniform4fv(u.B!, bones);
    gl.uniform3fv(u.pal!, colors);
    gl.uniform1f(u.w!, o.light);
    gl.uniform1f(u.ski!, o.glow ?? 0);
    const { look } = this.land!;
    if (o.plane) {
      const [n, w] = o.plane;
      gl.uniform4f(u.plane!, n[0], n[1], n[2], w);
      gl.uniform4f(u.tint!, look.shade[0] * 0.62, look.shade[1] * 0.68, look.shade[2] * 0.8, -0.55 * o.light);
      gl.uniform1f(u.alpha!, 1);
      this.blending(true);
      // Every pixel of a shadow is darkened once.
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFunc(gl.EQUAL, 0, 0xff);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    } else {
      gl.uniform4f(u.plane!, 0, 1, 0, 0);
      const ghost = o.ghost ?? 0;
      gl.uniform4f(u.tint!, 0.82, 0.92, 1, ghost ? 0.62 : 0);
      gl.uniform1f(u.alpha!, ghost || 1);
      this.blending(false);
      if (ghost) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
    }
    gl.drawArrays(gl.TRIANGLES, 0, m.count);
    this.count(m.count);
    if (o.plane) gl.disable(gl.STENCIL_TEST);
    this.blending(false);
  }

  /** Round soft dots: five numbers each, the place, the size in metres and how dense it is. */
  dots(data: Float32Array, count: number, tint: Vec3): void {
    if (count === 0) return;
    const gl = this.gl!;
    const u = this.use('dots');
    gl.uniform1f(u.z!, this.height / this.view.t / 2);
    gl.uniform1f(u.most!, this.height * (this.spec.pixels ? 0.09 : 0.05));
    gl.uniform3fv(u.tint!, tint);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stream);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 5), gl.DYNAMIC_DRAW);
    enable(gl, 2);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    this.blending(true);
    gl.drawArrays(gl.POINTS, 0, count);
    this.calls++;
    this.blending(false);
  }

  /** Eight floats a vertex: the place in pixels, the place in the atlas, a colour (premultiplied). */
  sprites(data: Float32Array, vertices: number): void {
    if (vertices === 0 || !this.atlas) return;
    const gl = this.gl!;
    const u = this.use('sprites');
    gl.uniform2f(u.size!, this.width, this.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(u.T!, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stream);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, vertices * 8), gl.DYNAMIC_DRAW);
    enable(gl, 2);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, vertices);
    this.count(vertices);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }
}
