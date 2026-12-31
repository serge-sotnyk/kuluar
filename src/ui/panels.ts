// What the menus are made of: the pieces that several screens share.

import type { Vec3 } from '../view/vec.ts';
import { h } from './dom.ts';
import { icon } from './icons.ts';

export const FLAG = icon('<path d="M6 21V3.5"/><path class="cloth" d="M6 4l13 4.6L6 13.2z"/>');
export const GEAR = icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>');
export const BACK = icon('<path d="M14.5 5.5L8 12l6.5 6.5"/>');

export function svg(html: string, cls = ''): HTMLElement {
  const s = h('span', null);
  s.className = `icon ${cls}`.trim();
  s.innerHTML = html;
  return s;
}

/** A way into a mode: its name and a few words. */
export function entry(name: string, note: string, onclick: () => void, main = false): HTMLButtonElement {
  const b = h('button', { type: 'button', 'data-nav': true, onclick }, h('span.name', null, name), h('span.note', null, note));
  b.className = main ? 'entry main' : 'entry';
  return b;
}

export function round(picture: string, label: string, onclick: () => void): HTMLButtonElement {
  return h('button.round', { type: 'button', 'data-nav': true, 'aria-label': label, title: label, onclick }, svg(picture));
}

export const css = (c: Vec3): string => `rgb(${c.map((v) => Math.round(v * 225)).join()})`;

export interface Row { place: number; name: string; color: Vec3; me: boolean; cells: (string | null)[] }

/** The table of a race or of the cup. The colour of a name is the colour of its line on the mountain. */
export function table(rows: readonly Row[], head: readonly string[] | null = null): HTMLElement {
  const t = h('table.results');
  if (head) t.append(h('thead', null, h('tr', null, ...head.map((c) => h('th', null, c)))));
  const body = h('tbody');
  for (const r of rows) {
    const name = h('td.who', null, h('span.name', null, r.name));
    (name.firstChild as HTMLElement).style.background = css(r.color);
    const row = h('tr', null, h('td.place', null, String(r.place)), name, ...r.cells.map((c) => h('td.cell', null, c)));
    if (r.me) row.className = 'me';
    body.append(row);
  }
  t.append(body);
  return t;
}
