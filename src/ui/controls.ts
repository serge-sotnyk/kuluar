// Keyboard, mouse, fingers and a TV remote, turned into the same three
// things: edging, brake, jump.

import { clamp } from '../core/math.ts';
import type { Command } from '../core/ski.ts';

/** Pixels of the mouse from where it was at the start to a full press, and how far the start follows it. */
const MOUSE = 150;
const FOLLOW = 190;
/** The least way to a full press, for a mouse that started near the edge of the window. */
const NARROW = 45;
/** The same for a finger. */
const FINGER = 62;
const FINGER_FOLLOW = 82;
/** A hand at rest is not quite still. */
const REST = 0.06;

const LETTERS: Record<string, string> = {
  a: 'KeyA', ф: 'KeyA', d: 'KeyD', в: 'KeyD', s: 'KeyS', і: 'KeyS', w: 'KeyW', ц: 'KeyW', r: 'KeyR', к: 'KeyR', n: 'KeyN', т: 'KeyN', m: 'KeyM', ь: 'KeyM',
};
/** The key by its place on the keyboard, so letters work in every layout; by its letter where the browser does not say the place. */
export const keyOf = (e: KeyboardEvent): string => (e.code && e.code !== 'Unidentified' ? (e.code === 'NumpadEnter' ? 'Enter' : e.code) : (LETTERS[e.key.toLowerCase()] ?? (e.key === ' ' ? 'Space' : e.key)));

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const BRAKE = ['ArrowDown', 'KeyS'];
const HOP = ['Space', 'ArrowUp', 'KeyW', 'Enter'];
const MINE = new Set([...LEFT, ...RIGHT, ...BRAKE, ...HOP]);

interface Finger { from: number; e: number; pad: 'brake' | 'hop' | null; moved: boolean }

export class Controls {
  private readonly keys = new Set<string>();
  private readonly fingers = new Map<number, Finger>();
  private mouse: { at: number; from: number } | null = null;
  private readonly buttons = { hop: false, brake: false };
  /** What was used last: the hints speak of it. */
  kind: 'keys' | 'mouse' | 'touch' = 'keys';

  constructor(field: HTMLElement, pads: Record<'brake' | 'hop', HTMLElement>, riding: () => boolean) {
    field.addEventListener('pointerdown', (e) => {
      if (!riding()) return;
      if (e.pointerType === 'mouse') {
        this.kind = 'mouse';
        this.buttons[e.button === 2 ? 'brake' : 'hop'] = true;
      } else this.touch(e, null);
      e.preventDefault();
    });
    for (const pad of ['brake', 'hop'] as const) {
      pads[pad].addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!riding()) return;
        if (e.pointerType === 'mouse') this.buttons[pad] = true;
        else this.touch(e, pad);
      });
      pads[pad].addEventListener('contextmenu', (e) => e.preventDefault());
    }
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        if (this.mouse) {
          const step = e.clientX - this.mouse.at;
          this.mouse.at = e.clientX;
          // From the very edge the start comes along, until there is some room behind it.
          if ((step > 0 ? this.mouse.from : innerWidth - this.mouse.from) < NARROW + 8) this.mouse.from += step / 2;
          this.mouse.from = clamp(this.mouse.from, e.clientX - FOLLOW, e.clientX + FOLLOW);
        } else this.mouse = { at: e.clientX, from: e.clientX };
        if (riding() && Math.abs(this.mouse.at - this.mouse.from) > 12) this.kind = 'mouse';
        return;
      }
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      const dx = e.clientX - f.from;
      // A thumb on a button may slide a little without steering.
      if (Math.abs(dx) > (f.pad ? 14 : 3)) f.moved = true;
      f.e = clamp(dx / FINGER, -1, 1);
      if (Math.abs(dx) > FINGER_FOLLOW) f.from = e.clientX - Math.sign(dx) * FINGER_FOLLOW;
    });
    const up = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse') {
        if (e.button === 2) this.buttons.brake = false;
        else this.buttons.hop = false;
        if (e.type === 'pointercancel') this.buttons.brake = this.buttons.hop = false;
      } else this.fingers.delete(e.pointerId);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    field.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keyup', (e) => this.keys.delete(keyOf(e)));
    window.addEventListener('blur', () => this.release());
  }

  private touch(e: PointerEvent, pad: Finger['pad']): void {
    this.kind = 'touch';
    this.fingers.set(e.pointerId, { from: e.clientX, e: 0, pad, moved: false });
  }

  /** True if the key steers. */
  key(e: KeyboardEvent): boolean {
    const k = keyOf(e);
    if (!MINE.has(k)) return false;
    if (e.repeat && !this.keys.has(k)) return true; // held since a menu
    this.keys.add(k);
    this.kind = 'keys';
    // The mouse lies somewhere: it must not go on steering after an arrow.
    if (this.mouse && (LEFT.includes(k) || RIGHT.includes(k))) this.mouse.from = this.mouse.at;
    return true;
  }

  /** Everything is let go; the mouse is counted from where it is now. */
  release(): void {
    this.keys.clear();
    this.fingers.clear();
    this.buttons.hop = this.buttons.brake = false;
    this.centre();
  }
  centre(): void {
    if (this.mouse) this.mouse.from = this.mouse.at;
  }

  private held(list: readonly string[]): boolean {
    return list.some((k) => this.keys.has(k));
  }

  command(): Command {
    const fingers = [...this.fingers.values()];
    const has = (pad: 'brake' | 'hop'): boolean => this.buttons[pad] || fingers.some((f) => f.pad === pad);
    let e = (this.held(RIGHT) ? 1 : 0) - (this.held(LEFT) ? 1 : 0);
    if (!e) {
      // A finger on the snow steers; without one a thumb that slides on its button does.
      const f = fingers.filter((q) => !q.pad).pop() ?? fingers.find((q) => q.moved);
      if (f) e = f.moved ? f.e : 0;
      else if (this.mouse && !this.keys.size && this.kind === 'mouse') {
        const { at, from } = this.mouse;
        // «Again» lies by the left edge of the window, and beyond the edge the mouse is not seen: a full press has to fit before it.
        const room = (at < from ? from : innerWidth - from) - 8;
        const q = (at - from) / clamp(room, NARROW, MOUSE);
        e = clamp(Math.sign(q) * (Math.max(0, Math.abs(q) - REST) / (1 - REST)), -1, 1);
      }
    }
    return { e, brake: this.held(BRAKE) || has('brake'), hop: this.held(HOP) || has('hop') };
  }
}
