// The labels on the mountain that one looks at from below: a button for every
// pass, and the way of the arrows between them.

import type { Hill } from '../core/hill.ts';
import type { Pass } from '../core/plan.ts';
import type { Stage } from '../view/stage.ts';
import { h } from './dom.ts';
import type { Strings } from './i18n.ts';
import { FLAG, svg } from './panels.ts';

/** The number on a sign: km/h by fives, never more than the skis stand. 0: any speed will do. */
export const signOf = (p: Pass): number => (p.type === 'cliff' && p.max * 3.6 < 125 ? Math.floor((p.max * 3.6 + 0.5) / 5) * 5 : 0);

export class Labels {
  readonly root = h('div.labels');
  private readonly buttons = new Map<number, HTMLButtonElement>();
  private tiers: Pass[][] = [];

  build(hill: Hill, t: Strings, metres: (h: number) => string, toggle: (p: Pass) => void): void {
    this.buttons.clear();
    this.tiers = hill.plan.tiers.map((_, k) => hill.plan.passes.filter((p) => p.tier === k).sort((a, b) => a.x - b.x));
    this.root.replaceChildren();
    // From the top of the picture to its bottom: the first band is the farthest one.
    for (const p of this.tiers.flat()) {
      const limit = signOf(p);
      const what = p.type === 'cliff' ? `${metres(p.h)} ${t.metre}` : t.passes[p.type];
      const b = h('button', { type: 'button', 'data-nav': true, 'aria-pressed': 'false', 'aria-label': `${t.passes[p.type]} ${what} ${limit || ''}`, onclick: () => toggle(p) }, limit ? h('span.limit', null, String(limit)) : null, h('span.what', null, what), svg(FLAG, 'flag'));
      b.className = `pass ${p.type}${limit ? ' signed' : ''}`;
      this.buttons.set(p.i, b);
      this.root.append(b);
    }
  }

  mark(flags: ReadonlySet<number>): void {
    for (const [i, b] of this.buttons) b.setAttribute('aria-pressed', String(flags.has(i)));
  }

  /** Puts every label over its pass; labels of neighbours move apart instead of covering one another. */
  place(stage: Stage, hill: Hill): void {
    for (const row of this.tiers) {
      const list = row.map((p) => {
        const d = hill.lip(p.x, p.tier) - 6;
        const [x, y] = stage.at(p.x, hill.height(p.x, d) + 3, d);
        const el = this.buttons.get(p.i)!;
        return { el, x, y, half: el.offsetWidth / 2 };
      }).sort((a, b) => a.x - b.x);
      for (let k = 0; k < 12; k++) {
        for (let i = 1; i < list.length; i++) {
          const [a, b] = [list[i - 1]!, list[i]!];
          const over = a.half + b.half + 3 - (b.x - a.x);
          if (over <= 0) continue;
          a.x -= over / 2;
          b.x += over / 2;
        }
        const end = list[list.length - 1]!;
        end.x = Math.min(end.x, innerWidth - end.half - 4);
        list[0]!.x = Math.max(list[0]!.x, list[0]!.half + 4);
      }
      for (const { el, x, y } of list) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  private where(): { row: number; at: number } | null {
    for (const [row, list] of this.tiers.entries()) {
      const at = list.findIndex((p) => this.buttons.get(p.i) === document.activeElement);
      if (at >= 0) return { row, at };
    }
    return null;
  }

  private focus(row: number, x: number): boolean {
    const list = this.tiers[row];
    if (!list?.length) return false;
    const p = list.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    this.buttons.get(p.i)!.focus({ preventScroll: true });
    return true;
  }
  first(): boolean {
    return this.focus(0, 0);
  }
  last(): boolean {
    return this.focus(this.tiers.length - 1, 0);
  }

  /** An arrow: moves along the bands. 'out' when it leads away from the mountain, null when no pass is chosen. The mountain is seen from below: its right is our left. */
  arrow(key: string): 'moved' | 'down' | 'aside' | null {
    const w = this.where();
    if (!w) return null;
    const p = this.tiers[w.row]![w.at]!;
    if (key === 'ArrowUp') return this.focus(Math.max(0, w.row - 1), p.x) ? 'moved' : 'aside';
    if (key === 'ArrowDown') return this.focus(w.row + 1, p.x) ? 'moved' : 'down';
    const step = (key === 'ArrowRight' ? 1 : -1) * -1;
    const next = this.tiers[w.row]![w.at + step];
    if (!next) return 'aside';
    this.buttons.get(next.i)!.focus({ preventScroll: true });
    return 'moved';
  }
}
