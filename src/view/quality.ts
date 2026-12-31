// Which picture, how many pixels it has, and how often it is drawn. What
// matters is an even step: 30 frames a second at equal intervals look better
// than 45 that come now after one beat of the screen and now after two.

import { SPECS, type Picture } from './picture.ts';

export type PictureSetting = 'auto' | Picture;
interface Step { picture: Picture; size: number; /** Drawn about 30 times a second, evenly, and not at every beat of the screen. */ calm: boolean }

const step = (picture: Picture, size: number, calm: boolean): Step => ({ picture, size, calm });
/** From the best. A TV gives up the frames first and then the picture; a phone is near to the eyes and the finger. */
const LADDER: Record<PictureSetting, readonly Step[]> = {
  auto: [step('full', 1, false), step('full', 0.8, false), step('full', 0.667, false), step('simple', 0.8, false), step('simple', 0.667, true), step('plain', 0.5, true)],
  full: [step('full', 1, false), step('full', 0.8, false), step('full', 0.667, false), step('full', 0.667, true)],
  simple: [step('simple', 1, false), step('simple', 0.8, false), step('simple', 0.667, true)],
  plain: [step('plain', 0.8, false), step('plain', 0.667, false), step('plain', 0.5, true)],
};
const LADDER_TV: Record<PictureSetting, readonly Step[]> = {
  auto: [step('simple', 1, false), step('simple', 1, true), step('plain', 1, true), step('plain', 0.75, true), step('plain', 0.5, true)],
  full: [step('full', 1, false), step('full', 1, true), step('full', 0.75, true)],
  simple: [step('simple', 1, false), step('simple', 1, true), step('simple', 0.75, true)],
  plain: [step('plain', 1, false), step('plain', 1, true), step('plain', 0.75, true), step('plain', 0.5, true)],
};
const KEY = 'kuluar.steps';
/** Pixels at the best step: about 1920×1200; a TV starts from 1280×720. */
const MOST = 2_400_000;
const MOST_TV = 1280 * 720;

/** Calm: the next frame is drawn at the first beat after this time, for screens of 50 to 120 Hz. Milliseconds. */
const REST = 26;
/** A frame is late if it took longer: a beat was missed. */
const LATE = 25;
const LATE_CALM = 42;
/** More late frames than this, and the step is uneven. At 30 a second a slip is seen better. */
const UNEVEN = 0.1;
const UNEVEN_CALM = 0.05;
/** Frames in a look at the pace, and frames of the start that say nothing. */
const LOOK = 60;
const START = 60;

/** How even a descent was drawn. */
export interface Pace { frames: number; /** Frames a second on the whole. */ fps: number; /** The part of frames that came late. */ late: number; /** The longest one, ms. */ worst: number }

export class Quality {
  private steps: readonly Step[];
  private level = 0;
  private setting: PictureSetting = 'auto';
  private times: number[] = [];
  private seen = -START;
  private seenLate = 0;
  private uneven = 0;
  /** Frames in a second, for the counter. */
  fps = 60;
  worst = 0;

  /** `precise`: the chip can light every pixel; without it there is no full picture. */
  constructor(private readonly tv: boolean, private readonly precise: boolean) {
    this.steps = this.ladder('auto');
    this.choose('auto');
  }

  private ladder(s: PictureSetting): readonly Step[] {
    const all = (this.tv ? LADDER_TV : LADDER)[s];
    const fit = all.filter((q) => this.precise || !SPECS[q.picture].pixels);
    return fit.length > 0 ? fit : LADDER_TV.simple;
  }

  choose(s: PictureSetting): void {
    this.setting = s;
    this.steps = this.ladder(s);
    this.level = 0;
    this.times = [];
    this.seen = -START;
    this.uneven = 0;
    try {
      // A computer or a phone may only have been busy last time: it tries one step better. A TV will not get faster.
      const [name, level] = (localStorage.getItem(KEY) ?? '').split(':');
      if (name === s) this.level = Math.max(0, Math.min(this.steps.length - 1, (Number(level) || 0) - (this.tv ? 0 : 1)));
    } catch {
      // Storage is blocked: start from the best.
    }
  }

  get now(): Step {
    return this.steps[this.level]!;
  }

  /** Canvas pixels in a CSS pixel. */
  scale(w: number, h: number): number {
    const most = this.tv ? MOST_TV : MOST;
    const q = Math.min(window.devicePixelRatio || 1, Math.sqrt(most / (w * h)));
    return Math.max(Math.min(1, 360 / Math.min(w, h)), q * this.now.size);
  }

  /** Nothing is drawn at this beat of the screen, `ms` after the last frame. */
  rests(ms: number): boolean {
    return this.now.calm && ms < REST;
  }

  /** Call for every frame that is drawn. Returns true if the pace has changed. */
  frame(dt: number, riding: boolean): void {
    this.fps += (1 / dt - this.fps) * 0.06;
    this.worst = Math.max(this.worst * 0.985, dt * 1000);
    // A single long pause is something else: another tab, a new mountain.
    if (dt > 0.25) return;
    const late = dt * 1000 > (this.now.calm ? LATE_CALM : LATE);
    if (riding) this.times.push(dt * 1000);
    this.pace(late);
  }

  /** The pace alone may change at any moment, best of all in the first menu: nothing has to be made anew. */
  private pace(late: boolean): void {
    const [now, next] = [this.now, this.steps[this.level + 1]];
    if (now.calm || next?.size !== now.size || next.picture !== now.picture) return;
    if (++this.seen > 0 && late) this.seenLate++;
    if (this.seen < LOOK) return;
    this.uneven = this.seenLate > LOOK * UNEVEN * 2 ? this.uneven + 1 : 0;
    this.seen = this.seenLate = 0;
    if (this.uneven >= 2) this.lower();
  }

  /** After a descent: how it went. A picture that was too much gets simpler for the next one. */
  settle(): { pace: Pace; changed: boolean } {
    const { times } = this;
    const { calm } = this.now;
    const frames = times.length;
    const total = times.reduce((a, b) => a + b, 0);
    const late = times.filter((t) => t > (calm ? LATE_CALM : LATE)).length;
    const pace = { frames, fps: frames ? (frames * 1000) / total : 0, late: frames ? late / frames : 0, worst: times.reduce((a, b) => Math.max(a, b), 0) };
    this.times = [];
    if (frames < LOOK * 3 || late <= frames * (calm ? UNEVEN_CALM : UNEVEN) || this.level >= this.steps.length - 1 || document.hidden) return { pace, changed: false };
    this.lower();
    return { pace, changed: true };
  }

  private lower(): void {
    this.level = Math.min(this.steps.length - 1, this.level + 1);
    try {
      localStorage.setItem(KEY, `${this.setting}:${this.level}`);
    } catch {
      // Not remembered, then.
    }
  }
}
