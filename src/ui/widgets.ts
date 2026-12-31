// The controls menus are made of, and moving between them with arrows:
// up and down go to the nearest control in that direction, left and right
// change a value or go to the neighbour.

import { h } from './dom.ts';

/** Changes a control's value; false when it is at its end already. */
const adjusters = new WeakMap<HTMLElement, (dir: -1 | 1) => boolean>();

export function button(label: string | Node, onclick: () => void, kind = ''): HTMLButtonElement {
  const b = h('button', { type: 'button', 'data-nav': true, onclick }, typeof label === 'string' ? h('span', null, label) : label);
  b.className = `button ${kind}`.trim();
  return b;
}

/** A row of values to choose from. */
export function choice<T>(label: string, options: readonly { value: T; label: string }[], value: T, onpick: (v: T) => void): HTMLElement {
  let at = Math.max(0, options.findIndex((o) => o.value === value));
  const values = h('div.values');
  const row = h('div.choice', { 'data-nav': true, tabindex: 0, role: 'radiogroup', 'aria-label': label }, h('span.caption', null, label), values);
  const show = (): void => [...values.children].forEach((el, i) => el.setAttribute('aria-checked', String(i === at)));
  const pick = (i: number): boolean => {
    if (i === at || i < 0 || i >= options.length) return false;
    at = i;
    show();
    onpick(options[at]!.value);
    return true;
  };
  options.forEach((o, i) => values.append(h('button.option', { type: 'button', tabindex: -1, role: 'radio', onclick: () => pick(i) }, o.label)));
  show();
  row.addEventListener('click', () => row.focus());
  adjusters.set(row, (dir) => pick(at + dir));
  row.addEventListener('activate', () => pick((at + 1) % options.length));
  return row;
}

/** A volume: 0 is off. Left and right change it, OK switches it off and on. */
export function volume(label: string, steps: number, value: { on: boolean; volume: number }, onchange: (v: { on: boolean; volume: number }) => void): HTMLElement {
  const v = { ...value };
  const bars = h('div.values.bars');
  const row = h('div.choice', { 'data-nav': true, tabindex: 0, role: 'slider', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': steps }, h('span.caption', null, label), bars);
  const show = (): void => {
    const level = v.on ? v.volume : 0;
    row.setAttribute('aria-valuenow', String(level));
    [...bars.children].forEach((b, i) => b.classList.toggle('on', i === 0 ? level === 0 : i <= level));
  };
  const set = (level: number): void => {
    v.on = level > 0;
    if (level > 0) v.volume = Math.min(steps, level);
    show();
    onchange({ ...v });
  };
  for (let i = 0; i <= steps; i++) bars.append(h('button.bar', { type: 'button', tabindex: -1, 'aria-label': String(i), onclick: () => set(i) }, i === 0 ? '×' : null));
  show();
  row.addEventListener('click', () => row.focus());
  adjusters.set(row, (dir) => {
    const now = v.on ? v.volume : 0;
    if (now + dir < 0 || now + dir > steps) return false;
    set(now + dir);
    return true;
  });
  row.addEventListener('activate', () => (v.on ? set(0) : set(v.volume)));
  return row;
}

export function navigable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('[data-nav]')].filter((el) => el.getClientRects().length > 0 && !(el as HTMLButtonElement).disabled);
}

/** Handles an arrow or OK inside a menu. Returns true if the key was used. */
export function navigate(root: HTMLElement, key: string): 'moved' | 'pressed' | null {
  const items = navigable(root);
  if (items.length === 0) return null;
  const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const focused = document.activeElement as HTMLElement | null;
  const here = focused ? items.find((el) => el === focused || el.contains(focused)) : undefined;
  if (!here) {
    if (!arrows.includes(key) && key !== 'Enter') return null;
    (root.querySelector<HTMLElement>('[data-nav][data-default]') ?? items[0]!).focus();
    return 'moved';
  }
  if (key === 'Enter' || key === 'Space') {
    if (adjusters.has(here)) here.dispatchEvent(new Event('activate'));
    else here.click();
    return 'pressed';
  }
  if (!arrows.includes(key)) return null;
  const flat = key === 'ArrowLeft' || key === 'ArrowRight';
  const dir = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  if (flat && adjusters.has(here)) {
    adjusters.get(here)!(dir);
    return 'moved';
  }
  // The nearest one that way: distance along the arrow, and three times the distance aside.
  const mid = (el: HTMLElement): [number, number] => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const box = here.getBoundingClientRect();
  const [x, y] = mid(here);
  let best: HTMLElement | null = null;
  let least = Infinity;
  /** To the side, but not in the same line: only when there is nothing in it. */
  let askew: HTMLElement | null = null;
  let leastAskew = Infinity;
  for (const el of items) {
    if (el === here) continue;
    const r = el.getBoundingClientRect();
    const [ex, ey] = mid(el);
    const along = flat ? (ex - x) * dir : (ey - y) * dir;
    const clear = flat ? (dir > 0 ? r.left >= box.right - 2 : r.right <= box.left + 2) : dir > 0 ? r.top >= box.bottom - 2 : r.bottom <= box.top + 2;
    if (!clear || along <= 0) continue;
    // Overlapping in the other direction counts as "straight ahead".
    const aside = flat ? Math.max(0, r.top - box.bottom, box.top - r.bottom, Math.abs(ey - y) - (r.height + box.height) / 2) : Math.max(0, r.left - box.right, box.left - r.right);
    if (flat && aside > 0) {
      if (along + aside * 3 < leastAskew) [askew, leastAskew] = [el, along + aside * 3];
      continue;
    }
    const far = along + aside * 3 + (flat ? 0 : Math.abs(ex - x) * 0.2);
    if (far < least) [best, least] = [el, far];
  }
  if (!best) best = flat ? askew : dir > 0 ? items[0]! : items[items.length - 1]!; // around the end
  best?.focus();
  return 'moved';
}
