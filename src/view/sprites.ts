// Flat things over the picture: signs with the speed limit, distances, names,
// the lines of speed. All of them come from one picture that is painted once.

import type { PassType } from '../core/plan.ts';
import type { Renderer } from './renderer.ts';
import type { Vec3 } from './vec.ts';

export const FACE = "'Exo 2'";
const INK = '#1b2440';
const PAPER = '#fffdf9';
const RED = '#d8231f';
const YELLOW = '#ffc400';

interface Region { x: number; y: number; w: number; h: number }
const W = 1024;
const H = 512;
const DIGIT = 72;
const NAMES = 6;

export type Mark = 'sign' | 'alarm' | 'chute' | 'wood' | 'open' | 'fall' | 'ski';

export class Sprites {
  private readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private readonly glyphs = new Map<string, Region & { step: number }>();
  private readonly marks = new Map<Mark, Region>();
  private readonly names: Region[] = [];
  private readonly white: Region = { x: 2, y: 2, w: 4, h: 4 };
  private readonly data = new Float32Array(6 * 8 * 420);
  private n = 0;

  constructor(private readonly renderer: Renderer) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext('2d')!;
  }

  /** Paints everything again: the font has come, or the names are others. `metre` is the letter of the metre. */
  paint(names: readonly { text: string; color: string }[], metre: string): void {
    const { g } = this;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 8, 8);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.font = `800 ${DIGIT}px ${FACE}, sans-serif`;
    let x = 14;
    this.glyphs.clear();
    for (const c of new Set([...`0123456789${metre}`])) {
      const step = g.measureText(c).width;
      g.fillText(c, x + 2, 62);
      this.glyphs.set(c, { x, y: 4, w: Math.ceil(step) + 4, h: 76, step });
      x += Math.ceil(step) + 10;
    }
    this.paintMarks();
    this.names.length = 0;
    names.slice(0, NAMES).forEach((n, i) => {
      g.font = `700 38px ${FACE}, sans-serif`;
      const w = Math.min(330, Math.ceil(g.measureText(n.text).width) + 36);
      const [px, py] = [8 + (i % 3) * 338, 236 + Math.floor(i / 3) * 62];
      this.plate(px, py, w, 54, 14);
      g.fillStyle = n.color;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = PAPER;
      g.stroke();
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(n.text, px + w / 2, py + 29, w - 20);
      this.names.push({ x: px - 2, y: py - 2, w: w + 4, h: 58 });
    });
    this.renderer.setAtlas(this.canvas);
  }

  private plate(x: number, y: number, w: number, h: number, r: number): void {
    const { g } = this;
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  private paintMarks(): void {
    const { g } = this;
    const size = 128;
    const at = (i: number): [number, number] => [8 + i * (size + 8), 92];
    const add = (mark: Mark, i: number): [number, number] => {
      const [x, y] = at(i);
      this.marks.set(mark, { x, y, w: size, h: size });
      return [x + size / 2, y + size / 2];
    };
    // A round sign with a ring; too fast: a red octagon. The shape says it too, not only the colour.
    let [x, y] = add('sign', 0);
    const disc = (r: number, color: string): void => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    disc(62, PAPER);
    disc(58, RED);
    disc(44, PAPER);
    [x, y] = add('alarm', 1);
    for (const [r, color] of [[63, PAPER], [56, RED]] as const) {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i < 8; i++) g.lineTo(x + Math.cos((i + 0.5) * 0.7854) * r, y + Math.sin((i + 0.5) * 0.7854) * r);
      g.fill();
    }
    const pennant = (mark: Mark, i: number, draw: () => void): void => {
      [x, y] = add(mark, i);
      this.plate(x - 58, y - 58, 116, 116, 26);
      g.fillStyle = YELLOW;
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = PAPER;
      g.stroke();
      g.strokeStyle = g.fillStyle = INK;
      g.lineWidth = 11;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      draw();
    };
    pennant('chute', 2, () => {
      g.moveTo(x - 36, y - 32);
      g.lineTo(x - 14, y + 34);
      g.moveTo(x + 36, y - 32);
      g.lineTo(x + 14, y + 34);
      g.stroke();
    });
    pennant('wood', 3, () => {
      for (const [dy, w, h] of [[-40, 20, 30], [-20, 28, 34], [2, 36, 36]] as const) {
        g.moveTo(x, y + dy);
        g.lineTo(x + w, y + dy + h);
        g.lineTo(x - w, y + dy + h);
      }
      g.fill();
    });
    pennant('open', 4, () => {
      g.moveTo(x - 30, y - 34);
      g.quadraticCurveTo(x + 34, y - 26, x + 14, y + 30);
      g.moveTo(x - 6, y + 14);
      g.lineTo(x + 13, y + 34);
      g.lineTo(x + 34, y + 14);
      g.stroke();
    });
    [x, y] = add('fall', 5);
    g.lineCap = 'round';
    for (const [w, color] of [[34, PAPER], [20, INK]] as const) {
      g.lineWidth = w;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(x - 32, y - 32);
      g.lineTo(x + 32, y + 32);
      g.moveTo(x + 32, y - 32);
      g.lineTo(x - 32, y + 32);
      g.stroke();
    }
    pennant('ski', 6, () => {
      g.lineWidth = 13;
      g.moveTo(x - 32, y + 34);
      g.lineTo(x + 18, y - 22);
      g.quadraticCurveTo(x + 30, y - 38, x + 38, y - 24);
      g.stroke();
    });
  }

  // ---- A frame ----

  begin(): void {
    this.n = 0;
  }
  flush(): void {
    this.renderer.sprites(this.data, this.n);
  }

  private corner(x: number, y: number, u: number, v: number, r: number, g: number, b: number, a: number): void {
    const i = this.n * 8;
    if (i + 8 > this.data.length) return;
    this.n++;
    const { data } = this;
    data[i] = x;
    data[i + 1] = y;
    data[i + 2] = u / W;
    data[i + 3] = v / H;
    data[i + 4] = r * a;
    data[i + 5] = g * a;
    data[i + 6] = b * a;
    data[i + 7] = a;
  }

  private quad(p: Region, x: number, y: number, w: number, h: number, a: number, c: Vec3 = [1, 1, 1]): void {
    const [r, g, b] = c;
    const put = (i: number, j: number): void => this.corner(x + w * i, y + h * j, p.x + p.w * i, p.y + p.h * j, r, g, b, a);
    put(0, 0);
    put(1, 0);
    put(1, 1);
    put(0, 0);
    put(1, 1);
    put(0, 1);
  }

  mark(mark: Mark, x: number, y: number, size: number, a = 1): void {
    this.quad(this.marks.get(mark)!, x - size / 2, y - size / 2, size, size, a);
  }
  static of(type: PassType): Mark {
    return type === 'cliff' ? 'sign' : type;
  }

  /** The name of a rival over the head: its middle bottom is at x, y. */
  name(i: number, x: number, y: number, h: number, a = 1): void {
    const r = this.names[i];
    if (!r) return;
    const w = (r.w / r.h) * h;
    this.quad(r, x - w / 2, y - h, w, h, a);
  }

  number(text: string, x: number, y: number, h: number, c: Vec3, a = 1): void {
    const k = h / DIGIT;
    let w = 0;
    for (const s of text) w += (this.glyphs.get(s)?.step ?? 20) * k;
    let at = x - w / 2;
    for (const s of text) {
      const g = this.glyphs.get(s);
      if (g) this.quad(g, at - 2 * k, y - h * 0.86, g.w * k, g.h * k, a, c);
      at += (g?.step ?? 20) * k;
    }
  }
  width(text: string, h: number): number {
    let w = 0;
    for (const s of text) w += this.glyphs.get(s)?.step ?? 20;
    return (w * h) / DIGIT;
  }

  bar(x: number, y: number, w: number, h: number, c: Vec3, a: number): void {
    this.quad(this.white, x, y, w, h, a, c);
  }

  /** A line that fades out at its beginning. */
  streak(x0: number, y0: number, x1: number, y1: number, w: number, c: Vec3, a: number): void {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const [nx, ny] = [((y1 - y0) / l) * w * 0.5, (-(x1 - x0) / l) * w * 0.5];
    const [r, g, b] = c;
    const { x: u, y: v } = this.white;
    this.corner(x0 + nx, y0 + ny, u, v, r, g, b, 0);
    this.corner(x0 - nx, y0 - ny, u, v, r, g, b, 0);
    this.corner(x1 - nx, y1 - ny, u, v, r, g, b, a);
    this.corner(x0 + nx, y0 + ny, u, v, r, g, b, 0);
    this.corner(x1 - nx, y1 - ny, u, v, r, g, b, a);
    this.corner(x1 + nx, y1 + ny, u, v, r, g, b, a);
  }
}
